// Kills the real programs between saving and sending, then checks that no resume is lost.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { afterAll, beforeAll, expect, test } from '@jest/globals'
import { SetQueueAttributesCommand } from '@aws-sdk/client-sqs'
import { parseResume } from '../src/parser.ts'
import { applications } from '../src/services/db.ts'
import { handleNext, send, sqs, urlOf } from '../src/services/queue.ts'
import { savePdf } from '../src/services/storage.ts'
import { extractResume } from '../src/worker.ts'
import { call, countMessages, createBatch, createJob, newApplication, PDF, sendWebhook, signInAs, startApi, stopApi, upload } from './helpers.ts'

const CRASHING_API = 'http://localhost:3100'

let admin: string
let jobId: string

beforeAll(async () => {
  await startApi()
  admin = await signInAs('admin')
  jobId = (await createJob(admin))._id
})
afterAll(stopApi)

const startCrashing = (program: string) =>
  spawn('node', ['--import', './tests/crash-on-send.js', program], {
    env: process.env, // Jest's own copy, with the settings from env.ts
    stdio: ['ignore', 'pipe', 'inherit'],
  })

// Starts a copy of the API that dies at its first send, and makes one request to it.
async function crashApiDuring(request: () => Promise<unknown>) {
  const api = startCrashing('src/api.ts')
  const died = once(api, 'exit')
  await once(api.stdout, 'data') // it prints a line when it is ready
  await expect(request()).rejects.toThrow('fetch failed')
  expect(await died).toEqual([null, 'SIGKILL'])
}

// Runs what is left in the queues, the way the parser and the worker would.
async function finish(applicationId: string) {
  await handleNext('parse', parseResume)
  await handleNext('extract', extractResume)
  expect(await applications.findOne({ _id: applicationId })).toMatchObject({ status: 'READY' })
}

test('the parser dies after saving, before sending to the extract queue', async () => {
  const { _id } = newApplication()
  await applications.insertOne(newApplication({ _id, jobId }))
  await savePdf(_id, PDF)
  // Show the message again after 3 seconds instead of 5 minutes, so the test does not have to wait.
  const setHiddenSeconds = async (seconds: string) =>
    sqs.send(
      new SetQueueAttributesCommand({ QueueUrl: await urlOf('parse'), Attributes: { VisibilityTimeout: seconds } }),
    )
  await setHiddenSeconds('3')
  await send('parse', _id)

  expect(await once(startCrashing('src/parser.ts'), 'exit')).toEqual([null, 'SIGKILL'])
  expect(await applications.findOne({ _id })).toMatchObject({ status: 'PARSED' }) // saved
  expect(await countMessages('extract')).toBe(0) // not sent

  await finish(_id)
  await setHiddenSeconds('300')
})

test('the API dies during a webhook, after saving and before sending', async () => {
  const event = { eventId: 'crash', jobId, file: PDF.toString('base64') }
  await crashApiDuring(() => sendWebhook(event, { base: CRASHING_API }))
  const saved = await applications.findOne({ externalEventId: 'crash' })
  expect(saved).toMatchObject({ status: 'QUEUED' })
  expect(await countMessages('parse')).toBe(0)

  expect((await sendWebhook(event)).status).toBe(202) // the ATS got no answer, so it sends again
  expect(await applications.countDocuments({ externalEventId: 'crash' })).toBe(1)
  await finish(saved!._id)
})

test('the API dies while starting a batch, after saving and before sending', async () => {
  const { batchId, uploads } = await createBatch(admin, jobId, [PDF])
  await upload(uploads[0]!.url, PDF)
  const start = (base?: string) => call(admin, 'POST', `/api/batches/${batchId}/start`, undefined, base)
  await crashApiDuring(() => start(CRASHING_API))
  expect(await applications.findOne({ batchId })).toMatchObject({ status: 'QUEUED' })
  expect(await countMessages('parse')).toBe(0)

  expect((await start()).body).toMatchObject({ queued: 1 }) // the recruiter clicks Start again
  await finish(uploads[0]!.applicationId)
})
