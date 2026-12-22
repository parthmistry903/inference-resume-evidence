// Program 1 of 3. The only one the browser talks to: checks who is asking, saves records, fills the queue.
import express from 'express'
import { config } from './config.ts'
import { errorHandler, limitPerMinute, notFound, signedIn } from './http.ts'
import { log } from './log.ts'
import { applicationRoutes } from './routes/applications.ts'
import { batchRoutes } from './routes/batches.ts'
import { jobRoutes, listBatches } from './routes/jobs.ts'
import { ledgerRoutes } from './routes/ledger.ts'
import { webhookRoutes } from './routes/webhooks.ts'
import { applications, countByStatus, createIndexes, jobs, pingDatabases } from './services/db.ts'
import { createKeys } from './services/keys.ts'
import { repairCopies } from './services/ledger.ts'
import { createQueues, pingQueues } from './services/queue.ts'
import { createBuckets, pingStorage } from './services/storage.ts'
import { finishErasures } from './services/vault.ts'

export const app = express()

app.get('/health', async (_req, res) => {
  const [mongodb, s3, sqs] = (await Promise.allSettled([pingDatabases(), pingStorage(), pingQueues()])).map(
    (check) => check.status === 'fulfilled',
  )
  const ok = mongodb && s3 && sqs
  res.status(ok ? 200 : 503).json({ ok, mongodb, s3, sqs })
})

app.use((req, res, next) => {
  const started = Date.now()
  const { method, path } = req // paths hold only IDs
  res.on('finish', () => log('request', { method, path, status: res.statusCode, ms: Date.now() - started }))
  next()
})

app.use('/api', webhookRoutes) // before the login check: it has its own signature and body limit
app.use('/api', limitPerMinute(600), signedIn, express.json())

app.get('/api/overview', async (_req, res) => {
  const countReady = (band: 'CLEAR' | 'REVIEW' | 'HIGH_RISK') => applications.countDocuments({ status: 'READY', band })
  const [openJobs, counts, CLEAR, REVIEW, HIGH_RISK, newest] = await Promise.all([
    jobs.countDocuments({ status: 'OPEN' }),
    countByStatus({}),
    countReady('CLEAR'),
    countReady('REVIEW'),
    countReady('HIGH_RISK'),
    listBatches({}),
  ])
  const titles = new Map((await jobs.find({ _id: { $in: newest.map(({ jobId }) => jobId) } }).toArray()).map((job) => [job._id, job.title]))
  const recentBatches = newest.map((batch) => ({ ...batch, jobTitle: titles.get(batch.jobId) }))
  res.json({ openJobs, applications: counts, waitingByBand: { CLEAR, REVIEW, HIGH_RISK }, recentBatches })
})

app.use('/api', jobRoutes, batchRoutes, applicationRoutes, ledgerRoutes)
app.use(() => {
  throw notFound('Page')
})
app.use(errorHandler)

// Creates anything that is missing. The parser and the worker start only after this.
export async function setUp() {
  await Promise.all([createIndexes(), createBuckets(), createQueues(), createKeys()])
}

if (import.meta.main) {
  await setUp()
  await finishErasures()
  await repairCopies()
  app.listen(config.PORT, () => log('api_ready', { port: config.PORT }))
}
