// The X-ray: paper above which film is uncovered down to a line. `scan` is the place of the line, in points from the top.
import { animate, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'

const curve = [0.45, 0, 0.55, 1] as const

// Sweeps down once when `ready`. After that the line goes where it is told: at once, or in a sweep.
export function useScan(height: number, { duration, delay, ready = true }: { duration: number; delay: number; ready?: boolean }) {
  const [scan, setScan] = useState(0)
  const running = useRef<{ stop: () => void }>(null)
  const still = useReducedMotion()

  useEffect(() => {
    if (!ready) return
    if (still) return setScan(height)
    running.current = animate(0, height, { duration, delay, ease: curve, onUpdate: setScan })
    return () => running.current?.stop()
  }, [height, duration, delay, ready, still])

  function moveTo(place: number) {
    running.current?.stop()
    setScan(place)
  }
  function sweepTo(place: number) {
    running.current?.stop()
    if (still) setScan(place)
    else running.current = animate(scan, place, { duration: 0.6, ease: curve, onUpdate: setScan })
  }
  return { scan, moveTo, sweepTo }
}

type Props = {
  scan: number
  height: number
  onMove: (place: number) => void
  paper: ReactNode
  film: ReactNode
  follow?: boolean // the line follows the mouse
  rulerFirst?: boolean // the ruler stands on the left, not on the right
  children?: ReactNode // lies on top of both
}

export function Scanner({ scan, height, onMove, paper, film, follow, rulerFirst, children }: Props) {
  const share = `${(100 * scan) / height}%`

  function followMouse(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse') return // a finger on the resume is scrolling the page
    const { top, height: shown } = event.currentTarget.getBoundingClientRect()
    onMove(((event.clientY - top) / shown) * height)
  }

  return (
    <div className={`flex overflow-hidden rounded-panel border border-line bg-surface ${rulerFirst ? 'flex-row-reverse' : ''}`}>
      <div className={`relative min-w-0 flex-1 ${follow ? 'cursor-row-resize' : ''}`} onPointerMove={follow ? followMouse : undefined}>
        {paper}
        <div className="absolute inset-0" style={{ clipPath: `inset(0 0 calc(100% - ${share}) 0)` }}>
          {film}
        </div>
        <div className="pointer-events-none absolute inset-x-0 h-0.5 -translate-y-1/2 bg-film" style={{ top: share }} />
        {children}
      </div>
      {/* The ruler is a real slider, so the line also moves by keyboard and by touch */}
      <div className={`relative w-11 shrink-0 border-line text-line focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-film ${rulerFirst ? 'border-r max-md:w-8' : 'border-l'}`}>
        <div className={`absolute inset-y-0 w-2.5 bg-[repeating-linear-gradient(currentColor_0_1px,transparent_1px_2.5%)] ${rulerFirst ? 'right-0' : 'left-0'}`} />
        <div className="absolute right-0 left-0 grid h-6 -translate-y-1/2 place-items-center bg-film font-mono text-label text-ground tabular-nums" style={{ top: `clamp(12px, ${share}, 100% - 12px)` }}>
          {Math.round(scan)}
        </div>
        <input
          type="range"
          aria-label="Move the scan line"
          min={0}
          max={height}
          step={1}
          value={scan}
          onChange={(event) => onMove(event.target.valueAsNumber)}
          className="absolute inset-0 size-full cursor-row-resize touch-none opacity-0 [writing-mode:vertical-lr]"
        />
      </div>
    </div>
  )
}
