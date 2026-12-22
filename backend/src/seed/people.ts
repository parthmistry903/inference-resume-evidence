// Invents candidates: who they are, where they worked, and what is true about them for each criterion.
// The same seed always gives the same person, so any single resume can be made again on its own.
import type { Result } from '../../../shared/types.ts'
import type { SeedJob } from './jobs.ts'

const FIRST = 'Dev Aarav Ananya Rohan Priya Kabir Meera Ishaan Nisha Arjun Kavya Vikram Zara Omar Layla Yusuf Amira Hana Kenji Yuki Mei Jun Linh Minh Sofia Mateo Camila Diego Lucía José Inês Rafael Chloé Zoë Lukas Greta Anders Freya Ewa Tomasz Olga Dmitri Amara Kwame Thandi Tunde Grace Mark Owen Ruth Clara Hugo Iris Felix Nora Miles'.split(' ')
const LAST = "Patel Sharma Iyer Mehta Reddy Kapoor Nair Bose Haddad Rahman Farouk Tanaka Sato Chen Wong Nguyen Tran García Romero Silva Costa Moreau Dubois Müller Schäfer Lindqvist Berg Nowak Kowalska Petrov Okafor Mensah Dlamini Adeyemi O'Brien Murphy Hughes Clarke Walker Fletcher Banks Stone Rivers Marsh Cook Hale Winters Frost Bell Page".split(' ')
const COMPANIES = 'Northwind Copperleaf Bluefinch Oakline Harbourlight Pixelmoor Tidemark Fernhill Quillstone Lanternfish Ashgrove Brightwater Cedarpost Driftbyte Embervale Foxglove Greywater Hollybank Ironbridge Juniper Kestrel Larkfield Mossway Nettlebed Orchardby Pennywhistle Rookery Saltmarsh Thistledown Umberfield'.split(' ')
const COMPANY_KINDS = ['Labs', 'Systems', 'Retail', 'Logistics', 'Health', 'Software', 'Group', 'Foods', 'Travel', 'Energy']
const INDUSTRIES = ['retail', 'health', 'travel', 'logistics', 'energy', 'finance', 'education', 'food']
const SCHOOLS = ['Riverton Institute of Technology', 'University of Eastmoor', 'Kelvinside College', 'Lakeshore State University', 'Vindhya Engineering College', 'Northgate Polytechnic', 'St Aldan University', 'Coral Bay University']
const DEGREES = ['B.Tech in Computer Science', 'BSc in Mathematics', 'BA in Economics', 'B.E. in Information Technology', 'BSc in Psychology', 'BA in Design', 'MSc in Data Science', 'Diploma in Business']
const HOBBIES = ['Long-distance cycling', 'Volunteer at the city library', 'Chess club treasurer', 'Learning the cello', 'Community garden', 'Film photography', 'Weekend football referee', 'Baking bread']
const STREETS = ['Maple Street', 'Station Road', 'Mill Lane', 'Garden Avenue', 'Church Road', 'Park Street', 'Hill Road', 'Lake Drive']

// ---- Random numbers that repeat for the same seed (mulberry32, seeded with an FNV hash) ----

export type Random = ReturnType<typeof randomFrom>

export function randomFrom(seed: string) {
  let state = 2166136261
  for (const letter of seed) state = Math.imul(state ^ letter.codePointAt(0)!, 16777619)
  const next = () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32
  }
  const between = (low: number, high: number) => low + Math.floor(next() * (high - low + 1))
  const pick = <T>(list: readonly T[]): T => list[between(0, list.length - 1)]!
  const chance = (probability: number) => next() < probability
  const some = <T>(list: readonly T[], count: number) =>
    list.map((item) => ({ item, order: next() })).sort((a, b) => a.order - b.order).slice(0, count).map(({ item }) => item)
  return { between, pick, chance, some }
}

// ---- One candidate ----

export type Contact = { name: string; email: string; phone: string; address: string; link: string; pronouns: string | null }
// Months are counted from year 0, so subtracting two of them gives a length.
export type Stint = { title: string; company: string; kind: string | null; from: number; to: number | null; points: string[] }
export type Candidate = {
  contact: Contact
  title: string
  summary: string
  skills: string[]
  stints: Stint[] // newest first
  education: { degree: string; school: string; from: number; to: number }[]
  hobbies: string[]
  facts: Record<string, Result['status']>
}

export const NOW = 2026 * 12 + 11 // December 2026. Fixed, so the files never change.

