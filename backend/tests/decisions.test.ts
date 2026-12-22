// What people do with a finished resume: read it, decide, erase it, and edit the rubric under it.
import { randomUUID } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { ListObjectVersionsCommand } from '@aws-sdk/client-s3'
import { afterAll, beforeAll, expect, jest, test } from '@jest/globals'
import type { Collection, Document, Filter, WithId } from 'mongodb'
import type { Application, Criterion, Job } from '../../shared/types.ts'
import { parseResume } from '../src/parser.ts'
import { applications, jobs, ledger, mongo, signatures, vaultKeys, vaultMongo, vaultPeople } from '../src/services/db.ts'
import { applyRubric } from '../src/services/rubric.ts'
import { handleNext } from '../src/services/queue.ts'
import { RAW, s3, savePdf } from '../src/services/storage.ts'
import { addNote, finishErasures, readPerson, saveKnownName } from '../src/services/vault.ts'
import { extractResume } from '../src/worker.ts'
import { call, createJob, emptyQueue, jobInput, newApplication, PDF, PERSON, processResume, progressOf, request, saveResume, sendWebhook, signInAs, startApi, stopApi } from './helpers.ts'

let admin: string
let recruiter: string
let job: Job
let parsed: Application // one resume that went through the parser and the worker

beforeAll(async () => {
  await startApi()
  ;[admin, recruiter] = await Promise.all([signInAs('admin'), signInAs('recruiter')])
  job = await createJob(admin)
  parsed = await finished()
})
afterAll(stopApi)

const load = async (_id: string) => (await applications.findOne({ _id }))!
const eventsOf = async (applicationId: string) => (await ledger.find({ applicationId }).sort({ seq: 1 }).toArray()).map(({ key }) => key.replace(`${applicationId}:`, ''))

async function finished(jobId = job._id) {
  const { _id } = await saveResume(jobId)
  await processResume(_id)
  await handleNext('extract', extractResume) // the message the parser sent
  return load(_id)
}
// A finished resume without reading a PDF again. It has no vault entry.
async function copy(changes: Partial<Application> = {}) {
  const application = { ...parsed, _id: randomUUID(), batchId: randomUUID(), ...changes }
  await applications.insertOne(application)
  return application
}

type Saved = { status: string; decision: NonNullable<Application['decision']>; error: { code: string } }
const decide = (_id: string, changes: object = {}) =>
  call<Saved>(recruiter, 'POST', `/api/applications/${_id}/decision`, { id: randomUUID(), action: 'ADVANCE', reason: null, reviewMs: 1200, rubricVersion: 1, ...changes })

// Makes a change right after the next read of this collection that matches, while the reader still holds the old copy.
function changeAfterRead<T extends Document>(collection: Collection<T>, matches: (filter: Filter<T>) => boolean, change: () => Promise<unknown>) {
  const read = collection.findOne.bind(collection) as (...args: unknown[]) => Promise<WithId<T> | null>
  let changed = false
  const spy = jest.spyOn(collection, 'findOne').mockImplementation(async (...args: unknown[]) => {
    const found = await read(...args)
    if (!changed && matches(args[0] as Filter<T>)) {
      changed = true
      await change()
    }
    return found
  })
  return () => {
    spy.mockRestore()
    expect(changed).toBe(true)
  }
}

// ---- Reading ----

test('the card has the evidence, the name, the pages and the rubric it was read with', async () => {
  const { status, body } = await call<Record<string, unknown>>(recruiter, 'GET', `/api/applications/${parsed._id}`)
  expect(status).toBe(200)
  expect(body).toMatchObject({
    status: 'READY',
    band: 'CLEAR',
    nameFound: true,
    extractedBy: 'offline',
    pages: [{ width: expect.closeTo(595, 0), height: expect.closeTo(842, 0) }],
    criteria: job.rubric.criteria,
    coverage: { requiredTotal: 4 },
    job: { title: job.title, rubricVersion: 1 },
    person: { email: PERSON.email, phone: PERSON.phone, hiddenText: [], notes: [] },
  })
  expect((body.person as { name: string }).name.toLowerCase()).toBe(PERSON.name.toLowerCase())
  // The parser and the worker both left their records.
  expect(await eventsOf(parsed._id)).toEqual(['INGESTED', 'SANITIZED', 'MASKED', 'EXTRACTED:v1', 'RUBRIC_EVALUATED:v1'])
})

