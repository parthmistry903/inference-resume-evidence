// Program 3 of 3. Finds the evidence in each parsed resume, and is the only one that updates live progress.
// It may use the internet, so it has no login for the vault.
import { createHash } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { coverageOf } from '../../shared/rules.ts'
import { Application } from '../../shared/types.ts'
import { config } from './config.ts'
import { matchOffline } from './engines/offline.ts'
import { checkAnswer } from './engines/quotes.ts'
import { applications, jobs } from './services/db.ts'
import { updateProgress } from './services/firebase.ts'
import { record } from './services/ledger.ts'
import { askModel, DailyLimit } from './services/model.ts'
import { consume, send, type Handler } from './services/queue.ts'
import { applyRubric } from './services/rubric.ts'

export const pause: { until: Date | null } = { until: null } // set while the model's daily limit is used up

export const extractResume: Handler = async (applicationId, hide) => {
  await applyRubric(applicationId) // it may have been finished on a rubric that was edited since
  const application = await applications.findOne({ _id: applicationId })
  if (!application) return
  if (application.status === 'PARSED') {
    try {
      await findEvidence(application, hide)
    } catch (error) {
      if (!(error instanceof DailyLimit)) throw error
      // A fresh message instead of this one: SQS can hide a message for 12 hours at most, and counts every return as a failure.
      await send('extract', applicationId)
      pause.until = error.until
      return
    }
  }
  // Always done, even when the work was done before: the last run may have crashed right here.
  await recordEvidence(applicationId)
  await updateProgress(application.batchId, pause.until)
}

async function findEvidence({ _id, jobId, lines = [], nameFound }: Application, hide: Parameters<Handler>[1]) {
  const { rubric } = (await jobs.findOne({ _id: jobId }))!
  const { version, criteria } = rubric
  // Note which rubric we are using. $max never lowers it, so if the rubric was edited
  // since we read it, the number stays higher and the save below is refused.
  await applications.updateOne({ _id, status: 'PARSED' }, { $max: { rubricVersion: version } })

  // Without a name we can't be sure the name was masked, so that resume never leaves this computer.
  const useModel = Boolean(config.MODEL_API_KEY) && nameFound === true
  const { results, questions } = useModel ? await askModel(criteria, lines, hide) : checkAnswer(criteria, lines, matchOffline(criteria, lines))
  const found = Application.partial().parse({
    status: 'READY',
    criteria,
    results,
    coverage: coverageOf(criteria, results),
    questions,
    extractedBy: useModel ? config.MODEL_NAME : 'offline',
    extractedVersion: version,
  })
  await applications.updateOne({ _id, status: 'PARSED', rubricVersion: version }, { $set: found })
}

// The digest proves later which evidence was shown, without putting the quotes in the ledger.
async function recordEvidence(applicationId: string) {
  const application = await applications.findOne({ _id: applicationId, status: { $in: ['READY', 'DECIDED'] } })
  if (!application?.results) return
  const { results, coverage, extractedBy, extractedVersion, rubricVersion } = application
  const resultsDigest = createHash('sha256').update(JSON.stringify(results)).digest('hex')
  await record('EXTRACTED', applicationId, { extractedBy: extractedBy!, rubricVersion: extractedVersion!, resultsDigest }, `v${extractedVersion}`)
  const { rulesVersion, percent, requiredMet, requiredTotal } = coverage!
  await record('RUBRIC_EVALUATED', applicationId, { rubricVersion: rubricVersion!, rulesVersion, percent, requiredMet, requiredTotal }, `v${rubricVersion}`)
}

// While the daily limit lasts, no message is taken. New resumes still arrive from the parser,
// so once a minute every waiting batch gets fresh numbers and the time when work goes on.
export async function waitOutPause() {
  if (!pause.until) return
  while (pause.until > new Date()) {
    await updateWaitingBatches()
    await sleep(Math.min(60_000, Math.max(0, pause.until.getTime() - Date.now())))
  }
  pause.until = null
  await updateWaitingBatches()
}

async function updateWaitingBatches() {
  const batchIds = await applications.distinct('batchId', { status: { $in: ['QUEUED', 'PARSED'] } })
  for (const batchId of batchIds) await updateProgress(batchId, pause.until)
}

// A message that failed three times. Only unfinished work can fail, never a finished resume.
export async function failResume(applicationId: string) {
  await applications.updateOne(
    { _id: applicationId, status: { $in: ['QUEUED', 'PARSED'] } },
    { $set: { status: 'FAILED', failure: 'Processing failed three times' } },
  )
  const application = await applications.findOne({ _id: applicationId })
  if (application) await updateProgress(application.batchId, pause.until)
}

if (import.meta.main) {
  await Promise.all([
    consume('extract', extractResume, waitOutPause),
    consume('parse-dead', failResume),
    consume('extract-dead', failResume),
  ])
}
