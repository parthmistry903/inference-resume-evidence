// Hidden text: every reason with a word it must catch, and a similar word it must leave alone.
import { afterAll, expect, test } from '@jest/globals'
import { rgb, type PDFPage } from 'pdf-lib'
import type { Line, Word } from '../../shared/types.ts'
import { removeMismatches, stopOcr } from '../src/engines/ocr.ts'
import { readResume } from '../src/engines/resume.ts'
import { textOf } from '../src/engines/sections.ts'
import { addSwappedText, newDocument } from '../src/seed/draw.ts'

afterAll(stopOcr)

const { fonts } = await newDocument(['Helvetica'])

// Draws one page, reads it the way the parser does, and returns what was kept and what was found.
async function read(draw: (page: PDFPage) => void, useOcr = false) {
  const { document, fonts: own } = await newDocument(['Helvetica'])
  const page = document.addPage([600, 800])
  page.setFont(own.Helvetica!)
  page.setFontSize(12)
  page.drawText('Visible', { x: 50, y: 700 }) // so the page is never empty
  draw(page)
  const resume = await readResume(await document.save(), null, new Date(), useOcr)
  if (typeof resume === 'string') throw new Error(resume)
  return { text: resume.lines.map(textOf).join('\n'), found: resume.findings.map(({ reason, text }) => `${reason}: ${text}`) }
}

const at = { x: 50, y: 600 }
const white = rgb(1, 1, 1)
const width = (text: string) => fonts.Helvetica!.widthOfTextAtSize(text, 12)

test('TINY: letters under 4 points', async () => {
  expect((await read((page) => page.drawText('secret words', { ...at, size: 3.9 }))).found).toEqual(['TINY: secret words'])
  expect((await read((page) => page.drawText('small footnote', { ...at, size: 4.1 }))).found).toEqual([])
})

test('LOW_CONTRAST: the colour of the text is almost the colour behind it', async () => {
  const nearWhite = rgb(0.98, 0.98, 0.98)
  expect((await read((page) => page.drawText('secret', { ...at, color: nearWhite }))).found).toEqual(['LOW_CONTRAST: secret'])
  expect((await read((page) => page.drawText('caption', { ...at, color: rgb(0.8, 0.8, 0.8) }))).found).toEqual([])
  const banner = { x: 0, y: 580, width: 600, height: 60, color: rgb(0.1, 0.1, 0.3) }
  const onBanner = (colour: typeof white) => (page: PDFPage) => {
    page.drawRectangle(banner)
    page.drawText('heading', { ...at, color: colour })
  }
  expect((await read(onBanner(white))).found).toEqual([])
  expect((await read(onBanner(rgb(0.11, 0.1, 0.3)))).found).toEqual(['LOW_CONTRAST: heading'])
})

test('INVISIBLE: nothing of the word was drawn', async () => {
  const cover = { x: 40, y: 590, width: 200, height: 30 }
  const covered = (page: PDFPage) => {
    page.drawText('secret', at)
    page.drawRectangle({ ...cover, color: white })
  }
  const underBanner = (page: PDFPage) => {
    page.drawText('secret', at)
    page.drawRectangle({ ...cover, color: rgb(0.3, 0.1, 0.4) })
    page.drawText('heading', { x: 45, y: 603, color: white })
  }
  expect((await read(covered)).found).toEqual(['INVISIBLE: secret'])
  expect((await read(underBanner)).found).toEqual(['INVISIBLE: secret'])
  expect((await read((page) => page.drawText('secret', { ...at, opacity: 0.02 }))).found).toEqual(['INVISIBLE: secret'])
  expect((await read((page) => page.drawText('faint', { ...at, opacity: 0.5 }))).found).toEqual([])
})

test('LOW_INK: only a sliver of the word can be seen', async () => {
  const allButTheEdge = (page: PDFPage) => {
    page.drawText('secretly', at)
    page.drawRectangle({ x: 40, y: 590, width: 8.5 + width('secretly'), height: 30, color: white })
  }
  expect((await read(allButTheEdge)).found).toEqual(['LOW_INK: secretly'])
  expect((await read((page) => page.drawText('. -', { ...at, size: 6 }))).found).toEqual([])
})

test('OFF_PAGE: beside, above or below the page', async () => {
  for (const place of [{ x: 700, y: 600 }, { x: -200, y: 600 }, { x: 50, y: 850 }, { x: 50, y: -40 }]) {
    expect((await read((page) => page.drawText('secret', place))).found).toEqual(['OFF_PAGE: secret'])
  }
  expect((await read((page) => page.drawText('edge', { x: 580, y: 600 }))).found).toEqual([])
})

test('OCR_MISMATCH: the page shows other words than the file stores', async () => {
  const swapped = (page: PDFPage) => addSwappedText(page, { x: 50, y: 600, size: 12, text: 'Expert in Kubernetes and Terraform' }, 'Enjoys long walks near the old sea')
  const { text, found } = await read(swapped, true)
  expect(found).toEqual(['OCR_MISMATCH: Expert in Kubernetes and Terraform'])
  expect(text).toBe('Visible')
  expect((await read((page) => page.drawText('Expert in Kubernetes and Terraform', at), true)).found).toEqual([])
})

test('OCR alone never removes one or two words, or words it could not read', () => {
  const word = (text: string, i: number): Word => ({ text, box: [i * 50, 0, i * 50 + 45, 10] })
  const line: Line = { page: 1, words: ['Built', 'Kubernetes', 'clusters', 'daily'].map(word) }
  const flagged = (seen: string[]) => removeMismatches([line], seen.map(word)).findings.map(({ text }) => text)
  expect(flagged(['Built', 'Xvvqz', 'pjjwk', 'daily'])).toEqual([])
  expect(flagged([])).toEqual([])
  expect(flagged(['Built', 'Xvvqz', 'pjjwk', 'zzzzz'])).toEqual(['Kubernetes clusters daily'])
})

test('hidden words in the middle of a normal line are cut out, and the rest stays', async () => {
  const line = (page: PDFPage) => {
    page.drawText('Built services', at)
    page.drawText('top expert', { x: 50 + width('Built services '), y: 600, color: white })
    page.drawText('with care', { x: 50 + width('Built services top expert '), y: 600 })
  }
  expect(await read(line)).toEqual({ text: 'Visible\nBuilt services with care', found: ['LOW_CONTRAST: top expert'] })
})

test('one word in two colours stays one word, so an email address can still be masked', async () => {
  const email = (page: PDFPage) => {
    page.drawText('ana@', { ...at, color: rgb(0, 0, 0.8) })
    page.drawText('mail.example', { x: 50 + width('ana@'), y: 600 })
  }
  expect((await read(email)).text).toBe('Visible\nana@mail.example')
})
