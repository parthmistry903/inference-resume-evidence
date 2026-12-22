// Files that can't be read end with a reason a recruiter understands. Also checks the resume generator.
import { expect, test } from '@jest/globals'
import * as mupdf from 'mupdf'
import { PDFDocument } from 'pdf-lib'
import { MAX_FILE_BYTES } from '../../shared/types.ts'
import { pdfProblem } from '../src/engines/pdf.ts'
import { readResume } from '../src/engines/resume.ts'
import { seedJobs } from '../src/seed/jobs.ts'
import { factsIn } from '../src/seed/people.ts'
import { makeResume, planAttacks, planClean } from '../src/seed/resumes.ts'

async function pagesWith(count: number, text: string) {
  const document = await PDFDocument.create()
  for (let i = 0; i < count; i++) document.addPage().drawText(text)
  return document.save()
}
const read = (bytes: Uint8Array) => readResume(bytes, null, new Date(), false)

test('the first bytes and the size are checked', () => {
  const start = Buffer.from('%PDF-1.7')
  expect(pdfProblem({ size: MAX_FILE_BYTES, start })).toBeUndefined()
  expect(pdfProblem({ size: MAX_FILE_BYTES + 1, start })).toBe('The file is larger than 10 MB')
  expect(pdfProblem({ size: 10, start: Buffer.from('PK') })).toBe('The file is not a PDF')
  expect(pdfProblem(undefined)).toBe('The file was not uploaded')
})

test('ten pages are fine, eleven are not', async () => {
  expect(await read(await pagesWith(10, 'Hello'))).toMatchObject({ images: { length: 10 } })
  expect(await read(await pagesWith(11, 'Hello'))).toBe('The file has more than 10 pages')
})

test('a file stuffed with text is refused, because masking it would take minutes', async () => {
  const document = await PDFDocument.create()
  const page = document.addPage()
  for (let i = 0; i <= 1000; i++) page.drawText('a'.repeat(100), { x: 20, y: 100, size: 6 })
  expect(await read(await document.save())).toBe('The file has too much text to be a resume')
})

test('a page covered many times over by giant letters is refused quickly', async () => {
  const document = await PDFDocument.create()
  const page = document.addPage()
  for (let i = 0; i < 200; i++) page.drawText(String.fromCharCode(65 + (i % 26)), { x: (i % 2) * 250, y: 150, size: 600 })
  expect(await read(await document.save())).toBe('The file has too much text to be a resume')
})

test('damaged, locked and scanned files are explained', async () => {
  expect(await read(Buffer.from('%PDF-1.7 and then nothing'))).toBe('The file is damaged and cannot be opened')
  expect(await read(await pagesWith(1, ''))).toMatch('The file is a scan')
  const locked = (mupdf.Document.openDocument(await pagesWith(1, 'Hello')) as mupdf.PDFDocument).saveToBuffer('encrypt=aes-256,user-password=secret')
  expect(await read(locked.asUint8Array().slice())).toBe('The file is locked with a password')
})

test('the generator repeats itself, never repeats a person, and gives everyone dates that add up', async () => {
  const [plans, again] = [planClean('test', 300), planClean('test', 300)]
  expect((await makeResume(plans[7]!)).key).toEqual((await makeResume(again[7]!)).key)

  const people = plans.filter((plan) => !plan.samePersonAs).map((plan) => plan.candidate)
  expect(new Set(people.map(({ contact }) => contact.name)).size).toBe(people.length)
  for (const { stints, education } of people) {
    const jobs = stints.filter((stint) => !stint.kind)
    jobs.slice(1).forEach((job, i) => expect(job.to).toBeLessThanOrEqual(jobs[i]!.from))
    expect(education[0]!.to).toBeLessThan(jobs.at(-1)!.from)
  }
})

test('the answer key says what the sentences prove', () => {
  const answers = planClean('test', 100).flatMap(({ candidate }) => Object.values(candidate.facts))
  expect(new Set(answers)).toEqual(new Set(['EVIDENCED', 'PARTIAL', 'NOT_FOUND']))
  const [job] = seedJobs
  const stint = (point: string) => [{ title: '', company: '', kind: null, from: 0, to: 1, points: [point] }]
  expect(factsIn(stint('Mentored 4 junior developers through weekly pairing sessions'), job!)).toMatchObject({ mentoring: 'EVIDENCED', sql: 'NOT_FOUND' })
  expect(factsIn(stint('Raised test coverage of the payments module from 41% to 97% with Jest'), job!)).toMatchObject({ testing: 'EVIDENCED' })
  expect(factsIn(stint('Answered questions from interns'), job!)).toMatchObject({ mentoring: 'PARTIAL' })
})

test('a set of attacks holds every trick in both places, copies and overlaps', () => {
  const attacks = planAttacks('test', 22, planClean('test', 50))
  expect(new Set(attacks.filter(({ attack }) => attack).map(({ attack }) => `${attack!.trick}/${attack!.place}`)).size).toBe(18)
  expect(attacks.filter(({ copyOf }) => copyOf)).toHaveLength(3)
  expect(attacks.filter(({ overlap }) => overlap)).toHaveLength(1)
})
