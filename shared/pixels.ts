// Looks at the pixels of a rendered page: which colours are in a place, and how much they differ.
import type * as mupdf from 'mupdf'
import type { Word } from './types.ts'

export type Colour = [number, number, number]
type Box = Word['box']

export const MIN_CONTRAST = 15 // distance between two colours that a person can just tell apart

// The smallest box around both
export const union = (a: Box, b: Box): Box => [
  Math.min(a[0], b[0]),
  Math.min(a[1], b[1]),
  Math.max(a[2], b[2]),
  Math.max(a[3], b[3]),
]

// The pixels where the word should be, or undefined when the middle of the word is off the page
export function areaOf([x0, y0, x1, y1]: Box, image: mupdf.Pixmap, scale: number): Box | undefined {
  const [left, top, right, bottom] = image.getBounds() as Box
  const middleX = ((x0 + x1) / 2) * scale
  const middleY = ((y0 + y1) / 2) * scale
  if (middleX < left || middleX > right || middleY < top || middleY > bottom) return undefined
  return [
    Math.max(left, Math.floor(x0 * scale)),
    Math.max(top, Math.floor(y0 * scale)),
    Math.min(right, Math.ceil(x1 * scale)),
    Math.min(bottom, Math.ceil(y1 * scale)),
  ]
}

export function countColours([x0, y0, x1, y1]: Box, image: mupdf.Pixmap) {
  const colourAt = pixelReader(image)
  const counts = new Map<number, number>() // colour, packed into one number → how many pixels have it
  let total = 0
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const colour = colourAt(x, y)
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

// Counts how many words claim each pixel of the page: 0, 1, or 2 for "more than one"
export function countClaims(areas: Box[], image: mupdf.Pixmap) {
  const claims = new Uint8Array(image.getWidth() * image.getHeight())
  const [left, top] = image.getBounds() as Box
  const width = image.getWidth()
  for (const [x0, y0, x1, y1] of areas) {
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const at = (y - top) * width + x - left
        if (claims[at]! < 2) claims[at]!++
      }
    }
  }
  return (x: number, y: number) => claims[(y - top) * width + x - left]!
}

// How far the pixels get from the background towards the colour the word claims to have: 1 is all the way.
// Text under a banner has pixels of other colours in its place, but none of its own.
export function strongest(counts: Map<number, number>, background: Colour, colour: Colour) {
  const way = colour.map((part, i) => part - background[i]!)
  const length = way.reduce((sum, part) => sum + part * part, 0)
  let most = 0
  for (const packed of counts.keys()) {
    const along = unpack(packed).reduce((sum, part, i) => sum + (part - background[i]!) * way[i]!, 0)
    most = Math.max(most, along / length)
  }
  return most
}

// Colours are packed into one number: 0xRRGGBB
export function pixelReader(image: mupdf.Pixmap) {
  const [left, top] = image.getBounds() as Box
  const pixels = image.getPixels()
  const stride = image.getStride()
  return (x: number, y: number) => {
    const at = (y - top) * stride + (x - left) * 3
    return (pixels[at]! << 16) | (pixels[at + 1]! << 8) | pixels[at + 2]!
  }
}

export const unpack = (colour: number): Colour => [colour >> 16, (colour >> 8) & 255, colour & 255]
export const distance = (a: Colour, b: Colour) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
