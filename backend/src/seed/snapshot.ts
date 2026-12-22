// Records what the real API answers, for the public site. Run it with `make snapshot`.
// It only signs in and reads, like a browser. The file it writes is what frontend/src/lib/snapshot/server.ts starts from.
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import type { LedgerRecord } from '../../../shared/types.ts'
import type { Card, JobDetail } from '../../../frontend/src/lib/api.ts'
import type { Recording, Resume } from '../../../frontend/src/lib/snapshot/server.ts'

const API = 'http://localhost:3000/api'
const FOLDER = '../frontend/public/snapshot'

const answer = await fetch('http://localhost:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=local', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'admin@inference.example', password: process.env.DEMO_PASSWORD, returnSecureToken: true }),
})
const { idToken } = (await answer.json()) as { idToken?: string }
if (!idToken) throw new Error('Could not sign in. Run `make seed` first')

async function get(path: string) {
  const response = await fetch(API + path, { headers: { authorization: `Bearer ${idToken}` } })
  if (!response.ok) throw new Error(`GET ${path} got ${response.status}`)
  return response
}
const read = async <T>(path: string) => (await (await get(path)).json()) as T

rmSync(FOLDER, { recursive: true, force: true })
mkdirSync(`${FOLDER}/pages`, { recursive: true })

const recording: Recording = {
  recordedAt: new Date().toISOString(),
  commit: execFileSync('git', ['rev-parse', '--short', 'HEAD']).toString().trim(),
  jobs: [],
  batches: [],
  applications: [],
  publicKey: '',
  records: [],
}

// The site counts resumes itself, because a visitor can change them. So the counts are left out here.
for (const { _id } of await read<{ _id: string }[]>('/jobs')) {
  const { recentBatches, title, description, status, rubric, createdAt } = await read<JobDetail>(`/jobs/${_id}`)
  recording.jobs.push({ _id, title, description, status, rubric, createdAt })
  recording.batches.push(...recentBatches.map(({ _id, jobId, source, createdBy, createdAt }) => ({ _id, jobId, source, createdBy, createdAt })))
  const { total, applications } = await read<{ total: number; applications: Resume[] }>(`/jobs/${_id}/applications`)
  if (total > applications.length) throw new Error(`Only the first ${applications.length} of ${total} resumes can be recorded`)
  for (const { _id: applicationId, status, batchId, createdAt } of applications) {
    if (status === 'ERASED') {
      recording.applications.push({ _id: applicationId, jobId: _id, batchId, createdAt, status } as Resume)
      continue
    }
    const card = await read<Card>(`/applications/${applicationId}`)
    recording.applications.push({ ...card, job: undefined } as Resume) // the site adds the job, which a visitor can change
    for (const page of (card.pages ?? []).keys()) {
      const image = await get(`/applications/${applicationId}/pages/${page + 1}`)
      writeFileSync(`${FOLDER}/pages/${applicationId}-${page + 1}.png`, await image.bytes())
    }
  }
}

for (let before = Infinity; before > 1; before = recording.records[0]!.seq) {
  const { publicKey, records } = await read<{ publicKey: string; records: LedgerRecord[] }>(`/ledger${before === Infinity ? '' : `?before=${before}`}`)
  recording.publicKey = publicKey
  recording.records.unshift(...records.reverse())
}

writeFileSync(`${FOLDER}/data.json`, JSON.stringify(recording))
const megabytes = (statSync(`${FOLDER}/data.json`).size / 1e6).toFixed(1)
console.log(`Recorded ${recording.jobs.length} jobs, ${recording.applications.length} resumes and ${recording.records.length} ledger records (${megabytes} MB) at commit ${recording.commit}`)
