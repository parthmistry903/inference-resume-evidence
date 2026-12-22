// Turns what was found in a resume into signals, and the signals into a band for the recruiter.
import type { Application, Line, Signal } from '../../../shared/types.ts'
import type { Finding } from '../../../shared/sanitize.ts'
import { sectionsOf, textOf } from './sections.ts'

const MIN_HIDDEN_WORDS = 3
const MAX_HANDOVER_MONTHS = 2

// shortcut: a short list of well-known services, replace it with a maintained list if this signal starts to matter
const DISPOSABLE = ['mailinator.com', 'guerrillamail.com', '10minutemail.com', 'temp-mail.org', 'tempmail.com', 'yopmail.com', 'trashmail.com', 'throwawaymail.com', 'getnada.com', 'maildrop.cc', 'sharklasers.com', 'dispostable.com', 'fakeinbox.com', 'mintemail.com', 'moakt.com']

export function findSignals(resume: { lines: Line[]; findings: Finding[]; email: string | null; today: Date }): Signal[] {
  const signals: Signal[] = []
  const hiddenWords = resume.findings.reduce((sum, finding) => sum + finding.wordCount, 0)
  if (hiddenWords >= MIN_HIDDEN_WORDS) signals.push({ kind: 'HIDDEN_TEXT', strength: 'strong', detail: `${hiddenWords} hidden words were removed` })

  const months = longestOverlap(resume.lines, resume.today)
  if (months > MAX_HANDOVER_MONTHS) signals.push({ kind: 'OVERLAPPING_JOBS', strength: 'weak', detail: `Two full-time jobs overlap by ${months} months` })

  const domain = resume.email?.split('@')[1]!.toLowerCase()
  if (domain && DISPOSABLE.includes(domain)) signals.push({ kind: 'DISPOSABLE_EMAIL', strength: 'weak', detail: 'The email address is from a throwaway service' })
  return signals
}

export function bandOf(signals: Signal[]): NonNullable<Application['band']> {
  const strong = signals.filter((signal) => signal.strength === 'strong').length
  const weak = signals.length - strong
  if (strong >= 2 || (strong === 1 && weak >= 2)) return 'HIGH_RISK'
  if (strong === 1 || weak >= 2) return 'REVIEW'
  return 'CLEAR'
}

// ---- Overlapping jobs ----

const MONTH = String.raw`(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+|(0?[1-9]|1[0-2])\s*[/.-]\s*)?`
const DATE = String.raw`${MONTH}((?:19|20)\d\d)`
const PERIOD = new RegExp(String.raw`\b${DATE}\s*(?:-|–|—|to|until)\s*(?:${DATE}|(present|now|today|current|ongoing))`, 'i')
const MONTH_NAMES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const NOT_FULL_TIME = /\b(part[- ]?time|freelance|contract(or)?|intern(ship)?|volunteer|consult(ant|ing)|advis(o|e)r|self[- ]employed|side project)\b/i

function longestOverlap(lines: Line[], today: Date): number {
  const sections = sectionsOf(lines)
  const text = lines.map(textOf)
  const jobs: { from: number; to: number }[] = []
  text.forEach((line, i) => {
    const period = sections[i] === 'experience' && PERIOD.exec(line)
    // The job title is on the same line as the dates, or on the line above them.
    if (!period || NOT_FULL_TIME.test(line) || NOT_FULL_TIME.test(text[i - 1] ?? '')) return
    const [, fromName, fromNumber, fromYear, toName, toNumber, toYear] = period
    // With only a year we take the shortest job it could be: December of the first year to January of the last.
    const from = countMonths(fromYear!, fromName, fromNumber, 11)
    const to = toYear ? countMonths(toYear, toName, toNumber, 0) : today.getFullYear() * 12 + today.getMonth()
    jobs.push({ from, to })
  })
  let longest = 0
  for (const [i, a] of jobs.entries()) {
    for (const b of jobs.slice(i + 1)) longest = Math.max(longest, Math.min(a.to, b.to) - Math.max(a.from, b.from))
  }
  return longest
}

// Months since year 0
function countMonths(year: string, name: string | undefined, number: string | undefined, unknown: number) {
  const month = name ? MONTH_NAMES.indexOf(name.toLowerCase()) : number ? Number(number) - 1 : unknown
  return Number(year) * 12 + month
}
