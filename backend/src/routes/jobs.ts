// Jobs and their rubrics.
import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { Router } from 'express'
import { Job, JobInput } from '../../../shared/types.ts'
import { adminOnly, checkInput, HttpError, notFound } from '../http.ts'
import { applications, jobs } from '../services/db.ts'
import { send } from '../services/queue.ts'

export const jobRoutes = Router()

export async function findOpenJob(jobId: string) {
  const job = await jobs.findOne({ _id: jobId })
  if (!job) throw notFound('Job')
  if (job.status !== 'OPEN') throw new HttpError(409, 'JOB_CLOSED', 'This job is closed')
  return job
}

jobRoutes.get('/jobs', async (_req, res) => {
  res.json(await jobs.find().sort({ createdAt: -1 }).toArray())
})

jobRoutes.get('/jobs/:id', async (req, res) => {
  const job = await jobs.findOne({ _id: req.params.id })
  if (!job) throw notFound('Job')
  res.json(job)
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

  // Resumes waiting for the worker are read with the new rubric. The new message goes out before the
  // version is raised: raising it makes the worker drop work in progress, so a message must already be waiting.
  const waiting = await applications.find({ jobId: job._id, status: 'PARSED' }).toArray()
  await Promise.all(waiting.map(({ _id }) => send('extract', _id)))
  await applications.updateMany(
    { _id: { $in: waiting.map(({ _id }) => _id) }, status: 'PARSED' },
    { $max: { rubricVersion: version } },
  )
  res.json(job)
})
