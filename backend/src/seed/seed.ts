// Fills an empty system: two demo users, five jobs and 63 resumes in every state. Run it with `make seed`.
// Everything goes through the real API, queues, parser and worker. Safe to run again: it then only renews the users.
import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { PDFDocument } from 'pdf-lib'
import type { Application, DecisionInput, Job } from '../../../shared/types.ts'
import type { z } from 'zod'
import { applications, jobs } from '../services/db.ts'
import { auth } from '../services/firebase.ts'
import { savePdf } from '../services/storage.ts'
import { planAttack } from './attacks.ts'
import { API, sendWebhook } from './ats.ts'
import { seedJobs } from './jobs.ts'
import { makeResume, planAttacks, planClean } from './resumes.ts'

const password = process.env.DEMO_PASSWORD
if (!password) throw new Error('DEMO_PASSWORD is missing')

// ---- Users ----

async function signIn(role: 'admin' | 'recruiter') {
  const uid = `demo-${role}`
  const account = { email: `${role}@inference.example`, password }
  await auth.updateUser(uid, account).catch(() => auth.createUser({ uid, ...account }))
  await auth.setCustomUserClaims(uid, { role })
  const url = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=local`
  const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...account, returnSecureToken: true }) })
  const { idToken } = (await response.json()) as { idToken: string }
  return async <T>(method: string, path: string, body?: unknown) => {
    const headers = { authorization: `Bearer ${idToken}`, 'content-type': 'application/json' }
    const answer = await fetch(`${API}/api${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined })
    if (!answer.ok) throw new Error(`${method} ${path} got ${answer.status}: ${await answer.text()}`)
    return (await answer.json()) as T
  }
}

const admin = await signIn('admin')
const recruiter = await signIn('recruiter')
console.log('Demo users are ready')
if (await jobs.countDocuments()) {
  console.log('There are jobs already, so nothing else was added. `make reset` starts from nothing')
  process.exit()
}

// ---- Jobs and resumes ----

const created = new Map<string, Job>()
for (const { id, input } of seedJobs) created.set(id, await admin<Job>('POST', '/jobs', input))

const clean = planClean('demo', 40)
const plans = [...clean, ...planAttacks('demo', 22, clean)]
// Hidden text in a copied resume: two strong signals, so one resume is high risk.
const copied = plans.find(({ copyOf }) => copyOf)!
copied.attack = planAttack(copied.random, copied.job, 'white', 'own line')
const scan = await PDFDocument.create()
scan.addPage() // no text at all, so this one fails

for (const [jobKey, { _id: jobId }] of created) {
  const files: Uint8Array[] = jobKey === seedJobs[0]!.id ? [await scan.save()] : []
  for (const [i, plan] of plans.filter(({ job }) => job.id === jobKey).entries()) {
    const { key, pdf } = await makeResume(plan)
    // Every sixth resume comes from the ATS, the others from an upload.
    if (i % 6 === 5) await sendWebhook({ eventId: randomUUID(), jobId, file: Buffer.from(pdf).toString('base64'), candidateName: key.contact.name })
    else files.push(pdf)
  }
  const { batchId, uploads } = await recruiter<{ batchId: string; uploads: { applicationId: string }[] }>('POST', `/jobs/${jobId}/batches`, { fileSizes: files.map((file) => file.length) })
  // Saved directly: the upload links are made for a browser outside Docker.
  await Promise.all(uploads.map(({ applicationId }, i) => savePdf(applicationId, files[i]!)))
  await recruiter('POST', `/batches/${batchId}/start`)
}

const countUnfinished = () => applications.countDocuments({ status: { $in: ['QUEUED', 'PARSED'] } })
for (let left = await countUnfinished(); left; left = await countUnfinished()) {
  console.log(`${left} resumes left to read`)
  await sleep(5000)
}

// ---- What people did with them. Invented, like the resumes. ----

const decide = ({ _id, rubricVersion }: Application, decision: Pick<z.input<typeof DecisionInput>, 'action' | 'note'> & { reason?: string }) =>
  recruiter('POST', `/applications/${_id}/decision`, { reason: null, id: randomUUID(), reviewMs: 45_000, rubricVersion, ...decision })

for (const { _id: jobId } of created.values()) {
  const list = await recruiter<{ applications: Application[] }>('GET', `/jobs/${jobId}/applications?status=READY&sort=coverage`)
  const [first, second, third, ...rest] = list.applications
  await decide(first!, { action: 'ADVANCE' })
  await decide(second!, { action: 'HOLD', note: 'Compare with the other strong resumes on Friday' })
  await decide(third!, { action: 'CLARIFY', note: 'Ask how large the team was' })
  await decide(rest.at(-1)!, { action: 'REJECT', reason: 'MUST_HAVE_MISSING' })
}

// One erased person, and one job whose decided resumes keep an older rubric
const [edited, last] = [[...created.values()][0]!, [...created.values()].at(-1)!]
const erased = await applications.findOne({ jobId: last._id, status: 'READY' })
await admin('DELETE', `/applications/${erased!._id}/person`)
const { title, description, status, rubric } = edited
await admin('PUT', `/jobs/${edited._id}`, { title, description, status, criteria: rubric.criteria.map((criterion, i) => (i ? criterion : { ...criterion, weight: 4 })) })

console.log('Five jobs and 63 resumes are ready')
process.exit()
