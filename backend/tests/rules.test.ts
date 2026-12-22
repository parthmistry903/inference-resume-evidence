// Coverage: the calculation itself, and what must hold for every possible input.
import { expect, test } from '@jest/globals'
import { coverageOf } from '../../shared/rules.ts'
import type { Criterion, Result } from '../../shared/types.ts'
import { randomFrom } from '../src/seed/people.ts'

type Status = Result['status']
const STATUSES: Status[] = ['NOT_FOUND', 'PARTIAL', 'EVIDENCED'] // from worst to best

const criterion = (id: string, weight: number, required: boolean): Criterion => ({ id, label: id, description: id, weight, required })
const resultsOf = (statuses: Status[]) => statuses.map((status, i) => ({ criterionId: `c${i}`, status }))

test('weights, half points and must-haves are counted as written in ARCHITECTURE', () => {
  const criteria = [criterion('c0', 5, true), criterion('c1', 3, true), criterion('c2', 2, false), criterion('c3', 2, false)]
  expect(coverageOf(criteria, resultsOf(['EVIDENCED', 'PARTIAL', 'NOT_FOUND', 'EVIDENCED']))).toEqual({
    rulesVersion: '1',
    percent: 71, // (5 + 1.5 + 0 + 2) of 12
    requiredMet: 1,
    requiredTotal: 2,
    missing: ['c1'], // a partial must-have is still missing
  })
  expect(coverageOf(criteria, [])).toMatchObject({ percent: 0, missing: ['c0', 'c1'] })
})

test('in 2,000 random cases, the same input gives the same answer and better evidence never lowers it', () => {
  const random = randomFrom('rules')
  for (let i = 0; i < 2000; i++) {
    const criteria = Array.from({ length: random.between(4, 8) }, (_, n) => criterion(`c${n}`, random.between(1, 5), random.chance(0.5)))
    const statuses = criteria.map(() => random.pick(STATUSES))
    const before = coverageOf(criteria, resultsOf(statuses))
    expect(coverageOf(structuredClone(criteria), resultsOf(statuses).reverse())).toEqual(before)
    expect(before.percent).toBeGreaterThanOrEqual(0)
    expect(before.percent).toBeLessThanOrEqual(100)
    expect(before.requiredTotal - before.requiredMet).toBe(before.missing.length)

    const at = random.between(0, criteria.length - 1)
    const better = statuses.with(at, STATUSES[Math.min(2, STATUSES.indexOf(statuses[at]!) + 1)]!)
    const after = coverageOf(criteria, resultsOf(better))
    expect(after.percent).toBeGreaterThanOrEqual(before.percent)
    expect(after.requiredMet).toBeGreaterThanOrEqual(before.requiredMet)
  }
})
