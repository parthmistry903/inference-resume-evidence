// Turns a candidate into a list of things to draw, in one of seven visual styles.
// Nothing is drawn yet, so attacks.ts can still add to the list or split a line in two.
import type { PDFFont } from 'pdf-lib'
import type { Candidate, Random } from './people.ts'

export type Colour = [number, number, number]
export type FontName = 'Helvetica' | 'Helvetica-Bold' | 'Times-Roman' | 'Times-Bold' | 'Courier' | 'Courier-Bold' | 'Lato-Thin' | 'Lato-Light' | 'Lato-Bold'

// Places are in points from the top left corner. y is the line the letters stand on.
export type Text = { kind: 'text'; page: number; x: number; y: number; text: string; size: number; font: FontName; colour: Colour; opacity?: number; shown?: string; right?: number }
export type Rect = { kind: 'rect'; page: number; x: number; y: number; width: number; height: number; colour: Colour }
export type Shape = Text | Rect

export type Layout = {
  name: string
  body: FontName
  bold: FontName
  size: number
  accent: Colour // headings
  caption: Colour // dates and small notes
  header: 'left' | 'centre' | 'banner'
  documentTitle?: string // printed larger than the name
  capitalName?: boolean
  side?: { at: 'left' | 'right'; fill?: Colour; text: Colour }
  skills: 'line' | 'table'
  months: 'short' | 'long' | 'number'
}

export const PAGE = { width: 595, height: 842 }
const MARGIN = 48
const BOTTOM = 780 // the space below stays free
const SIDE_WIDTH = 170
const BLACK: Colour = [28, 28, 32]
const WHITE: Colour = [255, 255, 255]

export const layouts: Layout[] = [
  { name: 'classic', body: 'Helvetica', bold: 'Helvetica-Bold', size: 10, accent: [20, 60, 120], caption: [110, 110, 110], header: 'left', skills: 'line', months: 'short' },
  { name: 'sidebar', body: 'Helvetica', bold: 'Helvetica-Bold', size: 9.5, accent: [30, 74, 92], caption: [130, 130, 130], header: 'left', side: { at: 'left', fill: [30, 74, 92], text: WHITE }, skills: 'line', months: 'number' },
  { name: 'banner', body: 'Helvetica', bold: 'Helvetica-Bold', size: 10, accent: [52, 40, 78], caption: [150, 150, 150], header: 'banner', capitalName: true, skills: 'line', months: 'short' },
  { name: 'columns', body: 'Times-Roman', bold: 'Times-Bold', size: 10.5, accent: [120, 40, 30], caption: [120, 120, 120], header: 'centre', side: { at: 'right', text: BLACK }, skills: 'line', months: 'long' },
  { name: 'formal', body: 'Times-Roman', bold: 'Times-Bold', size: 11, accent: BLACK, caption: [90, 90, 90], header: 'centre', documentTitle: 'Curriculum Vitae', skills: 'table', months: 'long' },
  { name: 'thin', body: 'Lato-Light', bold: 'Lato-Bold', size: 10, accent: [70, 70, 80], caption: [170, 170, 170], header: 'left', skills: 'table', months: 'short' },
  { name: 'typewriter', body: 'Courier', bold: 'Courier-Bold', size: 9, accent: BLACK, caption: [100, 100, 100], header: 'left', documentTitle: 'RESUME', capitalName: true, skills: 'line', months: 'number' },
]

const MONTHS = 'January February March April May June July August September October November December'.split(' ')

function month(count: number | null, style: Layout['months']) {
  if (count === null) return 'Present'
  const [year, index] = [Math.floor(count / 12), count % 12]
  if (style === 'number') return `${String(index + 1).padStart(2, '0')}/${year}`
  return `${style === 'long' ? MONTHS[index] : MONTHS[index]!.slice(0, 3)} ${year}`
}

