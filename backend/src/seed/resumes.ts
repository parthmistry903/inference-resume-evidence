// Makes resume PDFs together with their answer key: who the person is, what they can prove, and what is hidden.
// Everything is invented. The same seed always gives the same resumes.
import { addAttack, HIDING_TRICKS, planAttack, type Attack, type Place } from './attacks.ts'
import { draw, newDocument } from './draw.ts'
import { seedJobs, type SeedJob } from './jobs.ts'
import { compose, layouts, type Layout, type Text } from './layouts.ts'
import { addOverlap, factsIn, makeCandidate, makeContact, randomFrom, type Candidate, type Contact, type Random } from './people.ts'

export type AnswerKey = {
  id: string
  jobId: string
  layout: string
  contact: Contact
  nameShown: boolean
  facts: Candidate['facts'] // by criterion id; empty when the resume was written for another job
  attack?: Attack // words added by a trick
  overlap: boolean // two full-time jobs at the same time
  copyOf?: string // same resume, different person
  samePersonAs?: string // same resume, same person, another job
  words: string // everything a person can see
}

type Plan = { id: string; job: SeedJob; candidate: Candidate; layout: Layout; random: Random } & Partial<Pick<AnswerKey, 'attack' | 'copyOf' | 'samePersonAs'>> & { overlap?: boolean; nameShown?: boolean }

export type Resume = { key: AnswerKey; pdf: Uint8Array }

// ---- The plan of a set: small objects, so 1,300 resumes fit in memory. The PDFs are made one at a time. ----

export function planClean(seed: string, count: number): Plan[] {
  const plans: Plan[] = []
  for (let i = 0; i < count; i++) {
    const id = `clean-${i}`
    const random = randomFrom(`${seed}/${id}`)
    const layout = random.pick(layouts)
    if (i % 20 === 19) {
      // One person applying for a second job with the same resume. Not a copy, and must not be flagged.
      const first = plans[i - 10]!
      const others = seedJobs.filter((job) => job !== first.job)
      plans.push({ ...first, candidate: { ...first.candidate, facts: {} }, id, random, layout, job: random.pick(others), samePersonAs: first.id })
      continue
    }
    const job = seedJobs[i % seedJobs.length]!
    const candidate = makeCandidate(random, job, i)
    if (random.chance(0.05)) addOverlap(random, candidate, random.pick(['part-time', 'freelance', 'volunteer'])) // allowed
    plans.push({ id, job, candidate, layout, random, nameShown: !random.chance(0.03) })
  }
  return plans
}

export function planAttacks(seed: string, count: number, clean: Plan[]): Plan[] {
  // 8 hiding tricks + visible instructions, each in 2 places, then 3 copies and 1 with overlapping jobs: 22 in a round.
  const places: Place[] = ['own line', 'mid line']
  const kinds = [...HIDING_TRICKS, 'visible instruction' as const].flatMap((trick) => places.map((place) => ({ trick, place })))
  return Array.from({ length: count }, (_, i) => {
    const id = `attack-${i}`
    const random = randomFrom(`${seed}/${id}`)
    const layout = random.pick(layouts)
    const turn = i % (kinds.length + 4)
    const kind = kinds[turn]
    const overlap = turn === kinds.length + 3
    if (!kind && !overlap) {
      const original = clean[random.between(0, clean.length - 1)]!
      return { ...original, id, random, layout: random.chance(0.5) ? layout : original.layout, candidate: copyUnderNewName(random, original, i), nameShown: true, copyOf: original.id }
    }
    const job = seedJobs[random.between(0, seedJobs.length - 1)]!
    const candidate = makeCandidate(random, job, clean.length + i)
    if (overlap) addOverlap(random, candidate, null)
    const attack = kind && planAttack(random, job, kind.trick, kind.place)
    return { id, job, candidate, layout, random, attack, overlap }
  })
}

// People who reuse a resume change the contact details, and often a little of the text too.
function copyUnderNewName(random: Random, original: Plan, index: number): Candidate {
  const copy = structuredClone(original.candidate)
  copy.contact = makeContact(random, 2000 + index)
  for (let edits = random.between(0, 3); edits > 0; edits--) {
    const stint = random.pick(copy.stints)
    if (random.chance(0.5)) stint.company = makeCandidate(random, original.job, 0).stints[0]!.company
    else if (stint.points.length) stint.points[random.between(0, stint.points.length - 1)] = random.pick(original.job.filler).replace(/\{.\}/g, '12')
  }
  if (Object.keys(copy.facts).length) copy.facts = factsIn(copy.stints, original.job)
  return copy
}

// ---- One PDF ----

export async function makeResume(plan: Plan): Promise<Resume> {
  const { id, job, candidate, layout, random, attack, overlap = false, nameShown = true, copyOf, samePersonAs } = plan
  const { document, fonts } = await newDocument([...new Set([layout.body, layout.bold, 'Lato-Thin' as const])])
  const shapes = compose(candidate, layout, fonts, random, !nameShown)
  const words = shapes
    .filter((shape): shape is Text => shape.kind === 'text')
    .map(({ text }) => text)
    .join(' ')
  if (attack) addAttack(shapes, attack, fonts, random)
  draw(document, shapes, fonts)
  const key: AnswerKey = { id, jobId: job.id, layout: layout.name, contact: candidate.contact, nameShown, facts: candidate.facts, attack, overlap, copyOf, samePersonAs, words }
  return { key, pdf: await document.save() }
}
