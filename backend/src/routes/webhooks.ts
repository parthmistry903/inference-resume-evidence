// Resumes sent by an ATS (applicant tracking system). There is no login: the signature proves who sent it.
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import express, { Router, type Request } from 'express'
import { pdfProblem } from '../../../shared/pdf.ts'
import { Application, Batch, WebhookEvent } from '../../../shared/types.ts'
import { config } from '../config.ts'
import { checkInput, HttpError, limitPerMinute } from '../http.ts'
import { applications, batches, ignoreDuplicate } from '../services/db.ts'
import { savePdf } from '../services/storage.ts'
import { deletePerson, saveKnownName } from '../services/vault.ts'
import { sendQueued } from './batches.ts'
import { findOpenJob } from './jobs.ts'

const WINDOW_SECONDS = 5 * 60

const secret = config.WEBHOOK_SECRET
if (!secret) throw new Error('WEBHOOK_SECRET is missing')

// The sender signs the timestamp and the exact bytes of the body, so an old request can't be replayed.
function readSignedBody(req: Request): unknown {
  const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0)
  const timestamp = req.get('x-timestamp') ?? ''
  const expected = createHmac('sha256', secret!).update(`${timestamp}.`).update(body).digest()
  const given = Buffer.from(req.get('x-signature') ?? '', 'hex')
  const matches = given.length === expected.length && timingSafeEqual(given, expected)
  const age = Math.abs(Date.now() / 1000 - Number(timestamp))
  if (!matches || !(age <= WINDOW_SECONDS)) throw new HttpError(401, 'BAD_SIGNATURE', 'The signature is wrong or too old')
  try {
    return JSON.parse(body.toString())
  } catch {
    throw new HttpError(400, 'INVALID_INPUT', 'The body is not JSON')
  }
}

export const webhookRoutes = Router()

// 14 MB holds a 10 MB file in base64.
webhookRoutes.post('/webhooks/ats', limitPerMinute(120), express.raw({ type: () => true, limit: '14mb' }), async (req, res) => {
  const { eventId, jobId, file, candidateName } = checkInput(WebhookEvent, readSignedBody(req))
  const bytes = Buffer.from(file, 'base64')
  const problem = pdfProblem({ size: bytes.length, start: bytes })
  if (problem) throw new HttpError(400, 'INVALID_INPUT', problem)
  const job = await findOpenJob(jobId)

  // Every ATS resume for a job goes into one batch.
  const batchId = `ats-${job._id}`
  const createdAt = new Date()
  const batch = Batch.parse({ _id: batchId, jobId: job._id, source: 'ats', createdBy: 'ats', createdAt })
  await batches.insertOne(batch).catch(ignoreDuplicate)

  // The unique externalEventId turns a repeated event into the same application.
  const fresh = { _id: randomUUID(), jobId: job._id, batchId, status: 'UPLOADING', createdAt, externalEventId: eventId }
  await applications.insertOne(Application.parse(fresh)).catch(ignoreDuplicate)
  const application = await applications.findOne({ externalEventId: eventId })
  const { _id, status } = application!

  // A crash can leave it at either of these steps; the ATS sends again and we carry on from there.
  if (status === 'UPLOADING') {
    await savePdf(_id, bytes)
    if (candidateName) await saveKnownName(_id, candidateName)
    await applications.updateOne({ _id, status: 'UPLOADING' }, { $set: { status: 'QUEUED' } })
    // A second delivery can be so slow that the person was erased meanwhile. Then remove what it just wrote.
    if (await applications.findOne({ _id, status: 'ERASED' })) await deletePerson(_id)
  }
  await sendQueued({ _id })
  res.status(202).json({ applicationId: _id })
})
