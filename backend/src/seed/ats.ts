// Pretends to be an ATS: sends five signed webhooks to the newest open job, and one of them twice. Run it with `make ats`.
import { createHmac, randomUUID } from 'node:crypto'
import { config } from '../config.ts'
import { jobs } from '../services/db.ts'
import { makeResume, planClean } from './resumes.ts'

export const API = `http://localhost:${config.PORT}`

export async function sendWebhook(event: { eventId: string; jobId: string; file: string; candidateName: string }) {
  const body = JSON.stringify(event)
  const timestamp = String(Math.floor(Date.now() / 1000))
  const signature = createHmac('sha256', config.WEBHOOK_SECRET!).update(`${timestamp}.${body}`).digest('hex')
  const response = await fetch(`${API}/api/webhooks/ats`, { method: 'POST', headers: { 'x-timestamp': timestamp, 'x-signature': signature }, body })
  if (!response.ok) throw new Error(`The webhook got ${response.status}: ${await response.text()}`)
  return (await response.json()) as { applicationId: string }
}

if (import.meta.main) {
  const job = await jobs.findOne({ status: 'OPEN' }, { sort: { createdAt: -1 } })
  if (!job) throw new Error('There is no open job. Run `make seed` first')
  for (const plan of planClean(randomUUID(), 5)) {
    const { key, pdf } = await makeResume(plan)
    const event = { eventId: randomUUID(), jobId: job._id, file: Buffer.from(pdf).toString('base64'), candidateName: key.contact.name }
    console.log(`Sent to "${job.title}":`, (await sendWebhook(event)).applicationId)
    if (plan.id === 'clean-0') console.log('Sent again, same application:', (await sendWebhook(event)).applicationId)
  }
  process.exit()
}
