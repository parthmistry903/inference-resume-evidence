// The line from a row on the right to the edge of the page, where Resume.tsx draws the rest of it up to the quote.
// Both ends move while the page scrolls, so it measures them.
import { useLayoutEffect, useRef, useState } from 'react'
import type { Tone } from './claims.ts'

const colours = { found: 'text-found', partial: 'text-partial', hidden: 'text-hidden' }
const GAP = 32 // between the two columns; the line bends inside it
const ROW_INSET = 17 // from the edge of the column to the row: the padding of the panel, less what the row sticks out

export function QuoteLink({ id, tone, wait }: { id: string; tone: Tone; wait: boolean }) {
  const frame = useRef<SVGSVGElement>(null)
  const [ends, setEnds] = useState<{ from: number; to: number; x: number }>()

  useLayoutEffect(() => {
    const parent = frame.current!.parentElement!
    const [mark, row] = ['mark', 'claim'].map((kind) => parent.querySelector(`[data-${kind}="${CSS.escape(id)}"]`))
    if (!mark || !row) return
    function measure() {
      const [origin, quote, claim] = [parent, mark!, row!].map((element) => element.getBoundingClientRect()) as [DOMRect, DOMRect, DOMRect]
      setEnds({ from: quote.top + quote.height / 2 - origin.top, to: claim.top + 20 - origin.top, x: claim.left - origin.left })
    }
    measure()
    const resized = new ResizeObserver(measure)
    resized.observe(parent)
    addEventListener('scroll', measure, { passive: true })
    return () => {
      resized.disconnect()
      removeEventListener('scroll', measure)
    }
  }, [id])

  return (
    <svg ref={frame} aria-hidden="true" className={`pointer-events-none absolute inset-0 size-full overflow-visible max-lg:hidden ${colours[tone]}`}>
      {ends && (
        <>
          <path
            d={pathOf(ends)}
            pathLength={1}
            strokeDasharray={1}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            className="animate-draw"
            style={{ animationDelay: wait ? '1.4s' : undefined }}
          />
          <circle cx={ends.x} cy={ends.to} r="3.5" fill="currentColor" />
        </>
      )}
    </svg>
  )
}

// A bend between the two columns, and straight into the row
function pathOf({ from, to, x }: { from: number; to: number; x: number }) {
  const [column, middle] = [x - ROW_INSET, x - ROW_INSET - GAP / 2]
  return `M${column - GAP} ${from}C${middle} ${from} ${middle} ${to} ${column} ${to}H${x}`
}
