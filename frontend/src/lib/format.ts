// Dates, counts and codes as people read them.
import type { Hidden, LedgerRecord } from '../../../shared/types.ts'

export const when = (date: string | Date) => new Date(date).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
export const count = (number: number, word: string) => `${number} ${word}${number === 1 ? '' : 's'}`

export const hiddenReasons: Record<Hidden['reason'], string> = {
  TINY: 'Too small to read',
  LOW_CONTRAST: 'Same colour as its background',
  INVISIBLE: 'Nothing of it was drawn',
  LOW_INK: 'Almost no ink on the page',
  OFF_PAGE: 'Outside the page',
  OVERPRINTED: 'Other text printed over it',
  OCR_MISMATCH: 'Drawn as different letters',
}

export const eventNames: Record<LedgerRecord['event'], string> = {
  INGESTED: 'File received',
  SANITIZED: 'Hidden text removed',
  MASKED: 'Person hidden',
  EXTRACTED: 'Quotes collected',
  RUBRIC_EVALUATED: 'Coverage calculated',
  HUMAN_DECISION: 'Decision made',
  ERASED: 'Person erased',
}
