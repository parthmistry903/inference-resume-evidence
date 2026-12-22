// The public site has no server. This file answers the same requests inside the visitor's tab, starting from what
// `make snapshot` recorded. Changes live in memory only, so a reload brings the recording back.
// Coverage, quotes and the ledger are not imitated: they are the same files that the backend runs.
import { config, prettifyError } from 'zod'
import { matchOffline } from '../../../../backend/src/engines/offline.ts'
import { checkAnswer } from '../../../../backend/src/engines/quotes.ts'
import { hashOf, verifyChain } from '../../../../shared/chain.ts'
import { coverageOf, wordingOf } from '../../../../shared/rules.ts'
import { DecisionInput, JobInput, type Application, type Batch, type Job, type LedgerRecord } from '../../../../shared/types.ts'
import type { Card, Json, Method } from '../api.ts'
import { currentRole } from './auth.ts'

config({ jitless: true }) // Zod builds faster checks with eval, which the headers of the public site forbid

export type Resume = Json<Application> & { person: Card['person'] }
export type Recording = {
  recordedAt: string
  commit: string
  jobs: Json<Job>[]
  batches: Json<Batch>[]
  applications: Resume[] // in order of arrival
  publicKey: string
  records: LedgerRecord[] // oldest first
}

let loading: Promise<Recording> | undefined
let lastRecorded = 0 // records after this one were written in this tab
const originals = new Map<number, LedgerRecord>() // what a visitor changed in the ledger, as it was

async function load() {
  loading ??= fetch('/snapshot/data.json').then((response) => response.json() as Promise<Recording>)
  try {
    const recording = await loading
    lastRecorded ||= recording.records.length
    return recording
  } catch (error) {
    loading = undefined // so "Try again" does
    throw error
  }
}

const refuse = (status: number, code: string, message: string) => Response.json({ error: { code, message } }, { status })
const notFound = (what: string) => refuse(404, 'NOT_FOUND', `${what} not found`)

export async function ask(method: Method, path: string, body?: unknown): Promise<Response> {
  const data = await load()
  const { pathname, searchParams } = new URL(path, location.origin)
  const [kind, id = '', part, page] = pathname.slice(1).split('/')
  const job = data.jobs.find(({ _id }) => _id === id)
  const resume = data.applications.find(({ _id }) => _id === id)

  switch ([method, kind, id && ':id', part].filter(Boolean).join(' ')) {
    case 'GET recording':
      return Response.json({ recordedAt: data.recordedAt, commit: data.commit, readBy: [...new Set(data.applications.map(({ extractedBy }) => extractedBy).filter(Boolean))] })
    case 'GET overview':
      return Response.json(overviewOf(data))
    case 'GET jobs':
      return Response.json(data.jobs.map((job) => ({ ...job, applications: countByStatus(data.applications.filter(({ jobId }) => jobId === job._id)) })))
    case 'POST jobs':
    case 'PUT jobs :id': {
      const input = JobInput.safeParse(body)
      if (!input.success) return refuse(400, 'INVALID_INPUT', prettifyError(input.error))
      return Response.json(await saveJob(data, job, input.data))
    }
    case 'GET jobs :id':
      if (!job) return notFound('Job')
      return Response.json({ ...job, applications: countByStatus(data.applications.filter(({ jobId }) => jobId === id)), recentBatches: newestBatches(data, id) })
    case 'GET jobs :id applications':
      return Response.json(listCandidates(data, id, searchParams))
    case 'GET applications :id': {
      if (!resume) return notFound('Application')
      if (resume.status === 'ERASED') return refuse(410, 'ERASED', 'This person was erased')
      const { title, status, rubric } = data.jobs.find(({ _id }) => _id === resume.jobId)!
      return Response.json({ ...resume, job: { title, status, rubricVersion: rubric.version } })
    }
    case 'GET applications :id pages':
      return fetch(`/snapshot/pages/${id}-${page}.png`)
    case 'POST applications :id decision':
      return Response.json(await decide(data, resume!, body))
    case 'DELETE applications :id person':
      await erase(data, resume!)
      return Response.json({ status: 'ERASED' })
    case 'GET ledger': {
      const before = Number(searchParams.get('before') ?? Infinity)
      return Response.json({ total: data.records.length, records: data.records.filter(({ seq }) => seq < before).slice(-100).reverse() })
    }
    case 'GET ledger :id': // "verify"
      return Response.json(await verify(data))
    // The next two exist only here. They play somebody who has got into the database.
    case 'PUT ledger :id':
      changeRecord(data, Number(id), body as Partial<LedgerRecord>)
      return Response.json({})
    case 'DELETE ledger :id':
      changeRecord(data, Number(id), originals.get(Number(id))!)
      return Response.json({})
    default:
      return refuse(501, 'RECORDED', 'This public site has no server, so it can’t read a file again. Run the project on your own computer for that: it takes one command.')
  }
}

// ---- Reading ----

function countByStatus(resumes: Resume[]) {
  return Object.fromEntries(Map.groupBy(resumes, ({ status }) => status).entries().map(([status, list]) => [status, list.length]))
}

function newestBatches({ batches, applications }: Recording, jobId?: string) {
  return batches
    .filter((batch) => !jobId || batch.jobId === jobId)
    .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 10)
    .map((batch) => ({ ...batch, applications: countByStatus(applications.filter(({ batchId }) => batchId === batch._id)) }))
}

