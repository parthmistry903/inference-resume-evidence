// The candidates of a job, the Evidence Card, a person's decision, and erasing a candidate.
import { Router } from 'express'
import { Decision, DecisionInput, ListFilter, MAX_PAGES, type Application } from '../../../shared/types.ts'
import { adminOnly, checkInput, HttpError, notFound } from '../http.ts'
import { applications, jobs } from '../services/db.ts'
import { record } from '../services/ledger.ts'
import { send } from '../services/queue.ts'
import { readPageImage } from '../services/storage.ts'
import { addNote, erasePerson, readPerson } from '../services/vault.ts'

export const applicationRoutes = Router()

const PAGE_SIZE = 50

// Every route below sees only resumes of people who are still here.
async function findApplication(applicationId: string) {
  const application = await applications.findOne({ _id: applicationId })
  if (!application) throw notFound('Application')
  if (application.status === 'ERASED') throw new HttpError(410, 'ERASED', 'This person was erased')
  return application
}

applicationRoutes.get('/jobs/:id/applications', async (req, res) => {
  const { status, band, batchId, sort, page } = checkInput(ListFilter, req.query)
  const filter = {
    jobId: req.params.id,
    status: status ?? { $ne: 'UPLOADING' as const }, // most of those are uploads that somebody gave up
    ...(band && { band }),
    ...(batchId && { batchId }),
  }
  const arrival = { createdAt: 1, _id: 1 } as const
  const [total, found] = await Promise.all([
    applications.countDocuments(filter),
    applications
      .find(filter)
      .sort(sort === 'coverage' ? { 'coverage.percent': -1, ...arrival } : arrival)
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .toArray(),
  ])
  res.json({ total, pageSize: PAGE_SIZE, applications: await Promise.all(found.map(toRow)) })
})

// What one line of the candidate table needs
async function toRow({ _id, batchId, status, createdAt, failure, band, nameFound, rubricVersion, coverage, results, extractedBy, decision }: Application) {
  const person = status === 'ERASED' ? undefined : await readPerson(_id)
  const statuses = results?.map(({ criterionId, status }) => ({ criterionId, status }))
  return { _id, batchId, status, createdAt, name: person?.name ?? null, failure, band, nameFound, rubricVersion, coverage, results: statuses, extractedBy, decision }
}

applicationRoutes.get('/applications/:id', async (req, res) => {
  const application = await findApplication(req.params.id)
  const [job, person] = await Promise.all([jobs.findOne({ _id: application.jobId }), readPerson(application._id)])
  const { name = null, email = null, phone = null, hiddenText = [], notes = [] } = person ?? {}
  // `criteria` in the application are the ones it was read with; the job shows whether the rubric has moved on since.
  res.json({
    ...application,
    job: { title: job!.title, status: job!.status, rubricVersion: job!.rubric.version },
    person: { name, email, phone, hiddenText, notes },
  })
})

applicationRoutes.get('/applications/:id/pages/:n', async (req, res) => {
  const { _id } = await findApplication(req.params.id)
  const page = Number(req.params.n)
  const image = Number.isInteger(page) && page >= 1 && page <= MAX_PAGES ? await readPageImage(_id, page) : undefined
  if (!image) throw notFound('Page')
  // Never kept by the browser, so nothing is left there after an erasure.
  res.type('png').set('cache-control', 'no-store').send(Buffer.from(image))
})

// The only place where a decision is made, and always by the person who is signed in.
applicationRoutes.post('/applications/:id/decision', async (req, res) => {
  const { id, note, ...input } = checkInput(DecisionInput, req.body)
  const { _id, status, rubricVersion, decision: latest } = await findApplication(req.params.id)
  if (latest?.id !== id) {
    if (status !== 'READY') throw new HttpError(409, 'NOT_READY', status === 'DECIDED' ? 'Someone already decided on this resume' : 'This resume is not ready for a decision')
    if (rubricVersion !== input.rubricVersion) throw new HttpError(409, 'RUBRIC_CHANGED', 'The rubric was edited while you were reading. Look at the new coverage first')
  }

  // The record comes first: a decision must never exist without it. A double click gets the first record
  // back, and the decision is built from that record, so the two always say the same.
  const { at, data } = await record('HUMAN_DECISION', _id, { ...input, by: (res.locals as { user: { uid: string } }).user.uid }, id)
  const decision = Decision.parse({ ...data, id, at: new Date(at) })
  if (note) await addNote(_id, { decisionId: id, text: note })
  const isFinal = decision.action === 'ADVANCE' || decision.action === 'REJECT'
  await applications.updateOne(
    // A late repeat of an older decision must not replace a newer one.
    { _id, status: 'READY', rubricVersion: decision.rubricVersion, 'decision.at': { $not: { $gt: decision.at } } },
    { $set: { decision, ...(isFinal && { status: 'DECIDED' as const }) } },
  )
  const saved = await findApplication(_id)
  if (saved.decision?.id !== id) throw new HttpError(409, 'CHANGED_MEANWHILE', 'This resume changed while you were deciding. Look at it again')
  res.json({ status: saved.status, decision })
})

// Asking again is safe, and finishes an erasure that was cut off.
applicationRoutes.delete('/applications/:id/person', adminOnly, async (req, res) => {
  const application = await applications.findOne({ _id: req.params.id })
  if (!application) throw notFound('Application')
  if (application.status === 'UPLOADING') throw new HttpError(409, 'STILL_UPLOADING', 'This resume is still being uploaded')
  await erasePerson(application)
  await send('extract', application._id) // only the worker can update live progress
  res.json({ status: 'ERASED' })
})
