// What happens to a finished resume when the rubric of its job is edited.
import { coverageOf, wordingOf } from '../../../shared/rules.ts'
import { applications, jobs } from './db.ts'

// Brings a READY resume to the newest rubric. A decided one is never touched: it is not READY.
export async function applyRubric(applicationId: string) {
  const application = await applications.findOne({ _id: applicationId, status: 'READY' })
  if (!application?.criteria) return
  const { rubric } = (await jobs.findOne({ _id: application.jobId }))!
  if (application.rubricVersion === rubric.version) return

  // Saved only if nobody decided or changed the version since we read it.
  const unchanged = { _id: applicationId, status: 'READY' as const, rubricVersion: application.rubricVersion }
  if (wordingOf(application.criteria) === wordingOf(rubric.criteria)) {
    const coverage = coverageOf(rubric.criteria, application.results!)
    await applications.updateOne(unchanged, { $set: { criteria: rubric.criteria, rubricVersion: rubric.version, coverage } })
  } else {
    // The old evidence answers other questions, so the resume has to be read again.
    await applications.updateOne(unchanged, {
      $set: { status: 'PARSED', rubricVersion: rubric.version },
      $unset: { criteria: true, results: true, coverage: true, questions: true, extractedBy: true, extractedVersion: true },
    })
  }
}
