// The model client and the worker around it, against a stand-in server: good, invented and broken answers, and limits.
import { setTimeout as sleep } from 'node:timers/promises'
import { afterAll, beforeAll, beforeEach, expect, jest, test } from '@jest/globals'
import type { Answer, Application, Job } from '../../shared/types.ts'
import { textOf } from '../src/engines/sections.ts'
import { parseResume } from '../src/parser.ts'
import { applications, ledger } from '../src/services/db.ts'
import { handleNext, send } from '../src/services/queue.ts'
import { extractResume, failResume, pause, waitOutPause } from '../src/worker.ts'
import { countMessages, createJob, PDF, PERSON, processResume, progressOf, saveResume, signInAs, startApi, stopApi } from './helpers.ts'
import { answers, requests, says, startStandIn, stopStandIn, tooMany, willReply } from './standIn.ts'

let job: Job
let parsed: Application // one resume that went through the parser; every test starts from a copy of it
let line: string // a real sentence from it

beforeAll(async () => {
  await startApi()
  await startStandIn()
  job = await createJob(await signInAs('admin'))
  const { _id } = await saveResume(job._id, PDF)
  await parseResume(_id)
  await handleNext('extract', () => Promise.resolve())
  parsed = (await applications.findOne({ _id }))!
  line = parsed.lines!.map(textOf).find((text) => text.split(' ').length > 6)!
})
afterAll(async () => {
  stopStandIn()
  await stopApi()
})
beforeEach(() => void jest.mocked(console.log).mockClear())

async function copy(changes: Partial<Application> = {}) {
  const application = { ...parsed, _id: crypto.randomUUID(), batchId: crypto.randomUUID(), ...changes }
  await applications.insertOne(application)
  return application
}
const load = (_id: string) => applications.findOne({ _id })
const extract = (_id: string, hide = () => Promise.resolve()) => extractResume(_id, hide)

// Claims evidence for the first criterion with this quote, and for the second with a true one.
const claim = (quote: string): Answer => ({
  results: job.rubric.criteria.map(({ id }, i) => ({ criterionId: id, status: i < 2 ? 'EVIDENCED' : 'NOT_FOUND', value: null, quote: i < 2 ? [quote, line][i]! : null })),
  questions: job.rubric.criteria.slice(0, 3).map(({ id }) => ({ criterionId: id, text: `About ${id}?` })),
})

test('a good answer becomes results with places, coverage, questions and ledger records', async () => {
  willReply(answers(claim(line)))
  const { _id } = await copy()
  await extract(_id)
  const saved = (await load(_id))!
  expect(saved).toMatchObject({ status: 'READY', extractedBy: 'stand-in', extractedVersion: 1, criteria: job.rubric.criteria, coverage: { percent: 50, requiredMet: 2, requiredTotal: 4 } })
  expect(saved.results![0]).toMatchObject({ status: 'EVIDENCED', quote: line, page: 1, boxes: [[expect.any(Number), expect.any(Number), expect.any(Number), expect.any(Number)]] })
  expect(saved.questions).toHaveLength(2) // the third criterion has no evidence
  expect((await ledger.find({ applicationId: _id }).toArray()).map(({ key }) => key)).toEqual([`${_id}:EXTRACTED:v1`, `${_id}:RUBRIC_EVALUATED:v1`])
})

test('the model gets masked text only, as data of its own, in strict mode', async () => {
  willReply(answers(claim(line)))
  await extract((await copy())._id)
  const [{ messages, response_format, model }] = requests as [(typeof requests)[0]]
  expect(model).toBe('stand-in')
  expect(response_format).toMatchObject({ type: 'json_schema', json_schema: { strict: true } })
  expect(messages.map(({ role }) => role)).toEqual(['system', 'user', 'user'])
  expect(messages[2]!.content).toBe(parsed.lines!.map(textOf).join('\n'))
  const sent = JSON.stringify(requests)
  for (const detail of [PERSON.email, PERSON.phone, PERSON.address, PERSON.link, PERSON.name]) expect(sent).not.toContain(detail)
})

test('an invented quote gets one more try that names it, and a true quote is then accepted', async () => {
  willReply(answers(claim('Invented a time machine')), answers(claim(line)))
  const { _id } = await copy()
  await extract(_id)
  expect(requests).toHaveLength(2)
  expect(requests[1]!.messages.at(-1)!.content).toContain('Invented a time machine')
  expect((await load(_id))!.results!.map(({ quote }) => quote)).toEqual([line, line, null, null])
})