// `hideName` leaves the name off the page, as some templates do by mistake.
export function compose(candidate: Candidate, layout: Layout, fonts: Record<string, PDFFont>, random: Random, hideName: boolean): Shape[] {
  const shapes: Shape[] = []
  const { size, body, bold, accent, caption, side } = layout
  const lineHeight = size * 1.4
  const widthOf = (text: string, font: FontName, fontSize: number) => fonts[font]!.widthOfTextAtSize(text, fontSize)

  type Column = { page: number; x: number; right: number; y: number; colour: Colour }
  type Style = { font?: FontName; size?: number; colour?: Colour; indent?: number; centre?: boolean }

  // Writes text into a column, breaking lines at its right edge and pages at the bottom.
  function write(column: Column, text: string, style: Style = {}) {
    const { font = body, size: fontSize = size, colour = column.colour, indent = 0, centre = false } = style
    const x = column.x + indent
    const lines: string[] = []
    for (const word of text.split(' ')) {
      const longer = lines.length ? `${lines.at(-1)} ${word}` : word
      if (lines.length && widthOf(longer, font, fontSize) <= column.right - x) lines[lines.length - 1] = longer
      else lines.push(word)
    }
    for (const line of lines) {
      column.y += fontSize * 1.4
      if (column.y > BOTTOM) {
        column.page++
        column.y = MARGIN + fontSize
      }
      const shift = centre ? (column.right - x - widthOf(line, font, fontSize)) / 2 : 0
      shapes.push({ kind: 'text', page: column.page, x: x + shift, y: column.y, text: line, size: fontSize, font, colour, right: column.right })
    }
  }

  function heading(column: Column, text: string) {
    column.y += lineHeight * 0.6
    write(column, text, { font: bold, size: size + 2, colour: column.colour === WHITE ? WHITE : accent })
    column.y += 2
  }

  // The bullet is a piece of text of its own, next to the first line of the point.
  const mark = random.pick(['•', '-', '·'])
  function bullet(column: Column, text: string) {
    const at = shapes.length
    write(column, text, { indent: 12 })
    shapes.push({ ...(shapes[at] as Text), x: column.x + 2, text: mark })
  }

  // ---- Header ----

  const { contact } = candidate
  const main: Column = { page: 0, x: MARGIN, right: PAGE.width - MARGIN, y: MARGIN - 10, colour: BLACK }
  const centre = layout.header === 'centre'
  const banner = layout.header === 'banner'
  if (banner) shapes.push({ kind: 'rect', page: 0, x: 0, y: 0, width: PAGE.width, height: 124, colour: accent })
  if (side?.fill) {
    shapes.push({ kind: 'rect', page: 0, x: 0, y: 0, width: SIDE_WIDTH + 24, height: PAGE.height, colour: side.fill })
    main.x = SIDE_WIDTH + 44
  }
  const headerColour = banner ? WHITE : BLACK
  if (layout.documentTitle) write(main, layout.documentTitle, { font: bold, size: 26, centre })
  if (!hideName) {
    const name = layout.capitalName ? contact.name.toUpperCase() : contact.name
    write(main, name, { font: layout.body === 'Lato-Light' ? 'Lato-Thin' : bold, size: 21, colour: headerColour, centre })
  }
  write(main, contact.pronouns ? `${candidate.title} (${contact.pronouns})` : candidate.title, { size: size + 2, colour: banner ? [225, 220, 235] : caption, centre })
  const details = [contact.email, contact.phone, contact.address, contact.link]
  if (!side) for (const half of [details.slice(0, 2), details.slice(2)]) write(main, half.join(' | '), { size: size - 1, colour: headerColour, centre })
  if (banner) main.y = 130

  // ---- Side column: contact, skills, interests ----

  let small = main
  if (side) {
    small = { page: 0, x: MARGIN - 24, right: SIDE_WIDTH, y: side.fill ? MARGIN : main.y, colour: side.text }
    if (side.at === 'right') {
      small.x = PAGE.width - SIDE_WIDTH
      small.right = PAGE.width - 24
      main.right = PAGE.width - SIDE_WIDTH - 24
    }
    heading(small, 'Contact')
    for (const detail of details) write(small, detail, { size: size - 1.5 })
  }

  function writeSkills() {
    heading(small, 'Skills')
    if (side) return candidate.skills.forEach((skill) => write(small, skill))
    if (layout.skills === 'line') return write(small, candidate.skills.join(', '))
    // A table with ruled lines, two skills to a row
    for (let i = 0; i < candidate.skills.length; i += 2) {
      write(small, candidate.skills[i]!, { indent: 6 })
      const left = shapes.at(-1) as Text
      const second = candidate.skills[i + 1]
      if (second) shapes.push({ ...left, x: left.x + 200, text: second })
      shapes.push({ kind: 'rect', page: small.page, x: small.x, y: small.y + 4, width: 400, height: 0.5, colour: [200, 200, 200] })
      small.y += 3
    }
  }

  // ---- Main column ----

  heading(main, 'Summary')
  write(main, candidate.summary)
  write(main, ' ') // word processors leave blank lines everywhere
  if (!side) writeSkills()
  heading(main, 'Experience')
  for (const { title, company, kind, from, to, points } of candidate.stints) {
    write(main, `${title}, ${company}${kind ? ` (${kind})` : ''}`, { font: bold })
    write(main, `${month(from, layout.months)} – ${month(to, layout.months)}`, { size: size - 1.5, colour: caption })
    for (const point of points) bullet(main, point)
    main.y += 4
  }
  heading(main, 'Education')
  for (const { degree, school, from, to } of candidate.education) {
    write(main, `${degree}, ${school}`)
    write(main, `${Math.floor(from / 12)} – ${Math.floor(to / 12)}`, { size: size - 1.5, colour: caption })
  }
  if (side) writeSkills()
  if (candidate.hobbies.length) {
    heading(small, 'Interests')
    write(small, candidate.hobbies.join(', '))
  }
  write(main, '* References on request.', { size: 6, colour: caption })
  return shapes
}