function overviewOf(data: Recording) {
  const waiting = (band: Resume['band']) => data.applications.filter((resume) => resume.status === 'READY' && resume.band === band).length
  return {
    openJobs: data.jobs.filter(({ status }) => status === 'OPEN').length,
    applications: countByStatus(data.applications),
    waitingByBand: { CLEAR: waiting('CLEAR'), REVIEW: waiting('REVIEW'), HIGH_RISK: waiting('HIGH_RISK') },
    recentBatches: newestBatches(data).map((batch) => ({ ...batch, jobTitle: data.jobs.find(({ _id }) => _id === batch.jobId)!.title })),
  }
}

const PAGE_SIZE = 50

function listCandidates({ applications }: Recording, id: string, filter: URLSearchParams) {
  const wanted = (name: 'status' | 'band' | 'batchId', resume: Resume) => !filter.get(name) || filter.get(name) === resume[name]
  const found = applications.filter((resume) => resume.jobId === id && wanted('status', resume) && wanted('band', resume) && wanted('batchId', resume))
  if (filter.get('sort') === 'coverage') found.sort((a, b) => (b.coverage?.percent ?? -1) - (a.coverage?.percent ?? -1))
  const start = (Number(filter.get('page') ?? 1) - 1) * PAGE_SIZE
  return { total: found.length, pageSize: PAGE_SIZE, applications: found.slice(start, start + PAGE_SIZE).map(({ person, ...resume }) => ({ ...resume, name: person?.name ?? null })) }
}

// ---- Changing ----

async function saveJob(data: Recording, old: Json<Job> | undefined, { criteria, ...details }: JobInput) {
  if (!old) {
    const job = { ...details, _id: crypto.randomUUID(), rubric: { version: 1, criteria }, createdAt: new Date().toISOString() }
    data.jobs.unshift(job) // newest first
    return job
  }
  const version = JSON.stringify(criteria) === JSON.stringify(old.rubric.criteria) ? old.rubric.version : old.rubric.version + 1
  Object.assign(old, details, { rubric: { version, criteria } })
  for (const resume of data.applications) if (resume.jobId === old._id && resume.status === 'READY' && resume.rubricVersion !== version) await applyRubric(data, resume, old)
  return old
}

// The same choice as in backend/src/services/rubric.ts: new weights change the sum, new words mean reading again.
async function applyRubric(data: Recording, resume: Resume, { rubric: { version, criteria } }: Json<Job>) {
  if (wordingOf(resume.criteria!) !== wordingOf(criteria)) {
    const { results, questions } = checkAnswer(criteria, resume.lines!, matchOffline(criteria, resume.lines!))
    Object.assign(resume, { results, questions, extractedBy: 'offline', extractedVersion: version })
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(results)))
    await record(data, 'EXTRACTED', resume._id, { extractedBy: 'offline', rubricVersion: version, resultsDigest: new Uint8Array(digest).toHex() }, `v${version}`)
  }
  const coverage = coverageOf(criteria, resume.results!)
  Object.assign(resume, { criteria, rubricVersion: version, coverage })
  const { rulesVersion, percent, requiredMet, requiredTotal } = coverage
  await record(data, 'RUBRIC_EVALUATED', resume._id, { rubricVersion: version, rulesVersion, percent, requiredMet, requiredTotal }, `v${version}`)
}

async function decide(data: Recording, resume: Resume, body: unknown) {
  const { id, note, ...input } = DecisionInput.parse(body)
  const facts = { ...input, by: `demo-${currentRole()}` }
  const { at } = await record(data, 'HUMAN_DECISION', resume._id, facts, id)
  resume.decision = { ...facts, id, at }
  if (note) resume.person.notes.push({ decisionId: id, text: note })
  if (input.action === 'ADVANCE' || input.action === 'REJECT') resume.status = 'DECIDED'
  return { status: resume.status, decision: resume.decision }
}

async function erase(data: Recording, { _id, jobId, batchId, createdAt }: Resume) {
  data.applications = data.applications.map((resume) => (resume._id === _id ? ({ _id, jobId, batchId, createdAt, status: 'ERASED' } as Resume) : resume))
  await record(data, 'ERASED', _id, {})
}

// ---- The ledger ----

// The real signing key never leaves KMS. Records written in this tab get a key that is made here and forgotten with it.
const curve = { name: 'ECDSA', namedCurve: 'P-256' }
let ownKey: Promise<CryptoKeyPair> | undefined
const keyOfThisTab = () => (ownKey ??= crypto.subtle.generateKey(curve, false, ['sign', 'verify']))

async function record({ records }: Recording, event: LedgerRecord['event'], applicationId: string, data: LedgerRecord['data'], part?: string) {
  const last = records.at(-1)!
  const key = [applicationId, event, part].filter(Boolean).join(':')
  const content = { seq: last.seq + 1, key, event, applicationId, at: new Date().toISOString(), data, prevHash: last.hash }
  const hash = await hashOf(content)
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, (await keyOfThisTab()).privateKey, new TextEncoder().encode(hash))
  const next = { ...content, hash, signature: new Uint8Array(signature).toBase64() }
  records.push(next)
  return next
}

async function verify({ records, publicKey }: Recording) {
  const ownPublicKey = new Uint8Array(await crypto.subtle.exportKey('spki', (await keyOfThisTab()).publicKey)).toBase64()
  const [recorded, own] = await Promise.all([verifyChain(records, publicKey), verifyChain(records, ownPublicKey)])
  const problems = [...recorded.filter(({ seq }) => seq <= lastRecorded), ...own.filter(({ seq }) => seq > lastRecorded)]
  return { ok: !problems.length, checked: records.length, problems }
}

function changeRecord({ records }: Recording, seq: number, change: Partial<LedgerRecord>) {
  const place = records.findIndex((record) => record.seq === seq)
  if (!originals.has(seq)) originals.set(seq, records[place]!)
  records[place] = { ...records[place]!, ...change }
}