test('a quote that is invented twice becomes NOT_FOUND, and what was already proven stays', async () => {
  const second = claim('Walked on the moon')
  second.results[1] = { ...second.results[1]!, quote: 'Also invented the second time' }
  willReply(answers(claim('Invented a time machine')), answers(second))
  const { _id } = await copy()
  await extract(_id)
  expect(requests).toHaveLength(2)
  const saved = (await load(_id))!
  expect(saved.results!.slice(0, 2)).toMatchObject([{ status: 'NOT_FOUND', quote: null, note: expect.any(String) }, { status: 'EVIDENCED', quote: line }])
  expect(JSON.stringify(saved)).not.toMatch(/time machine|moon|invented the second/)
})

test('a resume whose name was not found never reaches the outside model', async () => {
  willReply(answers(claim(line)))
  for (const nameFound of [false, undefined]) {
    const { _id } = await copy({ nameFound })
    await extract(_id)
    expect(await load(_id)).toMatchObject({ status: 'READY', extractedBy: 'offline' })
  }
  expect(requests).toHaveLength(0)
})

test('broken JSON fails three times and ends as FAILED, with no resume text and no key in the logs', async () => {
  willReply(says(`Sure! Here you go: ${line}`), says(JSON.stringify({ results: line })), { status: 400, body: { error: { message: `bad: ${line} secret-test-key`, code: 'json_validate_failed' } } })
  const { _id } = await copy()
  await send('extract', _id)
  for (let i = 0; i < 3; i++) await handleNext('extract', extractResume)
  expect(await load(_id)).toMatchObject({ status: 'PARSED' })
  await Promise.all([handleNext('extract', extractResume), handleNext('extract-dead', failResume)])
  await handleNext('extract-dead', failResume)
  expect(await load(_id)).toMatchObject({ status: 'FAILED' })

  const logs = jest.mocked(console.log).mock.calls.join('\n')
  expect(logs.match(/message_failed/g)).toHaveLength(3)
  expect(logs).toContain('json_validate_failed')
  expect(logs).not.toContain(line)
  expect(logs).not.toContain('secret-test-key')
}, 90_000)

test('five times "too many requests" does not fail a resume, and its message stays hidden', async () => {
  willReply(tooMany('1'), tooMany('0.2'), tooMany('1'), tooMany('0'), tooMany('1'), answers(claim(line)))
  const { _id } = await copy()
  await send('extract', _id)
  const hidden: number[] = []
  await handleNext('extract', (id, hide) => extractResume(id, (seconds) => (hidden.push(seconds), hide(seconds))))
  expect(requests).toHaveLength(6)
  expect(hidden).toEqual(Array(5).fill(301)) // the wait, plus the usual five minutes to work
  expect(await load(_id)).toMatchObject({ status: 'READY', extractedBy: 'stand-in' })
  expect(await countMessages('extract')).toBe(0)
})

test('an account without money fails instead of waiting for ever', async () => {
  willReply(tooMany('1', 'insufficient_quota'))
  await expect(extract((await copy())._id)).rejects.toThrow('insufficient_quota')
  expect(requests).toHaveLength(1)
})

test('a daily limit pauses the worker, shows why, and loses nothing', async () => {
  willReply(tooMany('3600'), answers(claim(line)))
  const first = await copy()
  await send('extract', first._id)
  await handleNext('extract', extractResume)
  expect(await load(first._id)).toMatchObject({ status: 'PARSED' })
  expect(await countMessages('extract')).toBe(1) // a fresh message, so nothing counts as a failure

  expect(Math.abs(pause.until!.getTime() - Date.now() - 3600_000)).toBeLessThan(5000)

  const other = await copy() // arrives from the parser during the pause
  pause.until = new Date(Date.now() + 3000) // most of the hour is over
  const { until } = pause
  const waiting = waitOutPause()
  while (!(await progressOf(first.batchId)) || !(await progressOf(other.batchId))) await sleep(50)
  for (const { batchId } of [first, other]) {
    const { pausedUntil } = (await progressOf(batchId)) as { pausedUntil: { toDate: () => Date } }
    expect(pausedUntil.toDate()).toEqual(until)
  }
  await waiting
  expect(Date.now()).toBeGreaterThanOrEqual(until.getTime())

  expect(requests).toHaveLength(1) // nothing was asked during the pause
  expect(await progressOf(first.batchId)).toMatchObject({ pausedUntil: null })
  await handleNext('extract', extractResume)
  expect(await load(first._id)).toMatchObject({ status: 'READY', extractedBy: 'stand-in' })
})

test('processing with the real parser and worker works end to end', async () => {
  willReply(answers(claim(line)))
  const { _id } = await saveResume(job._id)
  await processResume(_id)
  expect(await load(_id)).toMatchObject({ status: 'READY', extractedBy: 'stand-in' })
})
