// The quote check, and the offline matcher that has to pass it too.
import { expect, test } from '@jest/globals'
import type { Answer, Criterion, Line } from '../../shared/types.ts'
import { mask } from '../src/engines/mask.ts'
import { matchOffline } from '../src/engines/offline.ts'
import { checkAnswer, findQuote } from '../src/engines/quotes.ts'
import { textOf } from '../src/engines/sections.ts'

// Every word is 10 wide, and every line 10 below the last.
const lineOf = (text: string, row: number, page = 1): Line => ({
  page,
  words: text.split(' ').map((word, i) => ({ text: word, box: [i * 10, row * 10, i * 10 + 9, row * 10 + 9] })),
})
const resume = [
  lineOf('Experience', 0),
  lineOf('Led the team’s move to Node.js, and cut costs by 15%', 1),
  lineOf('Wrote C++ and JavaScript for the ofﬁce – every day', 2),
  lineOf('Built CI/CD pipelines that run', 3),
  lineOf('on every change', 0, 2),
]
const criteria: Criterion[] = ['node', 'sql'].map((id) => ({ id, label: id, description: id, weight: 3, required: true }))
const answer = (quote: string | null, value: string | null = null): Answer => ({
  results: [
    { criterionId: 'node', status: 'EVIDENCED', value, quote },
    { criterionId: 'sql', status: 'NOT_FOUND', value: null, quote: null },
  ],
  questions: [{ criterionId: 'node', text: 'How?' }, { criterionId: 'sql', text: 'Why?' }],
})

test('a true quote is found with its place, whatever quotes, dashes and joined letters it uses', () => {
  expect(findQuote(resume, "the team's move to Node.js")).toEqual({ quote: "the team's move to Node.js", page: 1, boxes: [[10, 10, 59, 19]] })
  expect(findQuote(resume, 'for  the office - every day')).toMatchObject({ page: 1 })
})

test('a quote may run on to the next line, and marks only the page it starts on', () => {
  expect(findQuote(resume, 'by 15% Wrote C++')!.boxes).toEqual([[90, 10, 109, 19], [0, 20, 19, 29]])
  expect(findQuote(resume, 'pipelines that run on every change')).toMatchObject({ page: 1, boxes: [[20, 30, 49, 39]] })
})

test('a changed, shortened or half-cut word is refused', () => {
  const wrong = ['Led the teams move', 'led the team’s move', 'Led the move', 'Java', 'Wrote C', 'by 1', 'costs by 15', 'Node', 'ran on every change', '', ' ', '%']
  for (const quote of wrong) expect([quote, findQuote(resume, quote)]).toEqual([quote, undefined])
  expect(findQuote(resume, 'CD pipelines')).toBeDefined() // a slash does separate words
  expect(findQuote([lineOf('JavaScript and Java', 0)], 'Java')!.boxes).toEqual([[20, 0, 29, 9]]) // looks past the first place
})

test('an invented quote never reaches a result, and its question is dropped', () => {
  const { results, questions, failed } = checkAnswer(criteria, resume, answer('Ten years of Node.js'))
  expect(results[0]).toMatchObject({ status: 'NOT_FOUND', quote: null, value: null, page: null, boxes: [], note: expect.stringContaining('thrown away') })
  expect(failed).toEqual([{ criterionId: 'node', quote: 'Ten years of Node.js' }])
  expect(questions).toEqual([])
  expect(checkAnswer(criteria, resume, answer(null)).results[0]!.status).toBe('NOT_FOUND') // evidence without a quote
})

test('a value is kept only when the quote contains it', () => {
  expect(checkAnswer(criteria, resume, answer('cut costs by 15%', '15%')).results[0]!.value).toBe('15%')
  expect(checkAnswer(criteria, resume, answer('cut costs by 15%', '50%')).results[0]!.value).toBeNull()
})

test('every criterion gets one result, in the order of the rubric, whatever the answer holds', () => {
  const messy: Answer = { results: [{ criterionId: 'other', status: 'EVIDENCED', value: null, quote: 'Experience' }], questions: [] }
  expect(checkAnswer(criteria, resume, messy).results.map(({ criterionId, status }) => [criterionId, status])).toEqual([['node', 'NOT_FOUND'], ['sql', 'NOT_FOUND']])
})

test('the offline matcher tells work from a course, and gives the same answer under another name', () => {
  const lines = (name: string) => [
    lineOf(name, 0),
    lineOf('Experience', 1),
    lineOf('• Built Node.js services for paying customers', 2),
    lineOf('• Completed an online course in Kubernetes', 3),
  ]
  const asked = ['Node.js', 'Kubernetes', 'Negotiation'].map((label) => ({ id: label, label, description: `Has used ${label}`, weight: 3, required: true }))
  const [ana, ben] = ['Ana Moreau', 'Ben Okafor'].map((name) => {
    const masked = mask(lines(name), null).lines
    expect(masked.map(textOf).join()).not.toContain(name)
    return checkAnswer(asked, masked, matchOffline(asked, masked))
  })
  expect(ana!.results.map(({ status }) => status)).toEqual(['EVIDENCED', 'PARTIAL', 'NOT_FOUND'])
  expect(ana!.failed).toEqual([])
  expect(ana!.questions.map(({ criterionId }) => criterionId)).toEqual(['Node.js', 'Kubernetes'])
  expect(ben).toEqual(ana)
})
