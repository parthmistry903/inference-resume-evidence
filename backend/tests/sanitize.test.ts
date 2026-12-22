// Hidden text: every reason with a word it must catch, and a similar word it must leave alone.
import { afterAll, expect, test } from '@jest/globals'
import { clip, endPath, popGraphicsState, pushGraphicsState, rectangle, rgb, setTextRenderingMode, TextRenderingMode, type PDFPage } from 'pdf-lib'
import * as mupdf from 'mupdf'
import type { Line, Word } from '../../shared/types.ts'
import { removeMismatches, stopOcr } from '../src/engines/ocr.ts'
import { readResume } from '../src/engines/resume.ts'
import { textOf } from '../src/engines/sections.ts'
import { addSwappedText, newDocument } from '../src/seed/draw.ts'

afterAll(stopOcr)

const { fonts } = await newDocument(['Helvetica'])

// Draws one page, reads it the way the parser does, and returns what was kept and what was found.
async function read(draw: (page: PDFPage) => void | Promise<void>, useOcr = false) {
  const { document, fonts: own } = await newDocument(['Helvetica'])
  const page = document.addPage([600, 800])
  page.setFont(own.Helvetica!)
  page.setFontSize(12)
  page.drawText('Visible', { x: 50, y: 700 }) // so the page is never empty
  await draw(page)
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

const normal = 'Mentored two junior engineers and ran weekly planning'

test.each(['golang', 'kubernetes golang', 'kubernetes golang terraform helm'])('OVERPRINTED: "%s" is covered, and normal text is printed over it', async (secret) => {
  const overprinted = (page: PDFPage) => {
    page.drawText(secret, at)
    page.drawRectangle({ x: 48, y: 595, width: 300, height: 16, color: white })
    page.drawText(normal, at)
  }
  expect(await read(overprinted)).toEqual({ text: `Visible\n${normal}`, found: [`OVERPRINTED: ${secret}`] })
})

test('OVERPRINTED: the honest text stays when the hidden words are drawn last', async () => {
  const drawnLast: Record<string, (page: PDFPage) => void> = {
    'see-through': (page) => page.drawText('kubernetes golang', { ...at, opacity: 0.02 }),
    'invisible mode': (page) => {
      page.pushOperators(pushGraphicsState(), setTextRenderingMode(TextRenderingMode.Invisible))
      page.drawText('kubernetes golang', at)
      page.pushOperators(popGraphicsState())
    },
    'cut away by a clip path': (page) => {
      page.pushOperators(pushGraphicsState(), rectangle(0, 0, 5, 5), clip(), endPath())
      page.drawText('kubernetes golang', at)
      page.pushOperators(popGraphicsState())
    },
  }
  for (const [name, hide] of Object.entries(drawnLast)) {
    const result = await read((page) => {
      page.drawText(normal, at)
      hide(page)
    })
    expect({ name, ...result }).toEqual({ name, text: `Visible\n${normal}`, found: ['OVERPRINTED: kubernetes golang'] })
  }
})

test('OVERPRINTED: a hidden word that sticks out from under the visible text', async () => {
  const overprinted = (page: PDFPage) => {
    page.drawText('kubernetes', at)
    page.drawRectangle({ x: 48, y: 595, width: 300, height: 16, color: white })
    page.drawText('I am', at) // ends before the middle of the hidden word
  }
  expect((await read(overprinted)).found).toEqual(['OVERPRINTED: kubernetes'])
})

test('normal ways to print text close together or twice are left alone', async () => {
  const pages: Record<string, (page: PDFPage) => void> = {
    'fake bold': (page) => [0, 0.4].forEach((shift) => page.drawText('Senior Engineer', { x: 50 + shift, y: 600 })),
    'tight lines': (page) => [0, 9, 18].forEach((down) => page.drawText('Typography gjpqy ÀÉÎÕÜ', { x: 50, y: 600 - down })),
    underline: (page) => {
      page.drawText('Typography', at)
      page.drawLine({ start: { x: 50, y: 598 }, end: { x: 112, y: 598 } })
    },
    'two colours in one word': (page) => {
      page.drawText('Dev', { ...at, color: rgb(0.8, 0, 0) })
      page.drawText('Ops', { x: 50 + width('Dev'), y: 600 })
    },
    'outlined letters': (page) => {
      page.pushOperators(pushGraphicsState(), setTextRenderingMode(TextRenderingMode.Outline))
      page.drawText('Portfolio', { ...at, size: 30 })
      page.pushOperators(popGraphicsState())
    },
    'pale and small': (page) => page.drawText('last updated in May', { ...at, size: 6, color: rgb(0.88, 0.88, 0.88) }),
  }
  for (const [name, draw] of Object.entries(pages)) expect({ name, found: (await read(draw)).found }).toEqual({ name, found: [] })
})

test('a scan with an invisible text layer keeps its text, although the letters are not the ones on the picture', async () => {
  // The picture shows Times. The layer that makes it searchable is Helvetica, a little out of place.
  const { document, fonts: own } = await newDocument(['Times-Roman'])
  document.addPage([600, 800]).drawText('Certificate of good work', { x: 50, y: 600, size: 14, font: own['Times-Roman'] })
  const picture = mupdf.Document.openDocument(await document.save()).loadPage(0).toPixmap(mupdf.Matrix.scale(2, 2), mupdf.ColorSpace.DeviceRGB)
  const { text, found } = await read(async (page) => {
    const png = await page.doc.embedPng(picture.asPNG())
    page.drawImage(png, { x: 0, y: 0, width: 600, height: 800 })
    page.pushOperators(pushGraphicsState(), setTextRenderingMode(TextRenderingMode.Invisible))
    page.drawText('Certificate of good work', { x: 51, y: 601, size: 13 })
    page.pushOperators(popGraphicsState())
  })
  expect({ text, found }).toEqual({ text: 'Certificate of good work', found: ['INVISIBLE: Visible'] }) // the picture covers the whole page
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
