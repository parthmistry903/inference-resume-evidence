// Opens a PDF and reads its pages, or says in plain words why that is not possible.
// The parser runs this file, and so does the visitor's browser on the X-ray page.
import * as mupdf from 'mupdf'
import { readPage, type Finding } from './sanitize.ts'
import { MAX_FILE_BYTES, MAX_PAGES, type Line } from './types.ts'

mupdf.setLog({ error() {}, warning() {} }) // its messages can quote the resume, and logs must not

// Ten full pages hold about 60,000 letters. Far more is an attack: masking would take many minutes.
const MAX_LETTERS = 100_000
const TOO_MUCH_TEXT = 'The file has too much text to be a resume'
const DAMAGED = 'The file is damaged and cannot be opened'

export type FileStart = { size: number; start: Uint8Array }

// The first check: is it there, is it small enough, does it start like a PDF? Undefined means that it is fine.
export function pdfProblem(file: FileStart | undefined): string | undefined {
  if (!file) return 'The file was not uploaded'
  if (file.size > MAX_FILE_BYTES) return 'The file is larger than 10 MB'
  if (String.fromCharCode(...file.start.subarray(0, 5)) !== '%PDF-') return 'The file is not a PDF'
}

export type Page = {
  lines: Line[]
  findings: Finding[]
  png: Uint8Array
  scale: number // pixels per point
  width: number // in points
  height: number
}

// Every page, or what is wrong with the file.
export function readPages(bytes: Uint8Array): Page[] | string {
  const document = openPdf(bytes)
  if (typeof document === 'string') return document
  const pages: Page[] = []
  let letters = 0
  for (let i = 0; i < document.countPages(); i++) {
    const page = document.loadPage(i)
    const read = readPage(page, i + 1)
    if (!read) return TOO_MUCH_TEXT
    const { lines, findings, image, scale } = read
    pages.push({ lines, findings, png: image.asPNG(), scale, width: image.getWidth() / scale, height: image.getHeight() / scale })
    // MuPDF keeps its memory outside JavaScript, so it has to be given back by hand.
    image.destroy()
    page.destroy()
    letters += lines.flatMap(({ words }) => words).reduce((sum, { text }) => sum + text.length + 1, 0)
    if (letters > MAX_LETTERS) return TOO_MUCH_TEXT
  }
  document.destroy()
  return pages
}

function openPdf(bytes: Uint8Array): mupdf.Document | string {
  let document: mupdf.Document
  let pages: number
  try {
    document = mupdf.Document.openDocument(bytes, 'application/pdf')
    if (document.needsPassword()) return 'The file is locked with a password'
    pages = document.countPages()
  } catch {
    return DAMAGED
  }
  if (!pages) return DAMAGED
  if (pages > MAX_PAGES) return `The file has more than ${MAX_PAGES} pages`
  return document
}