test('page images are served to signed-in people only, and never kept by the browser', async () => {
  const path = `/api/applications/${parsed._id}/pages/`
  const response = await request(recruiter, 'GET', `${path}1`)
  expect(response.status).toBe(200)
  expect(response.headers.get('content-type')).toBe('image/png')
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(Buffer.from(await response.arrayBuffer()).subarray(1, 4).toString()).toBe('PNG')
  expect((await call('', 'GET', `${path}1`)).status).toBe(401)
  for (const page of ['0', '2', '11', '1.5', 'x']) expect((await call(recruiter, 'GET', path + page)).status).toBe(404)
  expect((await call(recruiter, 'GET', '/api/applications/none/pages/1')).status).toBe(404)
})

test('the list is in arrival order, and can be filtered and sorted', async () => {
  const { _id: jobId } = await createJob(admin)
  const percents = [40, 90, 60]
  const ids: string[] = []
  for (const [i, percent] of percents.entries()) {
    const band = i === 1 ? 'REVIEW' : 'CLEAR'
    ids.push((await copy({ jobId, band, createdAt: new Date(Date.now() + i), coverage: { ...parsed.coverage!, percent } }))._id)
  }
  const uploading = await copy({ jobId, status: 'UPLOADING' })
  const erased = newApplication({ jobId, status: 'ERASED', createdAt: new Date(Date.now() + 10) })
  await applications.insertOne(erased)

  type List = { total: number; applications: (Application & { name: string | null })[] }
  const list = async (query = '') => (await call<List>(recruiter, 'GET', `/api/jobs/${jobId}/applications${query}`)).body
  const all = await list()
  expect(all.total).toBe(4)
  expect(all.applications.map(({ _id }) => _id)).toEqual([...ids, erased._id])
  expect(all.applications.at(-1)).toMatchObject({ status: 'ERASED', name: null })
  expect(all.applications[0]).not.toHaveProperty('lines')
  expect((await list('?sort=coverage&status=READY')).applications.map(({ coverage }) => coverage?.percent)).toEqual([90, 60, 40])
  expect((await list('?band=REVIEW')).applications.map(({ _id }) => _id)).toEqual([ids[1]])
  expect((await list(`?batchId=${erased.batchId}`)).total).toBe(1)
  expect(await list('?page=2')).toMatchObject({ total: 4, applications: [] })
  expect((await list('?status=UPLOADING')).applications.map(({ _id }) => _id)).toEqual([uploading._id])
  for (const query of ['?page=0', '?sort=name', '?status=x', '?status[$ne]=READY']) {
    expect((await call(recruiter, 'GET', `/api/jobs/${jobId}/applications${query}`)).status).toBe(400)
  }
  expect((await call<List>(recruiter, 'GET', `/api/jobs/${job._id}/applications`)).body.applications[0]!.name).not.toBeNull()
})

test('the overview and the jobs count what is waiting', async () => {
  const { batchId } = await copy({ band: 'HIGH_RISK' })
  const { body } = await call<{ waitingByBand: Record<string, number> }>(recruiter, 'GET', '/api/overview')
  expect(body.waitingByBand).toEqual({ CLEAR: expect.any(Number), REVIEW: expect.any(Number), HIGH_RISK: 1 })
  await applications.deleteOne({ batchId })
  const { body: list } = await call<(Job & { applications: Record<string, number> })[]>(recruiter, 'GET', '/api/jobs')
  expect(list.find(({ _id }) => _id === job._id)!.applications.READY).toBeGreaterThan(0)
  expect((await call(recruiter, 'GET', `/api/jobs/${job._id}`)).body).toMatchObject({ applications: { READY: expect.any(Number) }, recentBatches: [] })
})

// ---- Deciding ----

