// Everything the parser finds out about one PDF, step by step. No network and no database,
// so the evaluation measures exactly the code that runs in the parser.
import type { Finding } from '../../../shared/sanitize.ts'
import { readPage } from '../../../shared/sanitize.ts'
import type { Line, Signal } from '../../../shared/types.ts'
import { findSignals } from './integrity.ts'
import { mask, type Masked } from './mask.ts'
import { readImage, removeMismatches } from './ocr.ts'
import { openPdf } from './pdf.ts'
import { textOf } from './sections.ts'

// Ten full pages hold about 60,000 letters. Far more is an attack: masking would take many minutes.
const MAX_LETTERS = 100_000
const TOO_MUCH_TEXT = 'The file has too much text to be a resume'

export type Resume = {
  masked: Masked // may leave the parser
  lines: Line[] // not masked: for the vault only
  findings: Finding[]
  signals: Signal[]
  images: Uint8Array[] // one PNG per page
  pages: { width: number; height: number }[] // in points
}

// Returns what is wrong with the file, in plain words, when it can't be read.
export async function readResume(bytes: Uint8Array, knownName: string | null, today: Date, useOcr = true): Promise<Resume | string> {
  const document = openPdf(bytes)
  if (typeof document === 'string') return document

  const lines: Line[] = []
  const findings: Finding[] = []
  const images: Uint8Array[] = []
  const pages: Resume['pages'] = []
  for (let i = 0; i < document.countPages(); i++) {
    const page = document.loadPage(i)
    const read = readPage(page, i + 1)
    if (!read) return TOO_MUCH_TEXT
    const png = read.image.asPNG()
    pages.push({ width: read.image.getWidth() / read.scale, height: read.image.getHeight() / read.scale })
    // MuPDF keeps its memory outside JavaScript, so it has to be given back by hand.
    read.image.destroy()
    page.destroy()
    const checked = useOcr ? removeMismatches(read.lines, await readImage(png, read.scale)) : { lines: read.lines, findings: [] }
    lines.push(...checked.lines)
    findings.push(...read.findings, ...checked.findings)
    images.push(png)
  }
  document.destroy()
  if (lines.reduce((sum, line) => sum + textOf(line).length, 0) > MAX_LETTERS) return TOO_MUCH_TEXT
  if (!lines.length) return 'The file is a scan, or has no text that a person can see'

  const masked = mask(lines, knownName)
  const signals = findSignals({ lines, findings, email: masked.email, today })
  return { masked, lines, findings, signals, images, pages }
}
