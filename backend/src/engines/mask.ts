// Hides who the person is before any text leaves the parser: name, contact details, address,
// pronouns and graduation years become tokens such as [NAME]. A token keeps its place on the page.
import { union } from '../../../shared/sanitize.ts'
import type { Line, Person, Word } from '../../../shared/types.ts'
import { sectionsOf, textOf } from './sections.ts'

export type Masked = Pick<Person, 'name' | 'email' | 'phone'> & { lines: Line[]; nameFound: boolean }

const EMAIL = /[\p{L}\d._%+-]+@[\p{L}\d-]+(\.[\p{L}\d-]+)+/gu
const LINK = /(https?:\/\/|www\.)[^\s|,;]+|\b[a-z\d-]+(\.[a-z\d-]+)*\.[a-z]{2,}\/[^\s|,;]*/gi
const PHONE = /(?<![\p{L}\d])(\+|\(|\d)[\d\s().\-–/]{7,}\d(?![\p{L}\d])/gu
const DATES = /\b((0?[1-9]|1[0-2])\s*[./-]\s*)?(19|20)\d\d\b/g
// Not in capitals: "HIS" and "MS" are usually a hospital system and a degree.
const PRONOUN = /\b([Tt]hey\/[Tt]hem(\/[Tt]heirs?)?|[Ss]he|[Hh]ers?|[Hh]erself|[Hh]e|[Hh]im|[Hh]is|[Hh]imself|Mrs?|Ms)\b/g
const YEAR = /\b(19|20)\d\d\b/g
const DEGREE = /\b(bachelor|master|b\.?tech|m\.?tech|b\.?e|b\.?sc|m\.?sc|ba|mba|ph\.?d|diploma|university|college|institute|graduated|class of)\b/i

const STREET_KINDS = 'Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Drive|Dr|Boulevard|Blvd|Way|Court|Close|Square|Nagar|Marg|Colony|Sector'
const STREET = String.raw`\b\d+\p{L}?,?\s+(\p{Lu}[\p{L}'’.-]*\s+){1,4}(${STREET_KINDS}|${STREET_KINDS.toUpperCase()})\b\.?`
const POSTCODE = String.raw`\b([A-Z]{2}\s+\d{5}(-\d{4})?|[1-9]\d{5}|[1-9]\d{2}\s\d{3}|[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\b`
// A street, together with everything up to the postcode when that is on the same line
const ADDRESS = new RegExp(`${STREET}([^|•]{0,60}?${POSTCODE})?`, 'gu')
const POSTCODE_ALONE = new RegExp(POSTCODE, 'g')

export function mask(lines: Line[], knownName: string | null): Masked {
  const text = lines.map(textOf)
  const email = text.join('\n').match(EMAIL)?.[0] ?? null
  const phone = text.flatMap(findPhones)[0]?.[0] ?? null
  const found = findName(lines, email)
  const names = [knownName, found].filter((name) => name !== null)
  const sections = sectionsOf(lines)

  // The ATS name alone is trusted only when the page shows all of it. If "Devendra Patel" applied and
  // the page says "Dev Patel" somewhere we missed, masking "Patel" would still leave "Dev".
  const wordsOnPage = new Set(text.join(' ').split(/\s+/).map(plain))
  const nameFound = found !== null || (knownName?.split(/\s+/).every((part) => plain(part) && wordsOnPage.has(plain(part))) ?? false)

  const masked = lines.map((original, i) => {
    let line = original
    const hide = (token: string, find: Find) => (line = replace(line, token, [...find(textOf(line))]))
    hide('[EMAIL]', (text) => text.matchAll(EMAIL))
    hide('[LINK]', (text) => text.matchAll(LINK))
    for (const name of names) hide('[NAME]', nameFinder(name, email))
    hide('[ADDRESS]', (text) => text.matchAll(ADDRESS))
    hide('[PHONE]', findPhones)
    hide('[PRONOUN]', (text) => text.matchAll(PRONOUN))
    // Work experience is full of six-digit numbers and of years that must stay.
    if (sections[i] !== 'experience') {
      hide('[POSTCODE]', (text) => text.matchAll(POSTCODE_ALONE))
      if (sections[i] === 'education' || DEGREE.test(text[i]!)) hide('[YEAR]', (text) => text.matchAll(YEAR))
    }
    return line
  })
  return { lines: masked, name: knownName ?? found, email, phone, nameFound }
}

type Find = (text: string) => Iterable<RegExpMatchArray>

// Puts one token in place of all the words a match covers. Goes from right to left,
// so the places of the matches still to come don't move.
function replace(line: Line, token: string, matches: RegExpMatchArray[]): Line {
  const words = [...line.words]
  const starts: number[] = [] // where each word begins in the text of the line
  let next = 0
  for (const { text } of words) {
    starts.push(next)
    next += text.length + 1
  }
  for (const { 0: found, index } of matches.reverse()) {
    const end = index! + found.length
    const first = starts.findLastIndex((start) => start <= index!)
    const last = starts.findLastIndex((start) => start < end)
    const before = words[first]!.text.slice(0, index! - starts[first]!)
    const after = words[last]!.text.slice(end - starts[last]!)
    const box = words.slice(first, last + 1).map((word) => word.box).reduce(union)
    words.splice(first, last - first + 1, { text: before + token + after, box })
  }
  return { page: line.page, words }
}

// Nine digits or more, once the dates are taken out: "03/2019 - 04/2022" is not a phone number.
const findPhones = (text: string) =>
  [...text.matchAll(PHONE)].filter(([match]) => {
    const digits = match.replace(DATES, '').replace(/\D/g, '').length
    return digits >= 9 && digits <= 15
  })

// ---- Finding the name ----

const TITLE = /^(resume|résumé|curriculum vitae|cv|bio-?data|profile)\b(\s+of\b)?[\s:–-]*/i
// A surname on this list only means nameFound is false, which is the safe side.
const NOT_A_NAME = /\b(engineer|developer|designer|manager|analyst|administrator|specialist|coordinator|consultant|director|assistant|architect|scientist|intern|lead|senior|junior|officer|student|teacher|nurse|accountant|writer|summary|experience|education|skills|contact|objective|projects?|references|interests|university|college|institute|software|data|product|customer|success|cloud|sales|marketing|full|stack|personal|details)\b/i
// Two to four words, each starting with a capital: "Ana María O'Brien", "DEV PATEL", "J. Berg"
const NAME_SHAPE = /^\p{Lu}[\p{L}'’.-]*(\s\p{Lu}[\p{L}'’.-]*){1,3}$/u

