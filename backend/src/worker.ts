// Program 3 of 3. Finds the evidence in each parsed resume, and is the only one that updates live progress.
// It may use the internet, so it has no login for the vault.
import type { Application } from '../../shared/types.ts'
import { applications, jobs } from './services/db.ts'
import { updateProgress } from './services/firebase.ts'
import { consume } from './services/queue.ts'

export async function extractResume(applicationId: string) {
  const application = await applications.findOne({ _id: applicationId })
  if (!application) return
  if (application.status === 'PARSED') await findEvidence(application)
  // Always done, even when the work was done before: the last run may have crashed right here.
  await updateProgress(application.batchId)
}

async function findEvidence({ _id, jobId }: Application) {
  const job = await jobs.findOne({ _id: jobId })
  const { version } = job!.rubric
  // Note which rubric we are using. $max never lowers it, so if the rubric was edited
  // since we read it, the number stays higher and the save below is refused.
  await applications.updateOne({ _id, status: 'PARSED' }, { $max: { rubricVersion: version } })
  // P3 calls the model and the rules here.
  await applications.updateOne({ _id, status: 'PARSED', rubricVersion: version }, { $set: { status: 'READY' } })
}

// A message that failed three times. Only unfinished work can fail, never a finished resume.
export async function failResume(applicationId: string) {
  await applications.updateOne(
    { _id: applicationId, status: { $in: ['QUEUED', 'PARSED'] } },
    { $set: { status: 'FAILED', failure: 'Processing failed three times' } },
  )
  const application = await applications.findOne({ _id: applicationId })
  if (application) await updateProgress(application.batchId)
}

if (import.meta.main) {
  await Promise.all([
    consume('extract', extractResume),
    consume('parse-dead', failResume),
    consume('extract-dead', failResume),
  ])
}
