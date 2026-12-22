// What happens to a finished resume when the rubric of its job is edited.
import { isDeepStrictEqual } from 'node:util'
import { coverageOf } from '../../../shared/rules.ts'
import type { Criterion } from '../../../shared/types.ts'
import { applications, jobs } from './db.ts'

// What the evidence depends on. Weights and the required flag only matter for the calculation.
const wordingOf = (criteria: Criterion[]) =>
  criteria.map(({ id, label, description }) => ({ id, label, description })).sort((a, b) => (a.id < b.id ? -1 : 1))

// Brings a READY resume to the newest rubric. A decided one is never touched: it is not READY.
export async function applyRubric(applicationId: string) {
  const application = await applications.findOne({ _id: applicationId, status: 'READY' })
  if (!application?.criteria) return
  const { rubric } = (await jobs.findOne({ _id: application.jobId }))!
  if (application.rubricVersion === rubric.version) return

  // Saved only if nobody decided or changed the version since we read it.
  const unchanged = { _id: applicationId, status: 'READY' as const, rubricVersion: application.rubricVersion }
  if (isDeepStrictEqual(wordingOf(application.criteria), wordingOf(rubric.criteria))) {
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
