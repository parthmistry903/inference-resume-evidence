// Login, roles, jobs and uploads, through real HTTP requests.
import { afterAll, beforeAll, expect, test } from '@jest/globals'
import type { Job } from '../../shared/types.ts'
import { applications } from '../src/services/db.ts'
import { call, countMessages, createBatch, createJob, jobInput, PDF, signInAs, startApi, stopApi, upload } from './helpers.ts'

let admin: string
let recruiter: string

beforeAll(async () => {
  await startApi()
  ;[admin, recruiter] = await Promise.all([signInAs('admin'), signInAs('recruiter')])
})
afterAll(stopApi)

test('health reports every service', async () => {
  expect(await call('', 'GET', '/health')).toEqual({ status: 200, body: { ok: true, mongodb: true, s3: true, sqs: true } })
})

test('no login gets 401, and a login without a role gets 403', async () => {
  expect((await call('not-a-token', 'GET', '/api/jobs')).status).toBe(401)
  expect((await call(await signInAs(), 'GET', '/api/jobs')).status).toBe(403)
})

test('a recruiter can read jobs but not create or edit them', async () => {
  const job = await createJob(admin)
  expect((await call(recruiter, 'GET', `/api/jobs/${job._id}`)).status).toBe(200)
  expect((await call(recruiter, 'POST', '/api/jobs', jobInput())).status).toBe(403)
  expect((await call(recruiter, 'PUT', `/api/jobs/${job._id}`, jobInput())).status).toBe(403)
})

test('a job needs a full description and 4 to 8 criteria', async () => {
  const refused = { status: 400, body: { error: { code: 'INVALID_INPUT' } } }
  expect(await call(admin, 'POST', '/api/jobs', jobInput({ description: 'Short' }))).toMatchObject(refused)
  expect(await call(admin, 'POST', '/api/jobs', jobInput({ criteria: jobInput().criteria.slice(1) }))).toMatchObject(refused)
})

test('only a rubric edit raises the version', async () => {
  const job = await createJob(admin)
  const edit = (changes: object) => call<Job>(admin, 'PUT', `/api/jobs/${job._id}`, jobInput(changes))
  expect((await edit({ title: 'New title' })).body).toMatchObject({ title: 'New title', rubric: { version: 1 } })
  const criteria = jobInput().criteria.map((criterion) => ({ ...criterion, weight: 5 }))
  expect((await edit({ criteria })).body.rubric.version).toBe(2)
})

test('errors have one shape', async () => {
  expect(await call(admin, 'GET', '/api/jobs/none')).toEqual({
    status: 404,
    body: { error: { code: 'NOT_FOUND', message: 'Job not found' } },
  })
  expect(await call(admin, 'GET', '/api/nothing-here')).toMatchObject({ status: 404 })
  expect(await call(admin, 'POST', '/api/jobs', 'not an object')).toMatchObject({
    status: 400,
    body: { error: { code: 'BAD_REQUEST' } },
  })
})

test('an upload link works for one file of the agreed size', async () => {
  const job = await createJob(admin)
  const { uploads } = await createBatch(recruiter, job._id, [PDF, PDF])
  const url = uploads[0]!.url
  expect(url).toMatch(/^http:\/\/localhost:4566\/.*X-Amz-Expires=300/)
  expect((await upload(url, Buffer.concat([PDF, PDF]))).status).toBe(403)
  expect((await upload(url.replace(uploads[0]!.applicationId, uploads[1]!.applicationId), PDF)).status).toBe(403)
  expect((await upload(url, PDF)).status).toBe(200)
})

test('a browser on the site may upload', async () => {
  const { uploads } = await createBatch(recruiter, (await createJob(admin))._id, [PDF])
  const preflight = await fetch(uploads[0]!.url, {
    method: 'OPTIONS',
    headers: { origin: process.env.WEB_ORIGIN!, 'access-control-request-method': 'PUT' },
  })
  expect(preflight.headers.get('access-control-allow-origin')).toBe(process.env.WEB_ORIGIN)
})

test('start queues good files, explains bad ones, and lets them be uploaded again', async () => {
  const job = await createJob(admin)
  const notPdf = Buffer.from('PK a renamed Word file')
  const { batchId, uploads } = await createBatch(recruiter, job._id, [PDF, notPdf, PDF])
  await upload(uploads[0]!.url, PDF)
  await upload(uploads[1]!.url, notPdf)
  const before = await countMessages('parse')

  const start = () => call(recruiter, 'POST', `/api/batches/${batchId}/start`)
  expect((await start()).body).toEqual({
    queued: 1,
    rejected: [
      { applicationId: uploads[1]!.applicationId, problem: 'The file is not a PDF' },
      { applicationId: uploads[2]!.applicationId, problem: 'The file was not uploaded' },
    ],
  })
  expect(await countMessages('parse')).toBe(before + 1)

  await upload(uploads[2]!.url, PDF)
  expect((await start()).body).toMatchObject({ queued: 2, rejected: [{}] })
})

test('retry queues failed files again', async () => {
  const { batchId } = await createBatch(recruiter, (await createJob(admin))._id, [PDF, PDF])
  const [failed] = await applications.find({ batchId }).toArray()
  await applications.updateOne({ _id: failed!._id }, { $set: { status: 'FAILED', failure: 'A reason' } })

  expect((await call(recruiter, 'POST', `/api/batches/${batchId}/retry`)).body).toEqual({ queued: 1 })
  const retried = await applications.findOne({ _id: failed!._id })
  expect(retried).toMatchObject({ status: 'QUEUED' })
  expect(retried).not.toHaveProperty('failure')
})

test('a closed job takes no new resumes', async () => {
  const job = await createJob(admin)
  await call(admin, 'PUT', `/api/jobs/${job._id}`, jobInput({ status: 'CLOSED' }))
  expect((await call(recruiter, 'POST', `/api/jobs/${job._id}/batches`, { fileSizes: [10] })).status).toBe(409)
})

test('overview counts applications and lists recent batches', async () => {
  const { batchId } = await createBatch(recruiter, (await createJob(admin))._id, [PDF])
  const { body } = await call<{ recentBatches: { _id: string }[] }>(recruiter, 'GET', '/api/overview')
  expect(body).toMatchObject({ openJobs: expect.any(Number), applications: { UPLOADING: expect.any(Number) } })
  expect(body.recentBatches[0]!._id).toBe(batchId)
})