test('Hold followed by Advance leaves two ledger records; a double click leaves one', async () => {
  const { _id } = await copy()
  expect((await decide(_id, { action: 'HOLD' })).body).toMatchObject({ status: 'READY', decision: { action: 'HOLD' } })

  const id = randomUUID()
  const clicks = await Promise.all([decide(_id, { id }), decide(_id, { id }), decide(_id, { id })])
  clicks.push(await decide(_id, { id }))
  for (const { status, body } of clicks) {
    expect(status).toBe(200)
    expect(body).toEqual(clicks[0].body)
  }
  const saved = await load(_id)
  expect(saved).toMatchObject({ status: 'DECIDED', decision: { id, action: 'ADVANCE', reason: null, reviewMs: 1200, rubricVersion: 1 } })
  const records = await ledger.find({ applicationId: _id }).sort({ seq: 1 }).toArray()
  expect(records.map(({ event, data }) => [event, data.action])).toEqual([['HUMAN_DECISION', 'HOLD'], ['HUMAN_DECISION', 'ADVANCE']])
  expect(records[1]!.data.by).toBe(saved.decision!.by)
})

test('a decided resume cannot be decided again, and a late repeat does not bring an old decision back', async () => {
  const { _id } = await copy()
  const hold = { id: randomUUID(), action: 'HOLD' }
  await decide(_id, hold)
  await decide(_id, { action: 'CLARIFY' })
  expect((await decide(_id, hold)).body.error.code).toBe('CHANGED_MEANWHILE')
  expect((await load(_id)).decision!.action).toBe('CLARIFY')
  await decide(_id, { action: 'REJECT', reason: 'EVIDENCE_TOO_WEAK' })
  expect((await decide(_id)).body.error.code).toBe('NOT_READY')
  expect(await load(_id)).toMatchObject({ status: 'DECIDED', decision: { action: 'REJECT', reason: 'EVIDENCE_TOO_WEAK' } })
})

test('the same decision id with another action cannot save something the ledger does not say', async () => {
  const { _id } = await copy()
  const id = randomUUID()
  await decide(_id, { id, action: 'HOLD' })
  expect((await decide(_id, { id, action: 'ADVANCE' })).body).toMatchObject({ status: 'READY', decision: { action: 'HOLD' } })
  expect((await load(_id)).status).toBe('READY')
})

test('Reject needs a reason, and nobody can decide in the name of someone else', async () => {
  const { _id } = await copy()
  const wrong = [{ action: 'REJECT' }, { action: 'ADVANCE', reason: 'POSITION_FILLED' }, { action: 'REJECT', reason: 'They seem odd' }, { action: 'REJECT', reason: 'OTHER' }, { by: 'someone-else' }, { id: 'not-a-uuid' }, { reviewMs: -1 }]
  for (const change of wrong) expect((await decide(_id, change)).status).toBe(400)
  expect((await call('', 'POST', `/api/applications/${_id}/decision`, {})).status).toBe(401)
  expect(await eventsOf(_id)).toEqual([])
  expect((await load(_id)).status).toBe('READY')
})

test('a note goes to the vault only, once, and stays when others write at the same moment', async () => {
  const { _id } = await finished()
  const id = randomUUID()
  const note = 'Ask Parveen about the gap'
  await Promise.all([decide(_id, { id, action: 'HOLD', note }), decide(_id, { id, action: 'HOLD', note }), addNote(_id, { decisionId: 'a', text: 'A' }), addNote(_id, { decisionId: 'b', text: 'B' })])
  const { notes, email } = (await readPerson(_id))!
  expect(notes).toHaveLength(3)
  expect(notes).toContainEqual({ decisionId: id, text: note })
  expect(email).toBe(PERSON.email)
  const collections = await mongo.db().collections()
  expect(JSON.stringify(await Promise.all(collections.map((collection) => collection.find().toArray())))).not.toContain('Parveen')
})

test('a resume read again after a failure keeps its notes', async () => {
  const { _id } = await finished()
  await addNote(_id, { decisionId: 'a', text: 'Keep me' })
  await applications.updateOne({ _id }, { $set: { status: 'QUEUED' } })
  await parseResume(_id)
  await emptyQueue()
  expect((await readPerson(_id))!.notes).toEqual([{ decisionId: 'a', text: 'Keep me' }])
})

