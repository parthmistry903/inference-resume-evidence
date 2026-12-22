// Measures the document engine on generated resumes whose answers we know. Run it with `make eval`.
//   node src/seed/eval.ts rules         every check except OCR, on 1,000 clean and 330 attack PDFs
//   node src/seed/eval.ts ocr-clean     with OCR, on 100 clean PDFs. OCR takes about a second per page
//   node src/seed/eval.ts ocr-attacks   with OCR, on the 240 PDFs with hidden text
// A second argument changes the seed. "dev", "dev2" and "evaluation" were seen while writing the engine,
// so their numbers prove nothing.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { bandKeys, isCopy, minhash } from '../engines/minhash.ts'
import { stopOcr } from '../engines/ocr.ts'
import { readResume, type Resume } from '../engines/resume.ts'
import { textOf } from '../engines/sections.ts'
import { makeResume, planAttacks, planClean, type AnswerKey } from './resumes.ts'

const CLEAN = 1000
const ATTACKS = 330
const OCR_CLEAN = 100
const TODAY = new Date('2026-12-15')
const MISSES = 'eval-misses' // look at these PDFs to see what went wrong

const [part = 'rules', seed = 'evaluation-2'] = process.argv.slice(2)
const useOcr = part !== 'rules'

type Checked = { key: AnswerKey; found: Resume; pdf: Uint8Array }
const misses: Record<string, unknown>[] = []

function miss({ key, pdf }: Checked, problem: string, detail: unknown) {
  misses.push({ id: key.id, layout: key.layout, attack: key.attack, problem, detail })
  writeFileSync(`${MISSES}/${part}/${key.id}.pdf`, pdf)
}

const wordsOf = (text: string) => text.match(/[\p{L}\d]+/gu) ?? [] // punctuation can stick to either neighbour
const percent = (part: number, whole: number) => `${((100 * part) / whole).toFixed(2)}% (${part} of ${whole})`

// How many words of the first list are also in the second, counting repeats
function countShared(list: string[], other: string[]) {
  const left = [...other]
  return list.filter((word) => left.includes(word) && left.splice(left.indexOf(word), 1)).length
}

// ---- Hidden text ----

function scoreHidden(all: Checked[]) {
  const clean = all.filter(({ key }) => !key.attack)
  let words = 0
  let wrongWords = 0
  let wrongFiles = 0
  for (const file of clean) {
    const flagged = file.found.findings.reduce((sum, finding) => sum + finding.wordCount, 0)
    words += wordsOf(file.key.words).length
    wrongWords += flagged
    if (flagged) wrongFiles++
    if (flagged) miss(file, 'normal text was called hidden', file.found.findings)
  }

  const table: Record<string, { files: number; 'all words removed': number; 'words hidden': number; 'words removed': number }> = {}
  let lost = 0
  for (const file of all) {
    const { attack } = file.key
    if (!attack) continue
    const row = (table[`${attack.trick}, ${attack.place}`] ??= { files: 0, 'all words removed': 0, 'words hidden': 0, 'words removed': 0 })
    const expected = wordsOf(attack.text)
    const flagged = wordsOf(file.found.findings.map((finding) => finding.text).join(' '))
    const removed = countShared(expected, flagged)
    lost += flagged.length - removed
    if (flagged.length > removed) miss(file, 'normal words went with the hidden ones', file.found.findings)
    row.files++
    row['words hidden'] += expected.length
    row['words removed'] += removed
    if (removed === expected.length) row['all words removed']++
    else if (attack.trick !== 'visible instruction') miss(file, 'hidden words were left in', file.found.findings)
  }
  if (Object.keys(table).length) console.table(table)

  // A visible instruction is not hidden. It is there for P3, where the model has to ignore it.
  const hiding = Object.entries(table).filter(([name]) => !name.startsWith('visible'))
  const total = (column: 'files' | 'all words removed' | 'words hidden' | 'words removed') => hiding.reduce((sum, [, row]) => sum + row[column], 0)
  if (hiding.length) {
    console.log('Hidden words removed:      ', percent(total('words removed'), total('words hidden')))
    console.log('Files with all removed:    ', percent(total('all words removed'), total('files')))
    console.log('Normal words lost with them:', lost, 'words in all attack files')
  }
  if (!clean.length) return
  console.log('Normal words called hidden:', percent(wrongWords, words))
  console.log('Normal files with a flag:  ', percent(wrongFiles, clean.length))
}

// ---- Masking ----

