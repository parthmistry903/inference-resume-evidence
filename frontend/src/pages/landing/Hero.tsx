// The first screen: a real resume being X-rayed. One number, `scan`, decides everything that moves:
// how much of the film is uncovered, where the line is, and what the readout has counted so far.
import { animate, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { coverageOf } from '../../../../shared/rules.ts'
import { ButtonLink } from '../../ui/Button.tsx'
import { Icon } from '../../ui/Icon.tsx'
import { TwoTone } from '../../ui/TwoTone.tsx'
import { Film, maskedWords, Paper, sample } from './Sample.tsx'

const { height } = sample.view

export function Hero() {
  const [scan, setScan] = useState(0) // in points from the top of the page
  const sweep = useRef<{ stop: () => void }>(null)
  const still = useReducedMotion()

  useEffect(() => {
    if (still) return setScan(height)
    sweep.current = animate(0, height, { duration: 3.6, delay: 0.7, ease: [0.45, 0, 0.55, 1], onUpdate: setScan })
    return () => sweep.current?.stop()
  }, [still])

  function moveTo(place: number) {
    sweep.current?.stop()
    setScan(place)
  }

  return (
    <section data-tone="dark" className="rounded-b-curve bg-stage">
      <div className="page pt-28 pb-12 md:pt-36 lg:pb-18">
        <div className="grid items-end gap-x-12 gap-y-6 lg:grid-cols-[1fr_380px]">
          <TwoTone as="h1" className="text-hero" first="Every claim, quoted." second="Every decision, yours." />
          <div>
            <p className="max-w-[52ch] text-lead">
              Inference checks a stack of resumes against your criteria. It shows you the line behind each answer, and any text hidden from you.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-6">
              <ButtonLink to="/login">Open the demo</ButtonLink>
              <a href="#steps" className="label flex items-center gap-2 hover:text-film">
                See the five steps <Icon name="arrow" className="size-3.5" />
              </a>
            </div>
          </div>
        </div>

        <div className="mt-10 grid gap-2 lg:mt-14 xl:grid-cols-[1fr_380px]">
          <Scanner scan={scan} onMove={moveTo} />
          <Readout scan={scan} />
        </div>
      </div>
    </section>
  )
}

function Scanner({ scan, onMove }: { scan: number; onMove: (place: number) => void }) {
  const share = `${(100 * scan) / height}%`

  function follow(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse') return // a finger on the resume is scrolling the page
    const { top, height: shown } = event.currentTarget.getBoundingClientRect()
    onMove(((event.clientY - top) / shown) * height)
  }

  return (
    <div className="flex overflow-hidden rounded-panel border border-line bg-surface">
      <div className="relative min-w-0 flex-1 cursor-row-resize" onPointerMove={follow}>
        <Paper className="block w-full" />
        <div className="absolute inset-0" style={{ clipPath: `inset(0 0 calc(100% - ${share}) 0)` }}>
          <Film className="block w-full" />
        </div>
        <div className="absolute inset-x-0 h-0.5 -translate-y-1/2 bg-film" style={{ top: share }} />
      </div>
      {/* The ruler is a real slider, so the line also moves by keyboard and by touch */}
      <div className="relative w-11 shrink-0 border-l border-line text-line focus-within:outline-2 focus-within:outline-film">
        <div className="absolute inset-y-0 left-0 w-2.5 bg-[repeating-linear-gradient(currentColor_0_1px,transparent_1px_2.5%)]" />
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

function Readout({ scan }: { scan: number }) {
  const passed = ({ box }: { box: number[] }) => box[3]! <= scan
  const found = sample.results.filter(({ boxes }) => boxes.length > 0 && boxes.every((box) => passed({ box })))
  const masked = maskedWords.filter(passed).length
  const hidden = passed(sample.hidden)

  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-panel border border-line bg-line md:grid-cols-4 xl:grid-cols-1">
      <Cell name="Hidden words" value={hidden ? sample.hidden.wordCount : 0} colour={hidden ? 'bg-hidden-soft text-hidden' : 'bg-surface'}>
        {hidden ? 'In the colour of the banner' : 'None so far'}
      </Cell>
      <Cell name="Details masked" value={masked} colour="bg-surface">
        The model never learns who this is
      </Cell>
      <Cell name="Criteria with a quote" value={found.length} of={sample.criteria.length} colour={found.length ? 'bg-found-soft text-found' : 'bg-surface'}>
        Each one points to its line
      </Cell>
      {/* The same rules.ts that runs on the server */}
      <Cell name="Coverage" value={coverageOf(sample.criteria as never, found).percent} of="%" colour="bg-surface">
        The hidden line asked for 100
      </Cell>
    </dl>
  )
}

function Cell({ name, value, of, colour, children }: { name: string; value: number; of?: number | '%'; colour: string; children: ReactNode }) {
  return (
    <div className={`flex flex-col justify-between gap-2 p-4 transition-colors duration-350 xl:px-5 xl:py-3 ${colour}`}>
      <dt className="label">{name}</dt>
      <dd>
        <span className="text-[44px] leading-none tracking-[-0.04em] tabular-nums">
          {value}
          {of === '%' ? '%' : of && <span className="opacity-50">/{of}</span>}
        </span>
        <span className="mt-1 block text-small opacity-80">{children}</span>
      </dd>
    </div>
  )
}
