// The first checks on a file: is it there, is it small enough, does it start like a PDF, can it be opened?
import * as mupdf from 'mupdf'
import { MAX_FILE_BYTES, MAX_PAGES } from '../../../shared/types.ts'

mupdf.setLog({ error() {}, warning() {} }) // its messages can quote the resume, and logs must not

export type FileStart = { size: number; start: Uint8Array }

// Returns what is wrong in plain words, or undefined when the file is fine.
export function pdfProblem(file: FileStart | undefined): string | undefined {
  if (!file) return 'The file was not uploaded'
  if (file.size > MAX_FILE_BYTES) return 'The file is larger than 10 MB'
  if (Buffer.from(file.start.subarray(0, 5)).toString('latin1') !== '%PDF-') return 'The file is not a PDF'
}

// Only the parser calls this. Returns the open document, or what is wrong with it.
export function openPdf(bytes: Uint8Array): mupdf.Document | string {
  let document: mupdf.Document
  let pages: number
  try {
    document = mupdf.Document.openDocument(bytes, 'application/pdf')
    if (document.needsPassword()) return 'The file is locked with a password'
    pages = document.countPages()
  } catch {
    return 'The file is damaged and cannot be opened'
  }
  if (!pages) return 'The file is damaged and cannot be opened'
  if (pages > MAX_PAGES) return `The file has more than ${MAX_PAGES} pages`
  return document
}
