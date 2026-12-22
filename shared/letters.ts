// Draws the letters of one word on their own, to check whether the page really shows them.
import * as mupdf from 'mupdf'
import { distance, MIN_CONTRAST, pixelReader, unpack, type Colour } from './pixels.ts'
import type { Word } from './types.ts'

export type Letter = { font: mupdf.Font; id: number; place: mupdf.Matrix; toPage: mupdf.Matrix; outline?: mupdf.StrokeState }
type Letters = Map<string, Letter> // by letter and place

const keyOf = (letter: string, x: number, y: number) => `${letter} ${x.toFixed(1)} ${y.toFixed(1)}`

// Lists every letter in the file with its exact shape, also the ones that are see-through, cut away or never drawn.
export function findLetters(page: mupdf.Page): Letters {
  const letters: Letters = new Map()
  const collect = (text: mupdf.Text, toPage: mupdf.Matrix, outline?: mupdf.StrokeState) =>
    text.walk({
      showGlyph(font, place, id, code) {
        const [, , , , x, y] = mupdf.Matrix.concat(place, toPage)
        letters.set(keyOf(String.fromCodePoint(code), x, y), { font, id, place, toPage, outline })
      },
    })
  const device = new mupdf.Device({
    fillText: (text, toPage) => collect(text, toPage),
    strokeText: (text, outline, toPage) => collect(text, toPage, outline),
    clipText: (text, toPage) => collect(text, toPage),
    clipStrokeText: (text, outline, toPage) => collect(text, toPage, outline),
    ignoreText: (text, toPage) => collect(text, toPage),
  })
  page.run(device, mupdf.Matrix.identity)
  device.close()
  return letters
}

export const letterAt = (letters: Letters, letter: string, [x, y]: mupdf.Point) => letters.get(keyOf(letter, x, y))

const MIN_SHOWN = 0.9

// Is something else printed where this word should be? We draw the word by itself, and look for its ink on the page.
// It does not matter which text was drawn first, or how the word was hidden.
export function isOverprinted(letters: Letter[], area: Word['box'], image: mupdf.Pixmap, scale: number, colour: Colour, background: Colour, claimsAt: (x: number, y: number) => number) {
  const picture = drawLetters(letters, area, scale)
  const ink = picture.getPixels()
  const stride = picture.getStride()
  const colourAt = pixelReader(image) // only now: drawing can move MuPDF's memory
  const contrast = distance(colour, background)
  const darkest = ink.reduce((most, value) => Math.max(most, value), 0)
  let expected = 0
  let shown = 0
  let shared = 0 // pixels that another word claims too
  let shownAlone = 0 // seen where no other word could have drawn it
  for (let y = area[1]; y < area[3]; y++) {
    for (let x = area[0]; x < area[2]; x++) {
      const own = ink[(y - area[1]) * stride + x - area[0]]!
      if (!own || own < darkest / 2) continue // the soft edge of a letter
      expected++
      // Half the contrast this pixel should have is enough. Pale and thin text has little to begin with.
      const enough = Math.min(MIN_CONTRAST, (contrast * own) / 255 / 2)
      const seen = distance(unpack(colourAt(x, y)), background) > enough
      if (seen) shown++
      if (claimsAt(x, y) > 1) shared++
      else if (seen) shownAlone++
    }
  }
  picture.destroy()
  // Without a second word in the same place this is no trick. A searchable scan, for example, has letters
  // from one font on top of a picture of another. When the other word covers only a part,
  // the rest of this word must be missing as well.
  const mostlyShared = shared > expected / 2
  const restIsMissing = shared > 0 && shownAlone < (expected - shared) * 0.1
  return shown < expected * MIN_SHOWN && (mostlyShared || restIsMissing)
}

// Returns a picture of this area with only these letters in it. Each pixel says how much ink it has, from 0 to 255.
function drawLetters(letters: Letter[], area: mupdf.Rect, scale: number): mupdf.Pixmap {
  const picture = new mupdf.Pixmap(mupdf.ColorSpace.DeviceGray, area, false)
  picture.clear(0)
  const device = new mupdf.DrawDevice(mupdf.Matrix.scale(scale, scale), picture)
  for (const { font, id, place, toPage, outline } of letters) {
    const text = new mupdf.Text()
    text.showGlyph(font, place, id, 0)
    if (outline) device.strokeText(text, outline, toPage, mupdf.ColorSpace.DeviceGray, [1], 1)
    else device.fillText(text, toPage, mupdf.ColorSpace.DeviceGray, [1], 1)
    text.destroy()
  }
  device.close()
  device.destroy()
  return picture
}
