// Reads a visitor's PDF inside their browser, with the same file the parser runs. It has its own thread, so the page
// stays usable, and a file that takes too long can be stopped. Nothing is sent anywhere.
import type { Page } from '../../../../shared/pdf.ts'

export type Answer = Page[] | string // the pages, or what is wrong with the file

onmessage = async ({ data: file }: MessageEvent<File>) => {
  // Loaded here and not at the top: MuPDF takes a moment to start, and a message that arrives meanwhile would be lost.
  const { pdfProblem, readPages } = await import('../../../../shared/pdf.ts')
  const start = new Uint8Array(await file.slice(0, 5).arrayBuffer())
  const answer: Answer = pdfProblem({ size: file.size, start }) ?? readPages(new Uint8Array(await file.arrayBuffer()))
  postMessage(answer)
}
