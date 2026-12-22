// Finds text that is in the file but that a person looking at the page could not see.
// MuPDF tells us the size, colour and place of every letter, and draws the page. We compare the two.
// The same code runs in the parser and, on the public site, in the visitor's browser.
import * as mupdf from 'mupdf'
import { findLetters, isOverprinted, letterAt, type Letter } from './letters.ts'
import { areaOf, countClaims, countColours, distance, MIN_CONTRAST, strongest, type Colour } from './pixels.ts'
import type { Hidden, Line, Word } from './types.ts'

const DPI = 150
const MAX_SIDE = 3000 // pixels: a page can claim to be 5 metres wide, and drawing that would use all the memory

const MIN_FONT_SIZE = 4
const MIN_DEVIATION = 3
const MIN_INK = 0.015
const MIN_STRENGTH = 0.1
const MAX_COVER = 20 // the words of a normal page cover it less than once

type Box = Word['box']
type Reason = Hidden['reason']

// A word as it was drawn: one size, one colour. `joined` means no space before it.
type DrawnWord = Word & { size: number; colour: Colour; joined: boolean; letters: Letter[] }

export type Finding = Hidden & { text: string }
export type PageText = { lines: Line[]; findings: Finding[]; image: mupdf.Pixmap; scale: number } // scale: pixels per point

// Reads one page. The caller must call image.destroy() when it is done with the picture.
// Returns undefined for a page stuffed with so many or such large words that checking them would take minutes.
export function readPage(page: mupdf.Page, pageNumber: number): PageText | undefined {
  const [x0, y0, x1, y1] = page.getBounds()
  const scale = Math.min(DPI / 72, MAX_SIDE / Math.max(x1 - x0, y1 - y0))
  const image = page.toPixmap(mupdf.Matrix.scale(scale, scale), mupdf.ColorSpace.DeviceRGB)
  const lines: Line[] = []
  const findings: Finding[] = []

  const drawnLines = readWords(page)
  const areas = drawnLines.flat().map((word) => areaOf(word.box, image, scale)).filter((area) => area !== undefined)
  const covered = areas.reduce((sum, [left, top, right, bottom]) => sum + (right - left) * (bottom - top), 0)
  if (covered > MAX_COVER * image.getWidth() * image.getHeight()) {
    image.destroy()
    return undefined
  }
  const claimsAt = countClaims(areas, image)

  for (const drawn of drawnLines) {
    const visible: Word[] = []
    let last: Finding | undefined // the finding that the next hidden word may belong to
    let spaceBefore = true
    for (const word of drawn) {
      const { text, box, joined } = word
      spaceBefore ||= !joined
      const reason = whyHidden(word, image, scale, claimsAt)
      if (reason) {
        if (last?.reason === reason) {
          last.text += (joined ? '' : ' ') + text
          last.box = union(last.box, box)
          if (!joined) last.wordCount++
        } else {
          last = { page: pageNumber, box, wordCount: 1, reason, text }
          findings.push(last)
        }
        continue
      }
      last = undefined
      const previous = visible.at(-1)
      if (previous && !spaceBefore) {
        // "dev@" in blue and "mail.example" in black are one word to a reader, and to the masking step.
        previous.text += text
        previous.box = union(previous.box, box)
      } else visible.push({ text, box })
      spaceBefore = false
    }
    if (visible.length) lines.push({ page: pageNumber, words: visible })
  }
  return { lines, findings, image, scale }
}

// Groups letters into words. A new word starts at a space, and at any change of size or colour,
// so hidden words are never judged together with the normal words next to them.
function readWords(page: mupdf.Page): DrawnWord[][] {
  const lines: DrawnWord[][] = []
  let current: DrawnWord | undefined
  let joined = false
  const letters = findLetters(page)
  const text = page.toStructuredText('clip=no') // also return letters outside the page
  text.walk({
    beginLine() {
      lines.push([])
      current = undefined
      joined = false
    },
    onChar(letter, origin, _font, size, quad, color) {
      if (/^[\s\p{C}]*$/u.test(letter)) {
        current = undefined
        joined = false
        return
      }
      const colour = color.map((part) => Math.round(part * 255)) as Colour
      const box = boxOf(quad)
      const shape = letterAt(letters, letter, origin)
      if (current && current.size === size && String(current.colour) === String(colour)) {
        current.text += letter
        current.box = union(current.box, box)
      } else {
        current = { text: letter, box, size, colour, joined, letters: [] }
        lines.at(-1)!.push(current)
      }
      if (shape) current.letters.push(shape)
      joined = true
    },
  })
  text.destroy()
  return lines
}

function whyHidden(word: DrawnWord, image: mupdf.Pixmap, scale: number, claimsAt: ReturnType<typeof countClaims>): Reason | undefined {
  const area = areaOf(word.box, image, scale)
  const pixels = area && countColours(area, image)
  if (!pixels) return 'OFF_PAGE'
  if (word.size < MIN_FONT_SIZE) return 'TINY'
  const { counts, background, deviation, ink } = pixels
  if (distance(word.colour, background) < MIN_CONTRAST) return 'LOW_CONTRAST'
  if (deviation < MIN_DEVIATION || strongest(counts, background, word.colour) < MIN_STRENGTH) return 'INVISIBLE'
  if (ink < MIN_INK) return 'LOW_INK'
  if (isOverprinted(word.letters, area, image, scale, word.colour, background, claimsAt)) return 'OVERPRINTED'
}

const boxOf = (quad: mupdf.Quad): Box => [
  Math.min(quad[0], quad[2], quad[4], quad[6]),
  Math.min(quad[1], quad[3], quad[5], quad[7]),
  Math.max(quad[0], quad[2], quad[4], quad[6]),
  Math.max(quad[1], quad[3], quad[5], quad[7]),
]

export const union = (a: Box, b: Box): Box => [
  Math.min(a[0], b[0]),
  Math.min(a[1], b[1]),
  Math.max(a[2], b[2]),
  Math.max(a[3], b[3]),
]
