// The ATS webhook: signatures, repeats, and the size of what it accepts.
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, expect, test } from '@jest/globals'
import { MAX_FILE_BYTES } from '../../shared/types.ts'
import { applications } from '../src/services/db.ts'
import { readPdf } from '../src/services/storage.ts'
import { readPerson, savePerson } from '../src/services/vault.ts'
import { countMessages, createJob, PDF, sendWebhook, signInAs, startApi, stopApi } from './helpers.ts'

let jobId: string

beforeAll(async () => {
  await startApi()
  jobId = (await createJob(await signInAs('admin')))._id
})
afterAll(stopApi)

const newEvent = (file: Buffer = PDF) => ({ eventId: randomUUID(), jobId, file: file.toString('base64') })

test('the same webhook twice, even at the same moment, creates one application', async () => {
  const event = newEvent()
  const responses = await Promise.all([sendWebhook(event), sendWebhook(event)])
  responses.push(await sendWebhook(event))
  expect(responses.map((response) => response.status)).toEqual([202, 202, 202])
  expect(await applications.countDocuments({ externalEventId: event.eventId })).toBe(1)
})

test('the name from the ATS waits in the vault, and never replaces what the parser saved', async () => {
  const event = { ...newEvent(), candidateName: 'Ana Moreau' }
  const { applicationId } = (await (await sendWebhook(event)).json()) as { applicationId: string }
  expect(await readPerson(applicationId)).toMatchObject({ name: 'Ana Moreau', lines: [] })
  expect(JSON.stringify(await applications.findOne({ _id: applicationId }))).not.toContain('Moreau')

  await savePerson(applicationId, { name: 'Ana Moreau', email: 'ana@mail.example', phone: null, lines: [], hiddenText: [], notes: [] })
  await applications.updateOne({ _id: applicationId }, { $set: { status: 'UPLOADING' } }) // as a slow second delivery saw it
  await sendWebhook(event)
  expect(await readPerson(applicationId)).toMatchObject({ email: 'ana@mail.example' })
})

test('repeating a webhook does not restart a finished resume', async () => {
  const event = newEvent()
  await sendWebhook(event)
  await applications.updateOne({ externalEventId: event.eventId }, { $set: { status: 'READY' } })
  const before = await countMessages('parse')
  expect((await sendWebhook(event)).status).toBe(202)
  expect(await countMessages('parse')).toBe(before)
  expect(await applications.findOne({ externalEventId: event.eventId })).toMatchObject({ status: 'READY' })
})

test('a wrong, old or missing signature is refused and saves nothing', async () => {
  const event = newEvent()
  expect((await sendWebhook(event, { secret: 'wrong' })).status).toBe(401)
  expect((await sendWebhook(event, { ageSeconds: 301 })).status).toBe(401)
  expect((await sendWebhook(event, { ageSeconds: -301 })).status).toBe(401)
  expect((await sendWebhook(event, { ageSeconds: NaN })).status).toBe(401)
  expect(await applications.countDocuments({ externalEventId: event.eventId })).toBe(0)
})

test('a 10 MB PDF gets through whole, and a bigger one is refused', async () => {
  const biggest = Buffer.concat([PDF], MAX_FILE_BYTES)
  const response = await sendWebhook(newEvent(biggest))
  expect(response.status).toBe(202)
  const { applicationId } = (await response.json()) as { applicationId: string }
  expect(biggest.equals(await readPdf(applicationId))).toBe(true)

  expect((await sendWebhook(newEvent(Buffer.concat([PDF], MAX_FILE_BYTES + 1)))).status).toBe(400)
})

test('a file that is not a PDF, and an unknown job, are refused', async () => {
  expect((await sendWebhook(newEvent(Buffer.from('hello')))).status).toBe(400)
  expect((await sendWebhook({ ...newEvent(), jobId: 'none' })).status).toBe(404)
})

// Last, because it uses up the limit for this file.
test('too many webhooks get 429', async () => {
  const statuses = new Set<number>()
  for (let i = 0; i < 121; i++) statuses.add((await sendWebhook({}, { secret: 'wrong' })).status)
  expect(statuses).toEqual(new Set([401, 429]))
})