function findName(lines: Line[], email: string | null): string | null {
  // Pieces of page one that share a line and a letter size, largest first. Sorting keeps the page order of equals.
  const pieces: { text: string; height: number; top: number }[] = []
  for (const { page, words } of lines) {
    if (page !== 1) break
    let last: Word | undefined
    for (const word of words) {
      const height = heightOf(word)
      if (last && Math.abs(heightOf(last) - height) < 1) pieces.at(-1)!.text += ` ${word.text}`
      else pieces.push({ text: word.text, height, top: word.box[1] })
      last = word
    }
  }
  // Names set on two lines: "DEV" above "PATEL"
  for (let i = pieces.length - 1; i > 0; i--) {
    const [above, below] = [pieces[i - 1]!, pieces[i]!]
    const stacked = Math.abs(above.height - below.height) < 1 && below.top > above.top && below.top - above.top < above.height * 1.5
    if (stacked && !/\s/.test(above.text.trim()) && !/\s/.test(below.text.trim())) above.text += ` ${below.text}`
  }
  const candidates = pieces
    .filter((piece) => piece.top < 300)
    .sort((a, b) => b.height - a.height)
    .flatMap((piece) => piece.text.replace(TITLE, '').split(/\s+[|–—-]\s+|[,(:•|]/).map((text) => ({ ...piece, text: text.trim() })))
    .filter(({ text }) => NAME_SHAPE.test(text) && !NOT_A_NAME.test(text))
  if (!candidates.length) return null

  // Prefer a name that the email address repeats. Otherwise only the largest text on the page will do:
  // a smaller guess could be a company, and then the real name would go out unmasked.
  const user = plain(email?.split('@')[0] ?? '')
  const inEmail = candidates.find(({ text }) => text.split(' ').map(plain).some((part) => part.length > 2 && user.includes(part)))
  if (inEmail) return inEmail.text
  const largest = Math.max(...pieces.filter((piece) => piece.text.replace(TITLE, '').trim()).map((piece) => piece.height))
  return candidates[0]!.height > largest - 1 ? candidates[0]!.text : null
}

const heightOf = ({ box }: Word) => box[3] - box[1]

// Removes accents and keeps the length, so "José" and "Jose" match and places stay right.
const withoutAccents = (text: string) => text.replace(/\p{L}/gu, (letter) => letter.normalize('NFD')[0]!).replaceAll('’', "'")
const plain = (text: string) => withoutAccents(text).replace(/[^A-Za-z]/g, '').toLowerCase()

// Finds each part of the name as a whole word starting with a capital: "Dev" and "DEV", but not "DevOps" or "dev".
// Also finds user names built from it, such as "devpatel92".
function nameFinder(name: string, email: string | null): Find {
  const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const parts = withoutAccents(name).split(/\s+/).flatMap((part) => [part, ...part.split('-')]).filter((part) => /\p{L}\P{L}*\p{L}/u.test(part))
  if (!parts.length) return () => []
  const [first, last] = [plain(parts[0]!), plain(parts.at(-1)!)]
  const user = email?.split('@')[0] ?? ''
  const userNames = first && last ? [`${first}[._-]?${last}`, `${last}[._-]?${first}`] : [] // empty for a name in another alphabet
  if (parts.some((part) => plain(part) && plain(user).includes(plain(part)))) userNames.push(escape(user))
  const whole = String.raw`(?<![\p{L}\d])(${parts.map(escape).join('|')})(?![\p{L}\d])`
  const joined = String.raw`(?<joined>[^\s|,;]*(${userNames.join('|')})[^\s|,;]*)`
  const pattern = new RegExp(userNames.length ? `${joined}|${whole}` : whole, 'giu')
  return (text) =>
    [...withoutAccents(text).matchAll(pattern)].filter(({ 0: found, groups }) => groups?.joined || found[0] === found[0]!.toUpperCase())
}
