// Starts the real API for a test file and gives short names to common steps.
import { createHmac, randomUUID } from 'node:crypto'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { jest } from '@jest/globals'
import { GetQueueAttributesCommand } from '@aws-sdk/client-sqs'
import type { Application, Job } from '../../shared/types.ts'
import { app, setUp } from '../src/api.ts'
import { stopOcr } from '../src/engines/ocr.ts'
import { makeResume, planClean } from '../src/seed/resumes.ts'
import { applications, mongo, vaultMongo } from '../src/services/db.ts'
import { auth, firestore } from '../src/services/firebase.ts'
import { sqs, urlOf, type Queue } from '../src/services/queue.ts'
import { deleteFiles } from '../src/services/storage.ts'

// A complete invented resume, and the answers that belong to it
const first = await makeResume(planClean('tests', 1)[0]!)
export const PDF = Buffer.from(first.pdf)
export const PERSON = first.key.contact

let server: Server
let address: string

export async function startApi() {
  jest.spyOn(console, 'log').mockImplementation(() => {}) // the API logs every request
  await setUp()
  server = app.listen(0)
  address = `http://localhost:${(server.address() as AddressInfo).port}`
}

export async function stopApi() {
  server.closeAllConnections()
  server.close()
  // Some of these files are 10 MB.
  for (const { _id } of await applications.find().toArray()) await deleteFiles(_id)
  await stopOcr()
  await mongo.db().dropDatabase()
  await vaultMongo!.db().dropDatabase()
  await mongo.close()
  await vaultMongo!.close()
  await firestore.terminate()
}

// Creates a user with this role and returns a real login token.
export async function signInAs(role?: 'admin' | 'recruiter') {
  const account = { email: `${randomUUID()}@inference.example`, password: 'test-password' }
  const { uid } = await auth.createUser(account)
  if (role) await auth.setCustomUserClaims(uid, { role })
  const response = await fetch(
    `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword`,
    {
      method: 'POST',
      // "owner" is the emulator's admin login. It is needed to name a project other than the default one.
      headers: { authorization: 'Bearer owner', 'content-type': 'application/json' },
      body: JSON.stringify({ ...account, returnSecureToken: true, targetProjectId: process.env.FIREBASE_PROJECT_ID }),
    },
  )
  return ((await response.json()) as { idToken: string }).idToken
}

export async function call<T = unknown>(token: string, method: string, path: string, body?: unknown, base = address) {
  const response = await fetch(base + path, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return { status: response.status, body: (await response.json()) as T }
}

export const jobInput = (changes = {}) => ({
  title: 'Backend engineer',
  description: 'Build and run the services behind an invented shop. '.repeat(3),
  status: 'OPEN',
  criteria: ['Node.js', 'SQL', 'Testing', 'Writing'].map((label) => ({
    id: label,
    label,
    description: `Has used ${label} at work`,
    weight: 3,
    required: true,
  })),
  ...changes,
})

export async function createJob(admin: string) {
  return (await call<Job>(admin, 'POST', '/api/jobs', jobInput())).body
}

export async function createBatch(token: string, jobId: string, files: Uint8Array[]) {
  const { body } = await call<{ batchId: string; uploads: { applicationId: string; url: string }[] }>(
    token,
    'POST',
    `/api/jobs/${jobId}/batches`,
    { fileSizes: files.map((file) => file.length) },
  )
  return body
}

export const upload = (url: string, file: Uint8Array) => fetch(url, { method: 'PUT', body: Buffer.from(file) })

export function sendWebhook(event: object, options: { secret?: string; ageSeconds?: number; base?: string } = {}) {
  const { secret = process.env.WEBHOOK_SECRET!, ageSeconds = 0, base = address } = options
  const body = JSON.stringify(event)
  const timestamp = String(Math.floor(Date.now() / 1000) - ageSeconds)
  const signature = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')
  return fetch(`${base}/api/webhooks/ats`, {
    method: 'POST',
    headers: { 'x-timestamp': timestamp, 'x-signature': signature },
    body,
  })
}

export const newApplication = (changes: Partial<Application> = {}): Application => ({
  _id: randomUUID(),
  jobId: randomUUID(),
  batchId: randomUUID(),
  status: 'QUEUED',
  createdAt: new Date(),
  ...changes,
})

export async function countMessages(queue: Queue) {
  const { Attributes } = await sqs.send(
    new GetQueueAttributesCommand({ QueueUrl: await urlOf(queue), AttributeNames: ['ApproximateNumberOfMessages'] }),
  )
  return Number(Attributes!.ApproximateNumberOfMessages)
}

export const progressOf = async (batchId: string) => (await firestore.doc(`batches/${batchId}`).get()).data()
