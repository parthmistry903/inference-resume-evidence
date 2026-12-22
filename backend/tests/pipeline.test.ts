// The parser and the worker: repeats, failures, and changes that happen while they work.
import { createHash } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { afterAll, beforeAll, expect, jest, test } from '@jest/globals'
import type { Collection, Document, Filter, WithId } from 'mongodb'
import type { Application } from '../../shared/types.ts'
import { parseResume } from '../src/parser.ts'
import { applications, jobs } from '../src/services/db.ts'
import { updateProgress } from '../src/services/firebase.ts'
import { handleNext, send } from '../src/services/queue.ts'
import { savePdf } from '../src/services/storage.ts'
import { extractResume, failResume } from '../src/worker.ts'
import { call, countMessages, createJob, jobInput, newApplication, PDF, progressOf, signInAs, startApi, stopApi } from './helpers.ts'

let admin: string
let jobId: string

beforeAll(async () => {
  await startApi()
  admin = await signInAs('admin')
  jobId = (await createJob(admin))._id
})
afterAll(stopApi)

async function save(changes: Partial<Application> = {}, file: Buffer = PDF) {
  const application = newApplication({ jobId, ...changes })
  await applications.insertOne(application)
  await savePdf(application._id, file)
  return application
}
const load = (_id: string) => applications.findOne({ _id })

// Makes a change right after the program's next read, while it still holds the old copy.
function changeAfterNextRead<T extends Document>(collection: Collection<T>, change: () => Promise<unknown>) {
  const read = collection.findOne.bind(collection) as (filter: Filter<T>) => Promise<WithId<T> | null>
  jest.spyOn(collection, 'findOne').mockImplementationOnce(async (filter: Filter<T>) => {
    const found = await read(filter)
    await change()
    return found
  })
}

test('a resume crosses both queues, and doing every step twice changes nothing', async () => {
  const { _id, batchId } = await save()
  await send('parse', _id)
  await send('parse', _id) // SQS may deliver a message twice

  await handleNext('parse', parseResume)
  expect(await load(_id)).toMatchObject({ status: 'PARSED', digest: createHash('sha256').update(PDF).digest('hex') })
  await handleNext('extract', extractResume)
  const finished = await load(_id)
  expect(finished).toMatchObject({ status: 'READY', rubricVersion: 1 })
  const progress = { total: 1, parsed: 1, ready: 1, failed: 0, pausedUntil: null }
  expect(await progressOf(batchId)).toMatchObject(progress)

  await handleNext('parse', parseResume)
  await handleNext('extract', extractResume)
  expect(await load(_id)).toEqual(finished)
  expect(await progressOf(batchId)).toMatchObject(progress)
  expect(await countMessages('parse')).toBe(0)
  expect(await countMessages('extract')).toBe(0)
})

test('a file that is not a PDF ends as FAILED, and live progress says so', async () => {
  const { _id, batchId } = await save({}, Buffer.from('not a pdf'))
  await parseResume(_id)
  await handleNext('extract', extractResume)
  expect(await load(_id)).toMatchObject({ status: 'FAILED', failure: 'The file is not a PDF' })
  expect(await progressOf(batchId)).toMatchObject({ total: 1, failed: 1, ready: 0 })
})

test('a message that fails three times ends as FAILED, but a finished resume never does', async () => {
  const broken = await save()
  const finished = await save({ status: 'READY' })
  await send('parse', broken._id)
  await send('parse', finished._id)

  const tries: string[] = []
  const alwaysFails = (id: string) => {
    tries.push(id)
    return Promise.reject(new Error('Forced failure'))
  }
  while (tries.length < 6) await handleNext('parse', alwaysFails)
  // SQS moves a message to the dead-letter queue the next time somebody asks for it.
  await Promise.all([handleNext('parse', alwaysFails), handleNext('parse-dead', failResume)])
  await handleNext('parse-dead', failResume)
  expect(tries).toHaveLength(6)

  expect(await load(broken._id)).toMatchObject({ status: 'FAILED', failure: 'Processing failed three times' })
  expect(await progressOf(broken.batchId)).toMatchObject({ failed: 1 })
  expect(await load(finished._id)).toMatchObject({ status: 'READY' })
}, 90_000)

test('a handler can hide its message for longer', async () => {
  const { _id } = await save()
  await send('parse', _id)
  await handleNext('parse', async (_id, extend) => {
    await extend(1)
    throw new Error('Forced failure') // hidden again, now for 10 seconds
  })
  const started = Date.now()
  let seen = ''
  await handleNext('parse', (id) => Promise.resolve(void (seen = id)))
  expect(seen).toBe(_id)
  expect(Date.now() - started).toBeGreaterThan(8000)
})

test('a person erased while the parser works stays erased', async () => {
  const { _id } = await save()
  changeAfterNextRead(applications, () => applications.updateOne({ _id }, { $set: { status: 'ERASED' } }))
  await parseResume(_id)
  await handleNext('extract', extractResume)
  const erased = await load(_id)
  expect(erased).toMatchObject({ status: 'ERASED' })
  expect(erased).not.toHaveProperty('digest')
})

test('a rubric edited while the worker reads a resume loses nothing', async () => {
  const { _id } = await save({ status: 'PARSED' })
  const criteria = jobInput().criteria.map((criterion) => ({ ...criterion, weight: 1 }))
  changeAfterNextRead(jobs, () => call(admin, 'PUT', `/api/jobs/${jobId}`, jobInput({ criteria })))
  await extractResume(_id)
  expect(await load(_id)).toMatchObject({ status: 'PARSED', rubricVersion: 2 }) // the old rubric was refused
  await handleNext('extract', extractResume) // the edit left a new message
  expect(await load(_id)).toMatchObject({ status: 'READY', rubricVersion: 2 })
})

test('an older progress count cannot overwrite a newer one', async () => {
  const { _id, batchId } = await save({ status: 'PARSED' })
  let newer: Promise<void>
  const aggregate = applications.aggregate.bind(applications)
  jest.spyOn(applications, 'aggregate').mockImplementationOnce((pipeline) => {
    const cursor = aggregate(pipeline)
    const toArray = cursor.toArray.bind(cursor)
    cursor.toArray = async () => {
      const oldCount = await toArray()
      await applications.updateOne({ _id }, { $set: { status: 'READY' } })
      newer = updateProgress(batchId) // starts while the first update still holds the old count
      await sleep(1000)
      return oldCount
    }
    return cursor
  })
  await updateProgress(batchId)
  await newer!
  expect(await progressOf(batchId)).toMatchObject({ total: 1, ready: 1 })
})

test('live progress can be read only when signed in, and never written by a browser', async () => {
  const { batchId } = await save()
  await updateProgress(batchId)
  const url = `http://localhost:8080/v1/projects/${process.env.FIREBASE_PROJECT_ID}/databases/(default)/documents/batches/${batchId}`
  const headers = { authorization: `Bearer ${admin}` }
  expect((await fetch(url)).status).toBe(403)
  expect((await fetch(url, { headers })).status).toBe(200)
  expect((await fetch(url, { method: 'PATCH', headers, body: '{"fields":{}}' })).status).toBe(403)
})
