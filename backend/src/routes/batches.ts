// Batches of uploaded resumes: get upload links, start, retry.
import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import type { Filter } from 'mongodb'
import { pdfProblem } from '../../../shared/pdf.ts'
import { Application, Batch, BatchInput } from '../../../shared/types.ts'
import { checkInput, notFound } from '../http.ts'
import { applications, batches } from '../services/db.ts'
import { send } from '../services/queue.ts'
import { peekPdf, uploadLink } from '../services/storage.ts'
import { findOpenJob } from './jobs.ts'

export const batchRoutes = Router()

// Sends everything still QUEUED, not only what this request just queued. If the program
// crashed after saving but before sending last time, asking again repairs it.
export async function sendQueued(filter: Filter<Application>) {
  const queued = await applications.find({ ...filter, status: 'QUEUED' }).toArray()
  await Promise.all(queued.map(({ _id }) => send('parse', _id)))
  return queued.length
}

async function findBatch(batchId: string) {
  const batch = await batches.findOne({ _id: batchId })
  if (!batch) throw notFound('Batch')
  return batch
}

batchRoutes.post('/jobs/:id/batches', async (req, res) => {
  const { fileSizes } = checkInput(BatchInput, req.body)
  const job = await findOpenJob(req.params.id)
  const { uid } = (res.locals as { user: { uid: string } }).user
  const createdAt = new Date()
  const batch = Batch.parse({ _id: randomUUID(), jobId: job._id, source: 'upload', createdBy: uid, createdAt })
  const files = fileSizes.map(() =>
    Application.parse({ _id: randomUUID(), jobId: job._id, batchId: batch._id, status: 'UPLOADING', createdAt }),
  )
  await batches.insertOne(batch)
  await applications.insertMany(files)
  // Same order as fileSizes, so the browser knows which link belongs to which file.
  const uploads = await Promise.all(
    files.map(async ({ _id }, i) => ({ applicationId: _id, url: await uploadLink(_id, fileSizes[i]!) })),
  )
  res.status(201).json({ batchId: batch._id, uploads })
})

batchRoutes.post('/batches/:id/start', async (req, res) => {
  const { _id: batchId } = await findBatch(req.params.id)
  const uploading = await applications.find({ batchId, status: 'UPLOADING' }).toArray()
  const checked = await Promise.all(
    uploading.map(async ({ _id }) => ({ applicationId: _id, problem: pdfProblem(await peekPdf(_id)) })),
  )
  const good = checked.filter((file) => !file.problem).map((file) => file.applicationId)
  await applications.updateMany({ _id: { $in: good }, status: 'UPLOADING' }, { $set: { status: 'QUEUED' } })
  // A file with a problem stays UPLOADING, so it can be uploaded again and started later.
  res.json({ queued: await sendQueued({ batchId }), rejected: checked.filter((file) => file.problem) })
})

batchRoutes.post('/batches/:id/retry', async (req, res) => {
  const { _id: batchId } = await findBatch(req.params.id)
  await applications.updateMany(
    { batchId, status: 'FAILED' },
    { $set: { status: 'QUEUED' }, $unset: { failure: true } },
  )
  res.json({ queued: await sendQueued({ batchId }) })
})