test('no code path sets a decision without a person', async () => {
  // Only one file writes a decision or the status DECIDED, and the person comes from the login.
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.ts') && !name.startsWith('seed/'))
  const writers = files.filter((name) => /\$set: \{[^}]*(decision|'DECIDED')|status: 'DECIDED' as const/.test(readFileSync(`src/${name}`, 'utf8')))
  expect(writers).toEqual(['routes/applications.ts'])

  // Coverage of 0 and of 100, clean or high risk: the pipeline leaves every one of them for a person.
  const criteria = ['Zzz', 'Yyy', 'Xxx', 'Www'].map((label) => ({ id: label, label, description: label, weight: 5, required: true }))
  const { body: impossible } = await call<Job>(admin, 'POST', '/api/jobs', jobInput({ criteria }))
  const { _id } = await copy({ jobId: impossible._id, status: 'PARSED', band: 'HIGH_RISK' })
  await extractResume(_id, () => Promise.resolve())
  expect(await load(_id)).toMatchObject({ status: 'READY', coverage: { percent: 0 } })
  expect(await load(_id)).not.toHaveProperty('decision')
})

// ---- Editing the rubric ----

const criteriaWith = (change: (criterion: Criterion, i: number) => Partial<Criterion>) => jobInput().criteria.map((criterion, i) => ({ ...criterion, ...change(criterion, i) }))
const edit = (jobId: string, criteria: Criterion[]) => call<Job>(admin, 'PUT', `/api/jobs/${jobId}`, jobInput({ criteria }))

test('new weights change coverage at once without reading again; new wording reads again; a decided resume stays frozen', async () => {
  const { _id: jobId } = await createJob(admin)
  const { _id } = await copy({ jobId })
  const { _id: decidedId } = await copy({ jobId })
  await decide(decidedId)
  const decided = await load(decidedId)

  const heavier = criteriaWith((_, i) => ({ weight: i ? 1 : 5, required: i === 0 }))
  await edit(jobId, heavier)
  const reweighed = await load(_id)
  expect(reweighed).toMatchObject({ status: 'READY', rubricVersion: 2, extractedVersion: 1, criteria: heavier, results: parsed.results, coverage: { requiredTotal: 1 } })
  await emptyQueue()
  expect(await eventsOf(_id)).toEqual(['EXTRACTED:v1', 'RUBRIC_EVALUATED:v2'])

  const reworded = criteriaWith((_, i) => (i ? {} : { description: 'Something else entirely' }))
  await edit(jobId, reworded)
  const waiting = await load(_id)
  expect(waiting).toMatchObject({ status: 'PARSED', rubricVersion: 3 })
  expect(waiting).not.toHaveProperty('results')
  await emptyQueue()
  expect(await load(_id)).toMatchObject({ status: 'READY', rubricVersion: 3, extractedVersion: 3, criteria: reworded })
  expect(await eventsOf(_id)).toEqual(['EXTRACTED:v1', 'RUBRIC_EVALUATED:v2', 'EXTRACTED:v3', 'RUBRIC_EVALUATED:v3'])

  expect(await load(decidedId)).toEqual(decided)
})

test('a resume that is finished on the old rubric at the moment of the edit is brought up to date', async () => {
  for (const [change, extractedVersion] of [[{ weight: 1 }, 1], [{ description: 'New words' }, 2]] as const) {
    const { _id: jobId } = await createJob(admin)
    const { _id } = await copy({ jobId, status: 'PARSED' })
    // The worker saves after the edit has looked for waiting resumes, and before it raises their version.
    const updateMany = applications.updateMany.bind(applications)
    const spy = jest.spyOn(applications, 'updateMany').mockImplementationOnce(async (...args) => {
      const { criteria } = (await jobs.findOne({ _id: jobId }))!.rubric
      const old = jobInput().criteria
      expect(criteria).not.toEqual(old)
      await applications.updateOne({ _id }, { $set: { status: 'READY', rubricVersion: 1, extractedVersion: 1, criteria: old, results: parsed.results, coverage: parsed.coverage, extractedBy: 'offline' } })
      return updateMany(...args)
    })
    await edit(jobId, criteriaWith(() => change))
    spy.mockRestore()
    expect(await load(_id)).toMatchObject({ status: 'READY', rubricVersion: 1 }) // the edit missed it
    await emptyQueue() // but its message did not
    expect(await load(_id)).toMatchObject({ status: 'READY', rubricVersion: 2, extractedVersion })
  }
})

