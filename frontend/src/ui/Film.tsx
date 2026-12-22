// One page as the parser sees it: every word in its place, personal details as tags, quotes marked, hidden text in pink.
// The landing page and the Evidence screen both use this drawing.
import type { Word } from '../../../shared/types.ts'

export type Box = Word['box']
export type Quote = { box: Box; partial: boolean }
type Props = {
  crop: string // an SVG viewBox: which part of the page to show
  lines: Word[][] // masked
  quotes: Quote[]
  hidden: Word[]
  label: string
  className?: string
}

export const isMasked = (text: string) => /^\[[A-Z]+\]$/.test(text)

export function Film({ crop, lines, quotes, hidden, label, className = '' }: Props) {
  const colourOf = ([x0, y0, x1, y1]: Box) => {
    const [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2]
    const quote = quotes.find(({ box }) => x > box[0] && x < box[2] && y > box[1] && y < box[3])
    if (!quote) return 'fill-film'
    return quote.partial ? 'fill-partial' : 'fill-found'
  }
  return (
    <svg data-tone="dark" viewBox={crop} preserveAspectRatio="xMidYMin" className={`bg-film-soft ${className}`} role="img" aria-label={label}>
      {quotes.map(({ box: [x0, y0, x1, y1], partial }, i) => (
        <rect key={i} x={x0} y={y0} width={x1 - x0} height={y1 - y0} className={partial ? 'fill-partial-soft' : 'fill-found-soft'} />
      ))}
      {lines.map((words, i) => {
        const size = sizeOf(words)
        return words.map(({ text, box }, j) => (isMasked(text) ? <Tag key={`${i} ${j}`} text={text} box={box} /> : <Text key={`${i} ${j}`} text={text} box={box} size={size} className={colourOf(box)} />))
      })}
      {hidden.map(({ text, box }, i) => (
        <g key={i}>
          <rect x={box[0] - 3} y={box[1] - 2} width={box[2] - box[0] + 6} height={box[3] - box[1] + 4} className="fill-hidden-soft stroke-hidden" strokeWidth="0.75" />
          <Text text={text} box={box} size={sizeOf([{ text, box }])} className="fill-hidden" />
        </g>
      ))}
    </svg>
  )
}

// The height of a box depends on the font of the PDF, so the size of the letters comes from the width of the line.
function sizeOf(words: Word[]) {
  const visible = words.filter(({ text }) => !isMasked(text))
  const wide = visible.reduce((sum, { box }) => sum + box[2] - box[0], 0)
  const letters = visible.reduce((sum, { text }) => sum + widthOf(text), 0)
  return Math.min(wide / letters, ...visible.map(({ box }) => (box[3] - box[1]) * 1.08))
}

// About how wide our own font sets a text at size 1
const widthOf = (text: string) => [...text].reduce((sum, letter) => sum + (/[iljtfrI.,:'|]/.test(letter) ? 0.3 : /[\p{Lu}mw]/u.test(letter) ? 0.7 : 0.54), 0)

function Text({ text, box: [x0, y0, x1, y1], size, className }: Word & { size: number; className: string }) {
  return (
    <text x={x0} y={(y0 + y1) / 2 + size * 0.34} textLength={text.length > 1 ? x1 - x0 : undefined} lengthAdjust="spacingAndGlyphs" fontSize={size} className={className}>
      {text}
    </text>
  )
}

function Tag({ text, box: [x0, y0, x1, y1] }: Word) {
  const [wide, high] = [x1 - x0, y1 - y0]
  return (
    <>
      <rect x={x0} y={y0 - 1} width={wide} height={high + 2} className="fill-line" />
      {/* A letter of the mono font is 0.6 times as wide as it is high */}
      <text x={x0 + wide / 2} y={(y0 + y1) / 2} textAnchor="middle" dominantBaseline="central" fontSize={Math.min((wide - 4) / text.length / 0.6, high, 13)} className="fill-ink font-mono">
        {text}
      </text>
    </>
  )
}
