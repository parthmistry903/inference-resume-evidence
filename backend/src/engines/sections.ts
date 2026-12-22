// Works out which part of a resume each line belongs to, and which lines only name a job.
import type { Line } from '../../../shared/types.ts'

export type Section = 'top' | 'experience' | 'education' | 'other'

const HEADINGS: Record<Exclude<Section, 'top'>, RegExp> = {
  experience: /^(work |professional |relevant )?(experience|employment|work history|employment history|career history)$/,
  education: /^(education|academics?|academic background|qualifications|education and training)$/,
  other: /^((technical |key |core )?skills|(professional )?(summary|profile)|about( me)?|objective|contact|interests|hobbies|(personal )?projects|certifications?|courses|languages|awards|achievements|publications|volunteering|references)$/,
}

export const textOf = (line: Line) => line.words.map((word) => word.text).join(' ')

export function sectionsOf(lines: Line[]): Section[] {
  let section: Section = 'top'
  return lines.map((line) => {
    const text = textOf(line).toLowerCase().replace('&', 'and').replace(/[^a-z ]/g, '').trim()
    for (const [name, heading] of Object.entries(HEADINGS)) if (heading.test(text)) section = name as Section
    return section
  })
}

// ---- Job headings: title, employer, place and dates ----

const MONTH = String.raw`(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+|(0?[1-9]|1[0-2])\s*[/.-]\s*)?`
const DATE = String.raw`${MONTH}((?:19|20)\d\d)`
// "Mar 2019 - Present"
export const PERIOD = new RegExp(String.raw`\b${DATE}\s*(?:-|–|—|to|until)\s*(?:${DATE}|(present|now|today|current|ongoing))`, 'i')

// Finds the lines that say which job it was, not what the person did there. The dates show where they are:
// the title is on the same line or right next to it, always on the same side within one resume.
export function jobHeadings(lines: Line[]): Set<number> {
  const sections = sectionsOf(lines)
  const text = lines.map(textOf)
  // What a line says besides its dates. A masked word says nothing: "Jun 2024" becomes "[NAME] 2024" for somebody called Jun.
  const rest = text.map((line) => line.replace(PERIOD, '').replace(/\[[A-Z]+\]/g, ''))
  const isAlone = (i: number) => !/\p{L}/u.test(rest[i]!)
  const dated = [...text.keys()].filter((i) => sections[i] === 'experience' && PERIOD.test(text[i]!) && (isAlone(i) || isTitled(rest[i]!)))
  // Dates right under the word "Experience" mean that every title comes below its dates.
  const start = sections.indexOf('experience') // the word itself
  const step = dated[0] === start + 1 && isAlone(dated[0]) ? 1 : -1

  // Some jobs have no dates, or dates we can't read. Then only a line that is all title counts.
  const found = new Set([...dated, ...text.keys().filter((i) => i > start && sections[i] === 'experience' && isTitled(text[i]!, 1))])
  for (const i of dated) {
    let next = i + step
    if (isAlone(i)) {
      found.add(next)
      next += step
    }
    // Employer and title can have a line each, and a long one can take two.
    for (; next > start && sections[next] === 'experience' && isTitled(text[next]!); next += step) found.add(next)
  }
  return found
}

// Written like a title: no bullet in front, and at least this share of the longer words starts with a capital.
function isTitled(text: string, share = 0.5) {
  const words = text.replace(/\(.*?\)/g, '').match(/\p{L}{4,}/gu) ?? []
  const capitals = words.filter((word) => /^\p{Lu}/u.test(word)).length
  return /^[\p{L}\d(]/u.test(text.trim()) && words.length > 0 && capitals >= words.length * share
}
