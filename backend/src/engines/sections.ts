// Works out which part of a resume each line belongs to, from the headings.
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
