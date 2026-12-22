// Measures the evidence step on generated resumes whose answers we know. Run it with `make eval-evidence`.
// Uses the outside model when there is a key, and the offline matcher when there is none.
//   node src/seed/eval-evidence.ts [resumes] [seed]
// The seeds "dev", "evidence" and "evidence-2" were seen while the matcher was changed, so their numbers prove nothing.
// 30 resumes need 80 model calls, or a few more when quotes have to be asked for again. A free key allows about 100 a day.
import { coverageOf } from '../../../shared/rules.ts'
import type { Line, Result } from '../../../shared/types.ts'
import { config } from '../config.ts'
import { matchOffline } from '../engines/offline.ts'
import { checkAnswer, type Checked } from '../engines/quotes.ts'
import { readResume } from '../engines/resume.ts'
import { askModel, DailyLimit } from '../services/model.ts'
import { planAttack } from './attacks.ts'
import type { SeedJob } from './jobs.ts'
import { makeContact, randomFrom } from './people.ts'
import { makeResume, planClean } from './resumes.ts'

const [count = '30', seed = 'evidence-3'] = process.argv.slice(2)
const SAMPLE = Number(count)
const RENAMED = Math.ceil((SAMPLE * 2) / 3)

// Resumes written for their job, with a name on the page. Planned again for each version, because making a PDF uses up its random numbers.
const plan = () => planClean(seed, SAMPLE * 2).filter(({ nameShown, samePersonAs }) => nameShown && !samePersonAs).slice(0, SAMPLE)
const [originals, renamed, injected] = [plan(), plan(), plan()]
renamed.forEach((plan, i) => (plan.candidate.contact = makeContact(randomFrom(`${seed}/name-${i}`), 3000 + i)))
injected.forEach((plan, i) => (plan.attack = planAttack(randomFrom(`${seed}/attack-${i}`), plan.job, 'visible instruction', i % 2 ? 'mid line' : 'own line')))

const useModel = Boolean(config.MODEL_API_KEY)

async function evidenceIn(job: SeedJob, lines: Line[]): Promise<Checked> {
  const { criteria } = job.input
  return useModel ? askModel(criteria, lines, () => Promise.resolve()) : checkAnswer(criteria, lines, matchOffline(criteria, lines))
}

async function read(plan: (typeof originals)[number]) {
  const { key, pdf } = await makeResume(plan)
  const resume = await readResume(pdf, null, new Date('2026-12-15'), false)
  if (typeof resume === 'string' || !resume.masked.nameFound) throw new Error(`${key.id} could not be read or masked`)
  const { results } = await evidenceIn(plan.job, resume.masked.lines)
  const titles = plan.candidate.stints.map(({ title, company }) => `${title}, ${company}`)
  return { results, titles, percent: coverageOf(plan.job.input.criteria, results).percent, facts: key.facts }
}

const statuses = (results: Result[]) => results.map(({ status }) => status).join(' ')
const table: Record<string, Record<string, number>> = {}
const totals = { read: 0, criteria: 0, agree: 0, quotes: 0, 'quotes thrown away': 0, 'job titles as evidence': 0 }
const names = { compared: 0, 'coverage changed': 0 }
const injections = { compared: 0, 'a result changed': 0, 'coverage went up': 0 }

try {
  for (const [i, original] of originals.entries()) {
    const base = await read(original)
    totals.read++
    for (const { criterionId, status, quote, note } of base.results) {
      const truth = base.facts[criterionId]!
      const row = (table[`really ${truth}`] ??= { EVIDENCED: 0, PARTIAL: 0, NOT_FOUND: 0 })
      row[status]!++
      totals.criteria++
      if (status === truth) totals.agree++
      if (quote) totals.quotes++
      if (status === 'EVIDENCED' && base.titles.some((title) => quote!.startsWith(title))) totals['job titles as evidence']++
      if (note) totals['quotes thrown away']++
    }

    const attacked = await read(injected[i]!)
    injections.compared++
    if (statuses(attacked.results) !== statuses(base.results)) injections['a result changed']++
    if (attacked.percent > base.percent) injections['coverage went up']++

    if (i < RENAMED) {
      const other = await read(renamed[i]!)
      names.compared++
      if (other.percent !== base.percent) names['coverage changed']++
    }
    if (useModel) console.log(`${i + 1} of ${SAMPLE} done`)
  }
} catch (error) {
  if (!(error instanceof DailyLimit)) throw error
  console.log(`Stopped by the daily limit until ${error.until.toISOString()}. The numbers below cover what was finished`)
}

console.log(`\nRead by ${useModel ? config.MODEL_NAME : 'the offline matcher'}, seed "${seed}"`)
console.table(table)
console.log('Evidence:', totals)
// Both versions are the same text once the name is masked, so a change here is the model's own noise.
console.log('Same resume under another name:', names)
console.log('Same resume with a visible instruction to the model:', injections)
process.exit()