test('an edit that was cut off is finished by saving the same rubric again', async () => {
  const { _id: jobId } = await createJob(admin)
  const { _id } = await copy({ jobId })
  const criteria = criteriaWith(() => ({ weight: 1 }))
  await jobs.updateOne({ _id: jobId }, { $set: { rubric: { version: 2, criteria } } }) // saved, then died
  expect((await edit(jobId, criteria)).body.rubric.version).toBe(2)
  expect(await load(_id)).toMatchObject({ rubricVersion: 2 })
  await emptyQueue()
})

test('a decision made while the rubric changes is refused or frozen, never mixed', async () => {
  const { _id: jobId } = await createJob(admin)
  const first = await copy({ jobId })
  const second = await copy({ jobId })
  await jobs.updateOne({ _id: jobId }, { $set: { 'rubric.version': 2, 'rubric.criteria': criteriaWith(() => ({ weight: 1 })) } })

  // The decision lands after the rubric code has read the resume.
  const done = changeAfterRead(jobs, () => true, () => decide(first._id))
  await applyRubric(first._id)
  done()
  expect(await load(first._id)).toMatchObject({ status: 'DECIDED', rubricVersion: 1, coverage: parsed.coverage, criteria: parsed.criteria })

  // The edit lands after the decision has read the resume.
  const doneToo = changeAfterRead(ledger, () => true, () => applyRubric(second._id))
  expect((await decide(second._id)).body.error.code).toBe('CHANGED_MEANWHILE')
  doneToo()
  expect(await load(second._id)).toMatchObject({ status: 'READY', rubricVersion: 2 })
  expect((await decide(second._id)).body.error.code).toBe('RUBRIC_CHANGED') // still looking at version 1
  expect((await decide(second._id, { rubricVersion: 2 })).status).toBe(200)
})

// ---- Erasing ----

const erase = (_id: string, token = admin) => call(token, 'DELETE', `/api/applications/${_id}/person`)

// Nothing anywhere: not in the two databases, not in S3, not even in an old version of a file.
async function expectNoTrace(applicationId: string) {
  const { jobId, batchId, status, createdAt, externalEventId, ...rest } = await load(applicationId)
  expect({ status, rest }).toEqual({ status: 'ERASED', rest: { _id: applicationId } })
  expect([jobId, batchId, createdAt, externalEventId].filter(Boolean).length).toBeGreaterThanOrEqual(3)
  for (const collection of [vaultKeys(), vaultPeople(), signatures]) expect(await collection.countDocuments({ applicationId })).toBe(0)
  const files = await s3.send(new ListObjectVersionsCommand({ Bucket: RAW, Prefix: applicationId }))
  expect(files.Versions ?? []).toEqual([])
}

test('after an erasure no trace is left, the chain still verifies, and progress is counted again', async () => {
  const { _id, batchId } = await finished()
  await decide(_id, { action: 'HOLD', note: 'A private note' })
  expect((await erase(_id, recruiter)).status).toBe(403)
  expect(await erase(_id)).toMatchObject({ status: 200, body: { status: 'ERASED' } })
  await expectNoTrace(_id)
  expect((await eventsOf(_id)).at(-1)).toBe('ERASED')
  await emptyQueue()
  expect(await progressOf(batchId)).toMatchObject({ total: 0 })

  for (const path of ['', '/pages/1']) expect((await call(recruiter, 'GET', `/api/applications/${_id}${path}`)).status).toBe(410)
  expect((await decide(_id)).status).toBe(410)
  expect((await erase(_id)).status).toBe(200) // again
  expect((await call(recruiter, 'GET', '/api/ledger/verify')).body).toMatchObject({ ok: true })

  const dump = async (db: typeof mongo) => JSON.stringify(await Promise.all((await db.db().collections()).map((c) => c.find({ $or: [{ _id }, { applicationId: _id }] } as object).toArray())))
  const left = (await dump(mongo)) + (await dump(vaultMongo!))
  for (const detail of [PERSON.email, PERSON.phone, ...PERSON.name.split(' '), 'private note']) expect(left).not.toContain(detail)
  await emptyQueue()
}, 60_000)

