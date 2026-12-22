// Draws a list of shapes as a PDF file.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import fontkit from '@pdf-lib/fontkit'
import { beginText, endText, moveText, PDFDocument, PDFHexString, PDFName, popGraphicsState, pushGraphicsState, rgb, setFontAndSize, showText, type PDFFont, type PDFPage } from 'pdf-lib'
import { PAGE, type Colour, type FontName, type Shape, type Text } from './layouts.ts'

const { resolve } = createRequire(import.meta.url)
const lato = (style: string) => readFileSync(resolve(`@expo-google-fonts/lato/${style}/Lato_${style}.ttf`))
const LATO: Partial<Record<FontName, Buffer>> = { 'Lato-Thin': lato('100Thin'), 'Lato-Light': lato('300Light'), 'Lato-Bold': lato('700Bold') }

export async function newDocument(names: FontName[]) {
  const document = await PDFDocument.create()
  document.registerFontkit(fontkit)
  const fonts: Record<string, PDFFont> = {}
  for (const name of names) fonts[name] = await document.embedFont(LATO[name] ?? name, { subset: true })
  return { document, fonts }
}

export function draw(document: PDFDocument, shapes: Shape[], fonts: Record<string, PDFFont>) {
  for (const shape of shapes) {
    while (document.getPageCount() <= shape.page) document.addPage([PAGE.width, PAGE.height])
    const page = document.getPage(shape.page)
    const color = toRgb(shape.colour)
    const { x } = shape
    const y = PAGE.height - shape.y // PDF counts from the bottom
    if (shape.kind === 'rect') page.drawRectangle({ x, y: y - shape.height, width: shape.width, height: shape.height, color })
    else if (shape.shown) addSwappedText(page, { ...shape, y }, shape.shown)
    else page.drawText(shape.text, { x, y, size: shape.size, font: fonts[shape.font], color, opacity: shape.opacity })
  }
}

const toRgb = ([red, green, blue]: Colour) => rgb(red / 255, green / 255, blue / 255)

// Shows one text and stores another. The font has one code per position: `Differences` says which
// letter to draw for it, and `ToUnicode` says which letter a program should read.
export function addSwappedText(page: PDFPage, { x, y, size, text }: Pick<Text, 'x' | 'y' | 'size' | 'text'>, shown: string) {
  const { context } = page.doc
  const codes = [...text].map((_, i) => (i + 1).toString(16).padStart(2, '0'))
  const letterNames: Record<string, string> = { ' ': 'space', ',': 'comma' }
  const drawn = [...shown.padEnd(text.length)].map((letter) => PDFName.of(letterNames[letter] ?? letter))
  const stored = codes.map((code, i) => `<${code}> <${text.charCodeAt(i).toString(16).padStart(4, '0')}>`)
  const toUnicode = `/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /Swap def
1 begincodespacerange <00> <FF> endcodespacerange
${codes.length} beginbfchar
${stored.join('\n')}
endbfchar endcmap end end`
  const font = context.register(
    context.obj({
      Type: 'Font',
      Subtype: 'Type1',
      BaseFont: 'Helvetica',
      Encoding: { Type: 'Encoding', Differences: [1, ...drawn] },
      ToUnicode: context.register(context.stream(toUnicode)),
    }),
  )
  const key = page.node.newFontDictionary('Swap', font)
  page.pushOperators(pushGraphicsState(), beginText(), setFontAndSize(key, size), moveText(x, y), showText(PDFHexString.of(codes.join(''))), endText(), popGraphicsState())
}
