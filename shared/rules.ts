// Calculates coverage from the evidence. No model and no randomness: the same input always gives the same answer.
import type { Coverage, Criterion, Result } from './types.ts'

const RULES_VERSION = '1' // raise it whenever the calculation changes
const POINTS = { EVIDENCED: 1, PARTIAL: 0.5, NOT_FOUND: 0 }

// What the evidence depends on. If this changes, a resume has to be read again. Weights and the required flag only change the sum.
export const wordingOf = (criteria: Criterion[]) => JSON.stringify(criteria.map(({ id, label, description }) => [id, label.trim(), description.trim()]).sort())

export function coverageOf(criteria: Criterion[], results: Pick<Result, 'criterionId' | 'status'>[]): Coverage {
  const statusOf = ({ id }: Criterion) => results.find((result) => result.criterionId === id)?.status ?? 'NOT_FOUND'
  const total = criteria.reduce((sum, criterion) => sum + criterion.weight, 0)
  const earned = criteria.reduce((sum, criterion) => sum + criterion.weight * POINTS[statusOf(criterion)], 0)
  const required = criteria.filter((criterion) => criterion.required)
  const missing = required.filter((criterion) => statusOf(criterion) !== 'EVIDENCED').map(({ id }) => id)
  return {
    rulesVersion: RULES_VERSION,
    percent: Math.round((100 * earned) / total),
    requiredMet: required.length - missing.length,
    requiredTotal: required.length,
    missing,
  }
}