// `index` picks the name, so the first few thousand people all have different ones.
export function makeContact(random: Random, index: number): Contact {
  const first = FIRST[index % FIRST.length]!
  const last = LAST[(index * 7 + Math.floor(index / FIRST.length)) % LAST.length]!
  const plain = (text: string) => text.normalize('NFD').replace(/[^A-Za-z]/g, '').toLowerCase()
  const handle = random.pick([`${plain(first)}.${plain(last)}`, `${plain(first)}${plain(last)}`, `${plain(first)[0]}${plain(last)}${random.between(10, 99)}`])
  const digits = (count: number) => Array.from({ length: count }, () => random.between(0, 9)).join('')
  const street = `${random.between(2, 240)} ${random.pick(STREETS)}`
  const [phone, address] = random.pick([
    [`+91 9${digits(4)} ${digits(5)}`, `${street}, Pune 411${digits(3)}`],
    [`(${random.pick([212, 415, 617])}) 555-01${digits(2)}`, `${street}, Springfield, IL 627${digits(2)}`],
    [`+44 20 7946 0${digits(3)}`, `${street}, Leeds LS${random.between(1, 9)} ${random.between(1, 9)}AB`],
  ])
  return {
    name: `${first} ${last}`,
    email: `${handle}@${random.pick(['mail.example', 'post.example', 'inbox.example'])}`,
    phone: phone,
    address: address,
    link: random.pick([`linkedin.com/in/${handle}`, `github.com/${handle}`, `https://${handle}.example`]),
    pronouns: random.chance(0.15) ? random.pick(['she/her', 'he/him', 'they/them']) : null,
  }
}

export function makeCandidate(random: Random, job: SeedJob, index: number): Candidate {
  const fill = (text: string) => text.replaceAll('{n}', () => String(random.between(2, 9))).replaceAll('{p}', () => String(random.between(11, 89)))

  // How strong this person is decides how many criteria they can prove.
  const [proves, hints] = random.pick([[0.9, 0.05], [0.6, 0.25], [0.3, 0.4], [0.1, 0.3]])
  const points: string[] = []
  for (const { id } of job.input.criteria) {
    const luck = random.between(0, 99) / 100
    if (luck < proves) points.push(...random.some(job.wording[id]!.strong, random.between(1, 2)))
    else if (luck < proves + hints) points.push(random.pick(job.wording[id]!.partial))
  }
  points.push(...random.some(job.filler, random.between(3, 5)))

  // Jobs run backwards from today with short breaks between them, so the dates always add up.
  const count = random.between(2, 4)
  const mixed = random.some(points, points.length)
  const companies = random.some(COMPANIES, count)
  const stints: Stint[] = []
  let end = NOW - (random.chance(0.7) ? 0 : random.between(1, 8))
  for (let i = 0; i < count; i++) {
    const from = end - random.between(10, 48)
    stints.push({
      title: job.titles[Math.max(0, job.titles.length - 1 - i - (proves < 0.5 ? 1 : 0))]!,
      company: `${companies[i]} ${random.pick(COMPANY_KINDS)}`,
      kind: null,
      from,
      to: end === NOW ? null : end,
      points: mixed.filter((_, at) => at % count === i).map(fill),
    })
    end = from - random.between(0, 4)
  }

  const graduated = Math.floor((end - 6) / 12) * 12 + 5 // the last June before the first job
  const years = Math.max(1, Math.round((NOW - stints.at(-1)!.from) / 12))
  return {
    contact: makeContact(random, index),
    title: stints[0]!.title,
    summary: random.pick([
      `${stints[0]!.title} with ${years} years of experience, mostly in ${random.some(INDUSTRIES, 2).join(' and ')}.`,
      `I have spent ${years} years learning what makes a team dependable, and I like finishing what I start.`,
      `Practical, curious and calm under pressure. ${years} years of work across ${count} companies.`,
      `Looking for a team that values careful work. ${years} years in the field, most recently at ${stints[0]!.company}.`,
    ]),
    skills: random.some(job.skills, random.between(5, 9)),
    stints,
    education: [{ degree: random.pick(DEGREES), school: random.pick(SCHOOLS), from: graduated - 45, to: graduated }],
    hobbies: random.some(HOBBIES, random.between(0, 3)),
    facts: factsIn(stints, job),
  }
}

// What the sentences of a resume prove for each criterion of the job
export function factsIn(stints: Stint[], job: SeedJob): Candidate['facts'] {
  const points = stints.flatMap((stint) => stint.points).map((point) => point.replace(/\d+/g, '#'))
  const has = (sentences: string[]) => sentences.some((sentence) => points.includes(sentence.replace(/(\{.\}|\d)+/g, '#')))
  return Object.fromEntries(
    Object.entries(job.wording).map(([id, { strong, partial }]) => [id, has(strong) ? 'EVIDENCED' : has(partial) ? 'PARTIAL' : 'NOT_FOUND']),
  )
}

// A second full-time job during the newest one, long enough that no handover explains it.
export function addOverlap(random: Random, candidate: Candidate, kind: string | null) {
  const [newest] = candidate.stints as [Stint]
  const from = newest.from + random.between(0, 3)
  const to = Math.min(from + random.between(6, 18), (newest.to ?? NOW) - 1)
  const company = `${random.pick(COMPANIES.filter((name) => !candidate.stints.some((stint) => stint.company.startsWith(name))))} ${random.pick(COMPANY_KINDS)}`
  const points = ['Handled the evening releases', 'Reported to the head of operations']
  candidate.stints.splice(1, 0, { title: newest.title, company, kind, from, to, points })
}