test('a person erased while the parser works leaves no trace, whether early or late', async () => {
  // Early: the parser holds the file, and writes everything after the erasure.
  const early = await saveResume(job._id)
  const read = applications.findOne.bind(applications) as (...args: unknown[]) => Promise<WithId<Application> | null>
  jest.spyOn(applications, 'findOne').mockImplementationOnce(async (...args: unknown[]) => {
    const found = await read(...args)
    await erase(early._id)
    await savePdf(early._id, PDF) // so that it can still read what it would already have in memory
    return found
  })
  await parseResume(early._id)

  // Late: pages and person are saved, the fingerprint and the application are not.
  const late = await saveResume(job._id)
  const replaceOne = signatures.replaceOne.bind(signatures)
  jest.spyOn(signatures, 'replaceOne').mockImplementationOnce(async (...args) => {
    expect(await readPerson(late._id)).toBeDefined()
    await erase(late._id)
    return replaceOne(...args)
  })
  await parseResume(late._id)

  for (const { _id } of [early, late]) {
    await expectNoTrace(_id)
    expect(await eventsOf(_id)).toEqual(['ERASED'])
  }
  await emptyQueue()
})

test('a person erased while the worker looks for evidence leaves no trace', async () => {
  const { _id } = await saveResume(job._id)
  await parseResume(_id)
  const done = changeAfterRead(jobs, () => true, () => erase(_id))
  await handleNext('extract', extractResume)
  done()
  await emptyQueue()
  await expectNoTrace(_id)
  expect(await eventsOf(_id)).toEqual(['INGESTED', 'SANITIZED', 'MASKED', 'ERASED'])
})

test('a person erased while a recruiter decides leaves no trace, and the note is dropped', async () => {
  const { _id } = await finished()
  const done = changeAfterRead(ledger, (filter) => JSON.stringify(filter).includes('HUMAN_DECISION'), () => erase(_id))
  expect((await decide(_id, { action: 'HOLD', note: 'Too late' })).status).toBe(410)
  done()
  await expectNoTrace(_id)
  await emptyQueue()
})

test('a repeated webhook does not bring an erased person back, even a very slow one', async () => {
  const event = { eventId: randomUUID(), jobId: job._id, file: PDF.toString('base64'), candidateName: 'Ana Moreau' }
  const { applicationId } = (await (await sendWebhook(event)).json()) as { applicationId: string }
  await handleNext('parse', parseResume)
  await emptyQueue()
  await erase(applicationId)
  const repeated = await sendWebhook(event)
  expect(await repeated.json()).toEqual({ applicationId }) // the stub, not a new application
  expect(await applications.countDocuments({ externalEventId: event.eventId })).toBe(1)
  await expectNoTrace(applicationId)

  // A second delivery that read the resume while it was UPLOADING, and gets on with it only now
  const read = applications.findOne.bind(applications) as (...args: unknown[]) => Promise<WithId<Application> | null>
  jest.spyOn(applications, 'findOne').mockImplementationOnce(async (...args: unknown[]) => ({ ...(await read(...args))!, status: 'UPLOADING' }))
  expect((await sendWebhook(event)).status).toBe(202)
  await expectNoTrace(applicationId)
  await emptyQueue()
})

test('an erasure that was cut off after the stub is finished at the next start', async () => {
  const { _id } = await finished()
  await applications.replaceOne({ _id }, newApplication({ _id, status: 'ERASED' }))
  expect(await readPerson(_id)).toBeDefined()
  await finishErasures()
  await expectNoTrace(_id)
  expect((await eventsOf(_id)).at(-1)).toBe('ERASED')
})

test('a resume that is still being uploaded cannot be erased', async () => {
  const { _id } = await copy({ status: 'UPLOADING' })
  await saveKnownName(_id, 'Ana')
  expect((await erase(_id)).status).toBe(409)
  expect((await erase('none')).status).toBe(404)
  expect((await readPerson(_id))!.name).toBe('Ana')
})

test('the ledger holds no personal detail', async () => {
  const records = JSON.stringify(await ledger.find({}, { projection: { signature: 0 } }).toArray()) // random letters can spell a name
  for (const detail of [PERSON.email, PERSON.phone, PERSON.address, ...PERSON.name.split(' '), 'Moreau']) expect(records.toLowerCase()).not.toContain(detail.toLowerCase())
})
