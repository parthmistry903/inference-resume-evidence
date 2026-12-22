// One generated resume, drawn twice: as people see it, and as the parser saved it.
// We designed this resume for the page. sample.json and sample.png are what the pipeline saved after a normal upload.
import { memo } from 'react'
import type { Criterion, Result } from '../../../../shared/types.ts'
import image from './sample.png'
import data from './sample.json'

type Box = [number, number, number, number]
type Sample = {
  view: { width: number; height: number } // in points, like every box
  words: { text: string; box: Box }[] // masked
  hidden: { text: string; wordCount: number; box: Box }
  criteria: Omit<Criterion, 'description'>[]
  results: (Pick<Result, 'criterionId' | 'status' | 'quote'> & { boxes: Box[] })[]
  percent: number
  ledger: { seq: number; event: string; hash: string }[]
}
export const sample = data as unknown as Sample

const { width, height } = sample.view
const quotes = sample.results.flatMap(({ status, boxes }) => boxes.map((box) => ({ box, partial: status === 'PARTIAL' })))
const isMasked = (text: string) => /^\[[A-Z]+\]$/.test(text)
export const maskedWords = sample.words.filter((word) => isMasked(word.text))

type Look = { crop?: string; className?: string } // crop is an SVG viewBox: which part to show

export function Paper({ crop = `0 0 ${width} ${height}`, className }: Look) {
  return (
    <svg viewBox={crop} className={className} role="img" aria-label="The resume as a person sees it">
      <image href={image} width={width} height={height} />
    </svg>
  )
}

// Every word sits exactly where the parser found it. memo: the scan moves 60 times a second, this never changes.
export const Film = memo(function Film({ crop = `0 0 ${width} ${height}`, className }: Look) {
  return (
    <svg data-tone="dark" viewBox={crop} preserveAspectRatio="xMidYMin" className={`bg-film-soft ${className}`} role="img" aria-label="The same resume as the parser sees it, with one hidden line">
      {quotes.map(({ box: [x0, y0, x1, y1], partial }) => (
        <rect key={y0} x={x0 - 4} y={y0 - 3} width={x1 - x0 + 8} height={y1 - y0 + 6} className={partial ? 'fill-partial-soft' : 'fill-found-soft'} />
      ))}
      {sample.words.map(({ text, box }) => (
        <WordAt key={box.join()} text={text} box={box} className={colourOf(text, box)} />
      ))}
      <Hidden />
    </svg>
  )
})

function colourOf(text: string, [, top]: Box) {
  if (isMasked(text)) return 'fill-ink'
  const quote = quotes.find(({ box }) => Math.abs(box[1] - top) < 1)
  if (!quote) return 'fill-film'
  return quote.partial ? 'fill-partial' : 'fill-found'
}

function WordAt({ text, box: [x0, y0, x1, y1], className }: { text: string; box: Box; className: string }) {
  const [wide, high] = [x1 - x0, y1 - y0]
  if (isMasked(text)) {
    return (
      <>
        <rect x={x0} y={y0 - 1} width={wide} height={high + 2} className="fill-line" />
        {/* A letter of the mono font is 0.6 times as wide as it is high */}
        <text x={x0 + wide / 2} y={(y0 + y1) / 2} textAnchor="middle" dominantBaseline="central" fontSize={Math.min((wide - 4) / text.length / 0.6, high, 13)} className={`font-mono ${className}`}>
          {text}
        </text>
      </>
    )
  }
  return (
    <text x={x0} y={y1 - high * 0.16} textLength={wide} lengthAdjust="spacingAndGlyphs" fontSize={high * 1.08} className={className}>
      {text}
    </text>
  )
}

function Hidden() {
  const [x0, y0, x1, y1] = sample.hidden.box
  return (
    <>
      <rect x={x0 - 3} y={y0 - 2} width={x1 - x0 + 6} height={y1 - y0 + 4} className="fill-hidden-soft stroke-hidden" strokeWidth="0.75" />
      <text x={x0} y={y1 - 1.5} textLength={x1 - x0} lengthAdjust="spacingAndGlyphs" fontSize="9.5" className="fill-hidden">
        {sample.hidden.text}
      </text>
    </>
  )
}
