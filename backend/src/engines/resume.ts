// Everything the parser finds out about one PDF, step by step. No network and no database,
// so the evaluation measures exactly the code that runs in the parser.
import { readPages } from '../../../shared/pdf.ts'
import type { Finding } from '../../../shared/sanitize.ts'
import type { Line, Signal } from '../../../shared/types.ts'
import { findSignals } from './integrity.ts'
import { mask, type Masked } from './mask.ts'
import { readImage, removeMismatches } from './ocr.ts'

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
  const read = readPages(bytes)
  if (typeof read === 'string') return read

  const lines: Line[] = []
  const findings: Finding[] = []
  for (const page of read) {
    const checked = useOcr ? removeMismatches(page.lines, await readImage(page.png, page.scale)) : { lines: page.lines, findings: [] }
    lines.push(...checked.lines)
    findings.push(...page.findings, ...checked.findings)
  }
  if (!lines.length) return 'The file is a scan, or has no text that a person can see'

  const masked = mask(lines, knownName)
  const signals = findSignals({ lines, findings, email: masked.email, today })
  return { masked, lines, findings, signals, images: read.map(({ png }) => png), pages: read.map(({ width, height }) => ({ width, height })) }
}
