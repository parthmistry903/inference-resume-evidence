// Signals, bands and copies.
import { expect, test } from '@jest/globals'
import type { Finding } from '../../shared/sanitize.ts'
import type { Line, Signal } from '../../shared/types.ts'
import { bandOf, findSignals } from '../src/engines/integrity.ts'
import { bandKeys, isCopy, minhash, similarity } from '../src/engines/minhash.ts'

const today = new Date('2026-12-15')
const toLines = (rows: string[]): Line[] => rows.map((row) => ({ page: 1, words: row.split(' ').map((text) => ({ text, box: [0, 0, 1, 1] })) }))
const kinds = (rows: string[], email: string | null = null, findings: Finding[] = []) =>
  findSignals({ lines: toLines(rows), findings, email, today }).map((signal) => signal.kind)

test('one strong signal means review, two mean high risk, and one weak signal never raises the band', () => {
  const signal = (strength: 'strong' | 'weak'): Signal => ({ kind: 'HIDDEN_TEXT', strength, detail: '' })
  const band = (strong: number, weak: number) => bandOf([...Array.from({ length: strong }, () => signal('strong')), ...Array.from({ length: weak }, () => signal('weak'))])
  expect([band(0, 0), band(0, 1)]).toEqual(['CLEAR', 'CLEAR'])
  expect([band(1, 0), band(0, 2), band(1, 1)]).toEqual(['REVIEW', 'REVIEW', 'REVIEW'])
  expect([band(2, 0), band(1, 2)]).toEqual(['HIGH_RISK', 'HIGH_RISK'])
})

test('hidden text counts from three words, a throwaway email counts always', () => {
  const hidden = (wordCount: number): Finding[] => [{ page: 1, box: [0, 0, 1, 1], reason: 'TINY', wordCount, text: 'x' }]
  expect(kinds([], null, hidden(2))).toEqual([])
  expect(kinds([], null, [...hidden(2), ...hidden(1)])).toEqual(['HIDDEN_TEXT'])
  expect(kinds([], 'a@mailinator.com')).toEqual(['DISPOSABLE_EMAIL'])
  expect(kinds([], 'a@mail.example')).toEqual([])
})

test('two full-time jobs may overlap by two months, not more', () => {
  const jobs = (first: string, second: string) => kinds(['Experience', 'Engineer, Oakline', first, 'Engineer, Juniper', second])
  expect(jobs('Jan 2022 – Present', 'Mar 2019 – Mar 2022')).toEqual([])
  expect(jobs('Jan 2022 – Present', 'Mar 2019 – Apr 2022')).toEqual(['OVERLAPPING_JOBS'])
  expect(jobs('01/2022 - 11/2024', '06/2023 to now')).toEqual(['OVERLAPPING_JOBS'])
  expect(jobs('2020 - 2022', '2018 - 2020')).toEqual([])
  expect(jobs('2020 - 2024', '2018 - 2023')).toEqual(['OVERLAPPING_JOBS'])
})

test('part-time work and studies may overlap with a job', () => {
  expect(kinds(['Experience', 'Engineer, Oakline', 'Jan 2020 – Present', 'Writer, Juniper (part-time)', 'Jan 2020 – Present'])).toEqual([])
  expect(kinds(['Experience', 'Engineer, Oakline', 'Jan 2020 – Present', 'Education', 'MSc, Eastmoor', 'Jan 2020 – Jan 2022'])).toEqual([])
})

const words = Array.from({ length: 200 }, (_, i) => `word${i}`)
const print = (text: string, nameHash: string | null, emailHash: string | null) => {
  const numbers = minhash(text)
  return { minhash: numbers, bandKeys: bandKeys(numbers), nameHash, emailHash }
}

test('minhash is close to the real share of common pieces', () => {
  const half = [...words.slice(0, 134), ...words.slice(134).map((word) => `${word}x`)]
  // 130 of 196 pieces are the same on each side, so 130 of 262 in all
  expect(Math.abs(similarity(minhash(words.join(' ')), minhash(half.join(' '))) - 130 / 262)).toBeLessThan(0.15)
  expect(similarity(minhash(words.join(' ')), minhash(words.join(' ')))).toBe(1)
  expect(similarity(minhash(words.join(' ')), minhash([...words].reverse().join(' ')))).toBeLessThan(0.1)
})

test('the same text is a copy only when both the name and the email differ', () => {
  const text = words.join(' ')
  const own = print(text, 'ana', 'ana@')
  expect(isCopy(own, print(text, 'ben', 'ben@'))).toBe(true)
  expect(isCopy(own, print(text, 'ana', 'other@'))).toBe(false)
  expect(isCopy(own, print(text, 'ben', 'ana@'))).toBe(false)
  expect(isCopy(print(text, null, null), print(text, null, null))).toBe(true) // unknown is not the same person
  expect(isCopy(own, print([...words].reverse().join(' '), 'ben', 'ben@'))).toBe(false)
})
