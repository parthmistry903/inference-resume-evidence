// The rule the project stands on: a quote counts only if it is in the resume, word for word.
import { union } from '../../../shared/sanitize.ts'
import type { Answer, Criterion, Line, Question, Result, Word } from '../../../shared/types.ts'

const MAX_QUESTIONS = 3

export type Checked = { results: Result[]; questions: Question[]; failed: { criterionId: string; quote: string }[] }

// Turns an answer into results that can be shown. `failed` lists the quotes that are not in the resume.
export function checkAnswer(criteria: Criterion[], lines: Line[], answer: Answer): Checked {
  const failed: Checked['failed'] = []
  const results = criteria.map(({ id: criterionId }): Result => {
    const nothing = { criterionId, status: 'NOT_FOUND' as const, value: null, quote: null, page: null, boxes: [] }
    const given = answer.results.find((result) => result.criterionId === criterionId)
    if (!given) return { ...nothing, note: 'No answer was given for this criterion' }
    if (given.status === 'NOT_FOUND') return { ...nothing, note: null }
    const found = findQuote(lines, given.quote ?? '')
    if (!found) {
      failed.push({ criterionId, quote: given.quote ?? '' })
      return { ...nothing, note: 'The quote given as evidence is not in the resume, so it was thrown away' }
    }
    // The value is shown as a fact, so it has to be part of the quote too.
    const value = given.value && found.quote.includes(tidy(given.value)) ? tidy(given.value) : null
    return { criterionId, status: given.status, value, ...found, note: null }
  })
  const proven = new Set(results.filter(({ quote }) => quote).map(({ criterionId }) => criterionId))
  const questions = answer.questions.filter(({ criterionId, text }) => proven.has(criterionId) && text.trim()).slice(0, MAX_QUESTIONS)
  return { results, questions, failed }
}

// Evens out how the same text can be typed: spaces, curly quotes, long dashes, joined letters such as "ﬁ".
// It never changes a word.
const tidy = (text: string) =>
  text
    .normalize('NFC')
    .replace(/[\uFB00-\uFB06]/g, (joined) => joined.normalize('NFKC'))
    .replace(/[\u00AD\u200B-\u200D\u2060\uFEFF]/g, '') // invisible marks
    .replace(/[‘’‚‛′]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/[‐‑‒–—―−]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()

export function findQuote(lines: Line[], quote: string) {
  const wanted = tidy(quote)
  if (!/[\p{L}\d]/u.test(wanted)) return undefined

  // The whole resume as one text, remembering where each word starts. A quote may run on to the next line.
  const words: { start: number; end: number; line: Line; box: Word['box'] }[] = []
  let text = ''
  for (const line of lines) {
    for (const word of line.words) {
      const clean = tidy(word.text)
      if (!clean) continue
      words.push({ start: text.length, end: text.length + clean.length, line, box: word.box })
      text += `${clean} `
    }
  }

  for (let start = text.indexOf(wanted); start >= 0; start = text.indexOf(wanted, start + 1)) {
    const end = start + wanted.length
    const covered = words.filter((word) => word.start < end && word.end > start)
    const before = text.slice(covered[0]!.start, start)
    const after = text.slice(end, covered.at(-1)!.end)
    // Whole words only: "Java" is not in "JavaScript", nor "5" in "15". A slash separates words: "CI/CD".
    if (!/(^|\/)[^\p{L}\d]*$/u.test(before) || !/^[^\p{L}\d+#%]*(\/|$)/u.test(after)) continue
    // One box per line. If the quote runs on to the next page, only its beginning is marked.
    const page = covered[0]!.line.page
    const onPage = Map.groupBy(covered.filter(({ line }) => line.page === page), ({ line }) => line)
    const boxes = [...onPage.values()].map((part) => part.map(({ box }) => box).reduce(union))
    return { quote: wanted, page, boxes }
  }
}