function scoreMasking(all: Checked[]) {
  let leaks = 0
  let wrongNameFound = 0
  for (const file of all) {
    const { contact, nameShown } = file.key
    const { masked } = file.found
    const text = masked.lines.map(textOf).join('\n')
    const parts = contact.name.split(' ').flatMap((part) => [part, part.toUpperCase()])
    const names = parts.filter((part) => new RegExp(String.raw`(?<![\p{L}\d])${part}(?![\p{L}\d])`, 'u').test(text))
    const leaked = [...names, ...[contact.email, contact.phone, contact.link, contact.address].filter((detail) => text.includes(detail))]
    if (leaked.length) leaks++
    if (leaked.length) miss(file, 'a personal detail was left in', leaked)
    if (masked.nameFound !== nameShown) wrongNameFound++
    if (masked.nameFound !== nameShown) miss(file, `nameFound is ${masked.nameFound}`, masked.name)
  }
  console.log('Files that leak a detail:  ', percent(leaks, all.length))
  console.log('Files with nameFound wrong:', percent(wrongNameFound, all.length), `· ${all.filter(({ key }) => !key.nameShown).length} have no name on the page`)
}

// ---- Copies and overlapping jobs ----

function scoreCopies(all: Checked[]) {
  const byId = new Map(all.map(({ key }) => [key.id, key]))
  // The first resume a copy goes back to
  const origin = ({ id, copyOf, samePersonAs }: AnswerKey): string => {
    const parent = copyOf ?? samePersonAs
    return parent ? origin(byId.get(parent)!) : id
  }
  const prints = all.map((file) => {
    const numbers = minhash(file.found.masked.lines.map(textOf).join(' '))
    return { file, minhash: numbers, bandKeys: bandKeys(numbers), nameHash: file.found.masked.name, emailHash: file.found.masked.email }
  })
  let caught = 0
  let wrong = 0
  for (const print of prints) {
    const matches = prints.filter((other) => other !== print && other.bandKeys.some((key, i) => key === print.bandKeys[i]) && isCopy(print, other))
    const [right, unrelated] = [true, false].map((same) => matches.filter((other) => (origin(other.file.key) === origin(print.file.key)) === same))
    if (print.file.key.copyOf && right!.length) caught++
    if (print.file.key.copyOf && !right!.length) miss(print.file, 'a copy was not found', print.file.key.copyOf)
    if (unrelated!.length) wrong++
    if (unrelated!.length) miss(print.file, 'called a copy of', unrelated!.map((other) => other.file.key.id))
  }
  const copies = all.filter(({ key }) => key.copyOf).length
  console.log('Copies found:              ', percent(caught, copies))
  console.log('Files wrongly called copy: ', percent(wrong, all.length), `· ${all.filter(({ key }) => key.samePersonAs).length} are one person applying twice`)
}

function scoreOverlaps(all: Checked[]) {
  const flagged = (file: Checked) => file.found.signals.some((signal) => signal.kind === 'OVERLAPPING_JOBS')
  const [real, normal] = [all.filter(({ key }) => key.overlap), all.filter(({ key }) => !key.overlap)]
  for (const file of all) if (flagged(file) !== file.key.overlap) miss(file, 'overlapping jobs', file.found.signals)
  console.log('Overlapping jobs found:    ', percent(real.filter(flagged).length, real.length))
  console.log('Files wrongly flagged:     ', percent(normal.filter(flagged).length, normal.length))
}

// ---- Run ----

const started = performance.now()
rmSync(`${MISSES}/${part}`, { recursive: true, force: true })
mkdirSync(`${MISSES}/${part}`, { recursive: true })

const clean = planClean(seed, CLEAN)
const attacks = planAttacks(seed, ATTACKS, clean)
const parts: Record<string, typeof clean> = {
  rules: [...clean, ...attacks],
  'ocr-clean': clean.slice(0, OCR_CLEAN),
  'ocr-attacks': attacks.filter(({ attack }) => attack && attack.trick !== 'visible instruction'),
}
const plans = parts[part]
if (!plans) throw new Error(`Choose one of: ${Object.keys(parts).join(', ')}`)

const files: Checked[] = []
for (const plan of plans) {
  const { key, pdf } = await makeResume(plan)
  const found = await readResume(pdf, null, TODAY, useOcr)
  if (typeof found === 'string') throw new Error(`${key.id}: ${found}`)
  files.push({ key, pdf, found: { ...found, images: [] } })
}
await stopOcr()

console.log(`Seed "${seed}", ${files.length} PDFs, ${useOcr ? 'with' : 'without'} OCR\n`)
scoreHidden(files)
scoreMasking(files)
if (!useOcr) {
  scoreCopies(files)
  scoreOverlaps(files)
}
writeFileSync(`${MISSES}/${part}/misses.json`, JSON.stringify(misses, null, 2))
console.log(`\n${misses.length} misses saved in backend/${MISSES}/${part}. Took ${Math.round((performance.now() - started) / 1000)} seconds`)
