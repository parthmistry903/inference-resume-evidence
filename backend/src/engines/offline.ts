// Finds evidence by keywords, with no model. Used when there is no model key, and for a resume whose name
// could not be found and masked. It gives the same kind of answer as the model, and its quotes are checked the same way.
import type { Answer, Criterion, Line } from '../../../shared/types.ts'
import { jobHeadings, sectionsOf, textOf } from './sections.ts'

// Words that say nothing about a skill
const COMMON = new Set('a an and are as at been before better by can clear do does etc for from good has have having how in into is it its least like more must not of on one or other others our own part real run similar some such than that the their them they this to used uses using well what when which who with work works you your experience production basics'.split(' '))
// The sentence says the person only came near the skill.
const ONLY_NEAR = /\b(course|tutorial|workshop|training|familiar|basic|beginner|interested|interest|curious|learned|learning|learnt|attended|read|watched|tried|exposure)\b/i

const QUESTIONS = [
  'What was your own part in this? Which decision was yours, and what would you change now?',
  'What was the hardest problem here? How did you find its cause?',
  'How did you know this worked? What did you measure, and what did the number miss?',
]

export function matchOffline(criteria: Criterion[], lines: Line[]): Answer {
  const sections = sectionsOf(lines)
  const headings = jobHeadings(lines)
  const sentences = lines
    .map((line, i) => ({ text: textOf(line).replace(/^[^\p{L}\d[("“]+/u, ''), stems: stemsOf(textOf(line)), atWork: sections[i] === 'experience', isTitle: headings.has(i) || sections[i] === 'top' }))
    .filter(({ stems }) => stems.size > 1) // a section heading or a lone bullet

  const results = criteria.map((criterion) => {
    const label = stemsOf(criterion.label)
    const description = stemsOf(criterion.description)
    // A word of the label counts three times as much as a word of the description.
    const ranked = sentences
      .map(({ text, stems, atWork, isTitle }) => {
        const shared = [...stems].filter((stem) => label.has(stem) || description.has(stem))
        const points = shared.reduce((sum, stem) => sum + (label.has(stem) ? 3 : 1), 0)
        // Four words or fewer are too short to say what the person did.
        const strong = points >= 3 && atWork && !isTitle && text.split(' ').length > 4 && !ONLY_NEAR.test(text)
        return { text, points, strong, isTitle }
      })
      .filter(({ points }) => points >= 2)
      // A job title says which role the person had, so it is a hint. But any real sentence is better.
      .sort((a, b) => Number(b.strong) - Number(a.strong) || Number(a.isTitle) - Number(b.isTitle) || b.points - a.points)
    const best = ranked[0]
    if (!best) return { criterionId: criterion.id, status: 'NOT_FOUND' as const, value: null, quote: null }
    return { criterionId: criterion.id, status: best.strong ? ('EVIDENCED' as const) : ('PARTIAL' as const), value: null, quote: best.text }
  })

  const heaviestFirst = criteria.toSorted((a, b) => b.weight - a.weight).map(({ id }) => results.find((result) => result.criterionId === id)!)
  const questions = heaviestFirst
    .filter(({ quote }) => quote)
    .slice(0, QUESTIONS.length)
    .map(({ criterionId, quote }, i) => ({ criterionId, text: `You wrote: "${quote}". ${QUESTIONS[i]}` }))
  return { results, questions }
}

// Cuts endings off, so that "tests", "tested" and "testing" are one word. Keeps "Node.js", "C++" and "CI/CD" whole.
function stemsOf(text: string) {
  const words = text.toLowerCase().match(/[\p{L}\d][\p{L}\d+#./]*/gu) ?? []
  return new Set(
    words
      .map((word) => word.replace(/[./]+$/, ''))
      .filter((word) => !COMMON.has(word) && /\p{L}/u.test(word))
      .map((word) => (word.length > 4 ? word.replace(/(ings?|ers?|ed|es|s|e)$/, '') : word)),
  )
}
