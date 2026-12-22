// One generated resume, drawn twice: as people see it, and as the parser saved it.
// We designed this resume for the page. sample.json and sample.png are what the pipeline saved after a normal upload.
import { memo } from 'react'
import type { Criterion, LedgerRecord, Result, Word } from '../../../../shared/types.ts'
import { Film, isMasked, type Box } from '../../ui/Film.tsx'
import image from './sample.png'
import data from './sample.json'

type Sample = {
  view: { width: number; height: number } // in points, like every box
  words: Word[] // masked
  hidden: Word & { wordCount: number }
  criteria: Omit<Criterion, 'description'>[]
  results: (Pick<Result, 'criterionId' | 'status' | 'quote'> & { boxes: Box[] })[]
  percent: number
  ledger: { seq: number; event: LedgerRecord['event']; hash: string }[]
}
export const sample = data as unknown as Sample

const { width, height } = sample.view
export const maskedWords = sample.words.filter(({ text }) => isMasked(text))
const lines = Object.values(Object.groupBy(sample.words, ({ box }) => box[1])) as Word[][]
const quotes = sample.results.flatMap(({ status, boxes }) => boxes.map(([x0, y0, x1, y1]) => ({ box: [x0 - 4, y0 - 3, x1 + 4, y1 + 3] as Box, partial: status === 'PARTIAL' })))

type Look = { crop?: string; className?: string }

export function SamplePaper({ crop = `0 0 ${width} ${height}`, className }: Look) {
  return (
    <svg viewBox={crop} className={className} role="img" aria-label="The resume as a person sees it">
      <image href={image} width={width} height={height} />
    </svg>
  )
}

// memo: the scan moves 60 times a second, this never changes.
export const SampleFilm = memo(function SampleFilm({ crop = `0 0 ${width} ${height}`, className }: Look) {
  return <Film crop={crop} className={className} lines={lines} quotes={quotes} hidden={[sample.hidden]} label="The same resume as the parser sees it, with one hidden line" />
})
