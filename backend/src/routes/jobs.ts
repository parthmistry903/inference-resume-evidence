// Jobs and their rubrics.
import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { Router } from 'express'
import type { Filter } from 'mongodb'
import { Job, JobInput, type Batch } from '../../../shared/types.ts'
import { adminOnly, checkInput, HttpError, notFound } from '../http.ts'
import { applications, batches, countByStatus, jobs } from '../services/db.ts'
import { send } from '../services/queue.ts'
import { applyRubric } from '../services/rubric.ts'

export const jobRoutes = Router()

export async function findOpenJob(jobId: string) {
  const job = await jobs.findOne({ _id: jobId })
  if (!job) throw notFound('Job')
  if (job.status !== 'OPEN') throw new HttpError(409, 'JOB_CLOSED', 'This job is closed')
  return job
}

// The newest ten, each with its number of resumes per status
export async function listBatches(filter: Filter<Batch>) {
  const newest = await batches.find(filter).sort({ createdAt: -1 }).limit(10).toArray()
  return Promise.all(newest.map(async (batch) => ({ ...batch, applications: await countByStatus({ batchId: batch._id }) })))
}

jobRoutes.get('/jobs', async (_req, res) => {
  const all = await jobs.find().sort({ createdAt: -1 }).toArray()
  res.json(await Promise.all(all.map(async (job) => ({ ...job, applications: await countByStatus({ jobId: job._id }) }))))
})

jobRoutes.get('/jobs/:id', async (req, res) => {
  const job = await jobs.findOne({ _id: req.params.id })
  if (!job) throw notFound('Job')
  const [counts, recentBatches] = await Promise.all([countByStatus({ jobId: job._id }), listBatches({ jobId: job._id })])
  res.json({ ...job, applications: counts, recentBatches })
})

jobRoutes.post('/jobs', adminOnly, async (req, res) => {
  const { criteria, ...details } = checkInput(JobInput, req.body)
  const job = Job.parse({ ...details, _id: randomUUID(), rubric: { version: 1, criteria }, createdAt: new Date() })
  await jobs.insertOne(job)
  res.status(201).json(job)
})

jobRoutes.put('/jobs/:id', adminOnly, async (req, res) => {
  const { criteria, ...details } = checkInput(JobInput, req.body)
  const old = await jobs.findOne({ _id: req.params.id })
  if (!old) throw notFound('Job')

  const version = isDeepStrictEqual(criteria, old.rubric.criteria) ? old.rubric.version : old.rubric.version + 1
  const job = Job.parse({ ...old, ...details, rubric: { version, criteria } })
  const { matchedCount } = await jobs.replaceOne({ _id: job._id, 'rubric.version': old.rubric.version }, job)
  if (!matchedCount) throw new HttpError(409, 'JOB_CHANGED', 'Someone else just edited this job. Reload and try again')

  // Every undecided resume on an older rubric gets a message first and is changed second, so a crash in between
  // loses nothing. For PARSED ones, raising the version makes the worker drop work it started with the old rubric.
  // The worker applies the rubric again, for a resume that is finished on the old one at this very moment.
  const behind = { jobId: job._id, rubricVersion: { $ne: version } }
  const waiting = await applications.distinct('_id', { ...behind, status: 'PARSED' })
  const finished = await applications.distinct('_id', { ...behind, status: 'READY' })
  await Promise.all([...waiting, ...finished].map((_id) => send('extract', _id)))
  await applications.updateMany({ _id: { $in: waiting }, status: 'PARSED' }, { $max: { rubricVersion: version } })
  for (const _id of finished) await applyRubric(_id)
  res.json(job)
})
