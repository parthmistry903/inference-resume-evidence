// Reads the picture of a page the way a person would, and compares that with the text stored in the file.
// This catches letters that are drawn as one word and stored as another.
import { createRequire } from 'node:module'
import { dirname } from 'node:path'
import { createWorker, OEM, type Worker } from 'tesseract.js'
import { union } from '../../../shared/pixels.ts'
import type { Finding } from '../../../shared/sanitize.ts'
import type { Line, Word } from '../../../shared/types.ts'

// The language file comes with an npm package, so it is inside the image and nothing is downloaded.
const languageFolder = `${dirname(createRequire(import.meta.url).resolve('@tesseract.js-data/eng/package.json'))}/4.0.0_best_int`

let worker: Promise<Worker> | undefined // starting it takes a second, so one is kept for all pages

export async function stopOcr() {
  await (await worker)?.terminate()
  worker = undefined
}

const MIN_CONFIDENCE = 70 // of 100. Below that, OCR is often guessing, mostly at light text on a dark colour

// `image` is a PNG. `scale` is its number of pixels per point.
export async function readImage(image: Uint8Array, scale: number): Promise<Word[]> {
  worker ??= createWorker('eng', OEM.LSTM_ONLY, { langPath: languageFolder, cacheMethod: 'none' })
  const { data } = await (await worker).recognize(Buffer.from(image), {}, { blocks: true, text: false })
  const lines = (data.blocks ?? []).flatMap((block) => block.paragraphs).flatMap((paragraph) => paragraph.lines)
  return lines
    .flatMap((line) => line.words)
    .filter((word) => word.confidence >= MIN_CONFIDENCE)
    .map(({ text, bbox }) => ({ text, box: [bbox.x0 / scale, bbox.y0 / scale, bbox.x1 / scale, bbox.y1 / scale] }))
}

const MIN_RUN = 3 // OCR often misreads one word, and almost never three in a row

// Takes out words that look like something else on the page. A word counts only when OCR read other
// letters in its place. Where OCR read nothing (pale or very thin text), we can't tell, so it stays.
export function removeMismatches(lines: Line[], seen: Word[]): { lines: Line[]; findings: Finding[] } {
  const findings: Finding[] = []
  const kept: Line[] = []
  for (const { page, words } of lines) {
    const checks = words.map((word) => compare(word, seen))
    const visible: Word[] = []
    for (let start = 0; start < words.length; ) {
      // The run goes on until a word that OCR did read. Short words prove nothing and don't end it.
      let end = start
      let misread = 0
      while (end < words.length && checks[end] !== 'read') if (checks[end++] === 'misread') misread++
      const run = words.slice(start, end)
      if (misread >= MIN_RUN) {
        const box = run.map((word) => word.box).reduce(union)
        findings.push({ page, box, wordCount: run.length, reason: 'OCR_MISMATCH', text: run.map((word) => word.text).join(' ') })
      } else visible.push(...run)
      if (end < words.length) visible.push(words[end]!)
      start = end + 1
    }
    if (visible.length) kept.push({ page, words: visible })
  }
  return { lines: kept, findings }
}

function compare({ text, box }: Word, seen: Word[]): 'read' | 'misread' | 'unknown' {
  const word = plain(text)
  const middle = (box[1] + box[3]) / 2
  const there = plain(
    seen
      .filter(({ box: other }) => other[0] < box[2] && other[2] > box[0] && other[1] < middle && other[3] > middle)
      .map((other) => other.text)
      .join(''),
  )
  if (word.length < 3 || !there) return 'unknown'
  // How many of the word's letter pairs did OCR see? Pairs forgive small mistakes such as "Node. js".
  const pairs = Array.from({ length: word.length - 1 }, (_, i) => word.slice(i, i + 2))
  return pairs.filter((pair) => there.includes(pair)).length / pairs.length >= 0.4 ? 'read' : 'misread'
}

// Letters and digits only, without accents
const plain = (text: string) => text.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '')
