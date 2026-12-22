// Finds text that is in the file but that a person looking at the page could not see.
// MuPDF tells us the size, colour and place of every letter, and draws the page. We compare the two.
// The same code runs in the parser and, on the public site, in the visitor's browser.
import * as mupdf from 'mupdf'
import type { Hidden, Line, Word } from './types.ts'

const DPI = 150
const MAX_SIDE = 3000 // pixels: a page can claim to be 5 metres wide, and drawing that would use all the memory

const MIN_FONT_SIZE = 4
const MIN_CONTRAST = 15
const MIN_DEVIATION = 3
const MIN_INK = 0.015
const MIN_STRENGTH = 0.1

type Colour = [number, number, number]
type Box = Word['box']
type Reason = Hidden['reason']

// A word as it was drawn: one size, one colour. `joined` means no space before it.
type DrawnWord = Word & { size: number; colour: Colour; joined: boolean }

export type Finding = Hidden & { text: string }
export type PageText = { lines: Line[]; findings: Finding[]; image: mupdf.Pixmap; scale: number } // scale: pixels per point

// Reads one page. The caller must call image.destroy() when it is done with the picture.
export function readPage(page: mupdf.Page, pageNumber: number): PageText {
  const [x0, y0, x1, y1] = page.getBounds()
  const scale = Math.min(DPI / 72, MAX_SIDE / Math.max(x1 - x0, y1 - y0))
  const image = page.toPixmap(mupdf.Matrix.scale(scale, scale), mupdf.ColorSpace.DeviceRGB)
  const lines: Line[] = []
  const findings: Finding[] = []

  for (const drawn of readWords(page)) {
    const visible: Word[] = []
    let last: Finding | undefined // the finding that the next hidden word may belong to
    let spaceBefore = true
    for (const { text, box, size, colour, joined } of drawn) {
      spaceBefore ||= !joined
      const reason = whyHidden({ box, size, colour }, image, scale)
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
  const text = page.toStructuredText('clip=no') // also return letters outside the page
  text.walk({
    beginLine() {
      lines.push([])
      current = undefined
      joined = false
    },
    onChar(letter, _origin, _font, size, quad, color) {
      if (/^[\s\p{C}]*$/u.test(letter)) {
        current = undefined
        joined = false
        return
      }
      const colour = color.map((part) => Math.round(part * 255)) as Colour
      const box = boxOf(quad)
      if (current && current.size === size && String(current.colour) === String(colour)) {
        current.text += letter
        current.box = union(current.box, box)
      } else {
        current = { text: letter, box, size, colour, joined }
        lines.at(-1)!.push(current)
      }
      joined = true
    },
  })
  text.destroy()
  return lines
}

function whyHidden(word: Pick<DrawnWord, 'box' | 'size' | 'colour'>, image: mupdf.Pixmap, scale: number): Reason | undefined {
  const pixels = countColours(word.box, image, scale)
  if (!pixels) return 'OFF_PAGE'
  if (word.size < MIN_FONT_SIZE) return 'TINY'
  const { counts, background, deviation, ink } = pixels
  if (distance(word.colour, background) < MIN_CONTRAST) return 'LOW_CONTRAST'
  if (deviation < MIN_DEVIATION || strongest(counts, background, word.colour) < MIN_STRENGTH) return 'INVISIBLE'
  if (ink < MIN_INK) return 'LOW_INK'
}

// Looks at the pixels where the word should be. Returns undefined when the middle of the word is off the page.
function countColours([x0, y0, x1, y1]: Box, image: mupdf.Pixmap, scale: number) {
  const [left, top, right, bottom] = image.getBounds() as Box
  const middleX = ((x0 + x1) / 2) * scale
  const middleY = ((y0 + y1) / 2) * scale
  if (middleX < left || middleX > right || middleY < top || middleY > bottom) return undefined

  const pixels = image.getPixels()
  const stride = image.getStride()
  const counts = new Map<number, number>() // colour, packed into one number → how many pixels have it
  let total = 0
  for (let y = Math.max(top, Math.floor(y0 * scale)); y < Math.min(bottom, Math.ceil(y1 * scale)); y++) {
    for (let x = Math.max(left, Math.floor(x0 * scale)); x < Math.min(right, Math.ceil(x1 * scale)); x++) {
      const at = (y - top) * stride + (x - left) * 3
      const colour = (pixels[at]! << 16) | (pixels[at + 1]! << 8) | pixels[at + 2]!
      counts.set(colour, (counts.get(colour) ?? 0) + 1)
      total++
    }
  }

  // The background is the most common colour.
  let background: Colour = [255, 255, 255]
  let most = 0
  for (const [colour, count] of counts) if (count > most) [background, most] = [unpack(colour), count]

  let ink = 0
  const sum = [0, 0, 0]
  const squares = [0, 0, 0]
  for (const [packed, count] of counts) {
    const colour = unpack(packed)
    if (distance(colour, background) > MIN_CONTRAST) ink += count
    colour.forEach((part, i) => {
      sum[i]! += part * count
      squares[i]! += part * part * count
    })
  }
  const variances = squares.map((square, i) => square / total - (sum[i]! / total) ** 2)
  return { counts, background, deviation: Math.sqrt(Math.max(...variances)), ink: ink / total }
}

// How far the pixels get from the background towards the colour the word claims to have: 1 is all the way.
// Text under a banner has pixels of other colours in its place, but none of its own.
function strongest(counts: Map<number, number>, background: Colour, colour: Colour) {
  const way = colour.map((part, i) => part - background[i]!)
  const length = way.reduce((sum, part) => sum + part * part, 0)
  let most = 0
  for (const packed of counts.keys()) {
    const along = unpack(packed).reduce((sum, part, i) => sum + (part - background[i]!) * way[i]!, 0)
    most = Math.max(most, along / length)
  }
  return most
}

const unpack = (colour: number): Colour => [colour >> 16, (colour >> 8) & 255, colour & 255]
const distance = (a: Colour, b: Colour) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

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
