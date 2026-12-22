// The first check on an uploaded file: is it there, is it small enough, does it start like a PDF?
import { MAX_FILE_BYTES } from '../../../shared/types.ts'

export type FileStart = { size: number; start: Uint8Array }

// Returns what is wrong in plain words, or undefined when the file is fine.
export function pdfProblem(file: FileStart | undefined): string | undefined {
  if (!file) return 'The file was not uploaded'
  if (file.size > MAX_FILE_BYTES) return 'The file is larger than 10 MB'
  if (Buffer.from(file.start.subarray(0, 5)).toString('latin1') !== '%PDF-') return 'The file is not a PDF'
}
