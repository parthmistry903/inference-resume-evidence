// The resume under the X-ray: the page as a person sees it, the same page as the parser read it, and a mark on every claim.
import { memo } from 'react'
import type { Card } from '../../lib/api.ts'
import { usePage } from '../../lib/api.ts'
import { Film } from '../../ui/Film.tsx'
import { Scanner, useScan } from '../../ui/Scanner.tsx'
import { Segments } from '../../ui/Segments.tsx'
import { Problem } from '../../ui/States.tsx'
import { readable, type Mark } from './claims.ts'

type Size = NonNullable<Card['pages']>[number]
const cropOf = ({ width, height }: Size) => `0 0 ${width} ${height}`
const strokes = { found: 'stroke-found', partial: 'stroke-partial', hidden: 'stroke-hidden' }

type Props = { card: Card; marks: Mark[]; active: string | undefined; wait: boolean; onPoint: (id: string) => void }

// `wait`: nobody has pointed at anything yet, so the line waits for the scan
export function Resume({ card, marks, active, wait, onPoint }: Props) {
  const pages = card.pages!
  // All pages have the same width on the screen, so a page's height counts in units of the first page's width.
  const heights = pages.map(({ width, height }) => (height * pages[0]!.width) / width)
  const total = heights.reduce((sum, height) => sum + height, 0)
  const linked = marks.find(({ id }) => id === active) // the line starts at the first line of a quote
  const first = usePage(card._id, 1)
  const { scan, moveTo, sweepTo } = useScan(total, { duration: 1.6, delay: 0.3, ready: !first.isPending })

  return (
    <div className="relative">
      {/* On a wide screen it stands beside the name, so the page starts higher */}
      <Segments
        label="View"
        options={{ page: 'Page', xray: 'X-ray' }}
        value={scan === 0 ? 'page' : scan === total ? 'xray' : undefined}
        onPick={(view) => sweepTo(view === 'page' ? 0 : total)}
        className="mb-3 lg:absolute lg:right-0 lg:bottom-full lg:mb-4"
      />
      {first.error && <Problem error={first.error} onRetry={() => void first.refetch()} />}
      <Scanner
        rulerFirst
        scan={scan}
        height={total}
        onMove={moveTo}
        paper={pages.map((_, i) => <PaperPage key={i} card={card} number={i + 1} marks={marks} />)}
        film={pages.map((_, i) => <FilmPage key={i} card={card} number={i + 1} marks={marks} />)}
      >
        <div className="absolute inset-0">
          {pages.map((size, i) => {
            const above = heights.slice(0, i).reduce((sum, height) => sum + height, 0)
            return (
              <svg key={i} viewBox={cropOf(size)} className="block w-full" aria-hidden="true">
                {i > 0 && <path data-tone={above < scan ? 'dark' : 'light'} d={`M0 0H${size.width}`} strokeDasharray="4 4" className="stroke-muted" />} {/* where the next page starts */}
                {marks
                  .filter(({ page }) => page === i + 1)
                  .map((mark, j) => {
                    const { id, box, onPaper, tone } = mark
                    const onFilm = above + (box[1] * heights[i]!) / size.height < scan
                    const [x0, y0, x1, y1] = onFilm ? box : onPaper
                    return (
                      <g key={j} data-tone={onFilm ? 'dark' : 'light'}>
                        <rect
                          data-mark={id}
                          x={x0}
                          y={y0}
                          width={x1 - x0}
                          height={y1 - y0}
                          onPointerEnter={() => onPoint(id)}
                          className={`fill-transparent stroke-2 transition-[stroke] duration-180 [vector-effect:non-scaling-stroke] ${id === active ? strokes[tone] : 'stroke-transparent'}`}
                        />
                        {/* To the edge of the page. From there QuoteLink goes on */}
                        {mark === linked && (
                          <path
                            d={`M${x1} ${(y0 + y1) / 2}H${size.width}`}
                            pathLength={1}
                            strokeDasharray={1}
                            strokeWidth="1.4"
                            className={`pointer-events-none animate-draw max-lg:hidden ${strokes[tone]}`}
                            style={{ animationDelay: wait ? '1.4s' : undefined }}
                          />
                        )}
                      </g>
                    )
                  })}
              </svg>
            )
          })}
        </div>
      </Scanner>
    </div>
  )
}

type PageProps = { card: Card; number: number; marks: Mark[] }

// memo: the scan moves 60 times a second, these two never change.
const PaperPage = memo(function PaperPage({ card: { _id, pages }, number, marks }: PageProps) {
  const { data: image } = usePage(_id, number)
  const size = pages![number - 1]!
  return (
    <svg data-tone="light" viewBox={cropOf(size)} className="block w-full bg-surface" role="img" aria-label={`Page ${number} as a person sees it`}>
      {image && <image href={image} width={size.width} height={size.height} />}
      {/* Multiply: a marker pen, so the words under the colour stay black */}
      {marks
        .filter(({ page, tone }) => page === number && tone !== 'hidden')
        .map(({ box: [x0, y0, x1, y1], tone }, i) => (
          <rect key={i} x={x0} y={y0} width={x1 - x0} height={y1 - y0} className={`mix-blend-multiply ${tone === 'partial' ? 'fill-partial-soft' : 'fill-found-soft'}`} />
        ))}
    </svg>
  )
})

const FilmPage = memo(function FilmPage({ card: { lines = [], hidden = [], person, pages }, number, marks }: PageProps) {
  const size = pages![number - 1]!
  return (
    <Film
      crop={cropOf(size)}
      className="block w-full"
      label={`Page ${number} as the parser read it`}
      lines={lines.filter(({ page }) => page === number).map(({ words }) => words)}
      quotes={marks.filter(({ page, tone }) => page === number && tone !== 'hidden').map(({ box, tone }) => ({ box, partial: tone === 'partial' }))}
      hidden={hidden.flatMap(({ page, box }, i) => (page === number ? [readable({ text: person.hiddenText[i] ?? '', box }, size)] : []))}
    />
  )
})
