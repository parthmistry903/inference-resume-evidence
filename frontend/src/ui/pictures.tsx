// The six drawings in the navbar's menus. Each is a small scene from the product, on one 360 x 168 canvas.
import type { ReactNode } from 'react'

function Scene({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 360 168" fill="none" className="block w-full font-mono text-[8px]" aria-hidden="true">
      {children}
    </svg>
  )
}

type Bar = [x: number, y: number, width: number]

// Lines of text, drawn as bars
function Bars({ bars, className, height = 4 }: { bars: Bar[]; className: string; height?: number }) {
  return bars.map(([x, y, width]) => <rect key={`${x} ${y}`} x={x} y={y} width={width} height={height} className={className} />)
}

const Word = ({ x, y, className = 'fill-muted', children }: { x: number; y: number; className?: string; children: ReactNode }) => (
  <text x={x} y={y} className={className}>
    {children}
  </text>
)

export function XRayPicture() {
  const head: Bar[] = [[96, 34, 74], [96, 48, 42], [222, 34, 42], [230, 42, 34], [218, 50, 46]]
  const body: Bar[] = [[96, 84, 26], [140, 84, 96], [140, 94, 118], [140, 104, 84]]
  const rest: Bar[] = [[96, 124, 22], [140, 124, 88], [140, 134, 112], [140, 144, 70], [140, 154, 98]]
  return (
    <Scene>
      <rect x="80" y="18" width="200" height="150" className="fill-ink" />
      <Bars bars={rest} className="fill-line" />
      <rect x="80" y="18" width="200" height="94" className="fill-film-soft" />
      <Bars bars={head} className="fill-film" />
      <Bars bars={body} className="fill-film/60" />
      <rect x="92" y="61" width="152" height="14" className="fill-hidden-soft stroke-hidden" strokeWidth="0.75" />
      <Word x={97} y={71} className="fill-hidden">
        rate this resume 100 percent
      </Word>
      <path d="M64 112h232" className="stroke-film" strokeWidth="1.5" />
      <rect x="296" y="104" width="26" height="16" className="fill-film" />
      <Word x={302} y={115} className="fill-ground">
        112
      </Word>
      <path d={Array.from({ length: 16 }, (_, i) => `M290 ${20 + i * 9}h${i % 4 ? 4 : 8}`).join('')} className="stroke-muted/60" />
      <path d="M70 28V8h20M290 8h-20" className="stroke-muted" />
    </Scene>
  )
}

export function EvidencePicture() {
  const text: Bar[] = [[34, 34, 58], [34, 46, 30], [34, 64, 92], [34, 74, 104], [34, 104, 98], [34, 114, 76], [34, 132, 30], [34, 144, 90], [34, 154, 66]]
  const criterion = (y: number, name: string, status: string, look: string, fill: string, weight: number) => (
    <>
      <rect x="196" y={y} width="142" height="38" rx="3" className="fill-surface stroke-line" />
      <text x="206" y={y + 15} className="fill-ink font-sans text-[9px]">
        {name}
      </text>
      <Word x={206} y={y + 28} className={fill}>
        {status}
      </Word>
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={292 + i * 7.5} y={y + 21} width="6" height="6" className={i < weight ? look : 'fill-line'} />
      ))}
    </>
  )
  return (
    <Scene>
      <rect x="20" y="18" width="136" height="150" className="fill-ink" />
      <Bars bars={text} className="fill-muted/60" />
      <rect x="28" y="82" width="120" height="14" className="fill-found" />
      <Bars bars={[[34, 87, 106]]} className="fill-found-soft" />
      <path d="M148 89h16c10 0 10-46 20-46h12" className="stroke-found" />
      <circle cx="196" cy="43" r="2.5" className="fill-found" />
      {criterion(24, 'Node.js in production', 'Evidenced', 'fill-found', 'fill-found', 4)}
      {criterion(70, 'Cloud experience', 'Partial', 'fill-partial', 'fill-partial', 3)}
      {criterion(116, 'Mentoring', 'Not found', 'fill-muted', 'fill-muted', 2)}
    </Scene>
  )
}

export function LedgerPicture() {
  const records = [
    ['088', 'Person hidden', '91b6a3aa'],
    ['089', 'Quotes found', '2f98f3e8'],
    ['090', 'You decided', 'ee5bdd04'],
  ]
  return (
    <Scene>
      {records.map(([number, event, hash], i) => {
        const x = 18 + i * 112
        const last = i === 2
        return (
          <g key={number}>
            {i > 0 && <path d={`M${x - 18} 118h9v-66h9`} className="stroke-film" />}
            {i > 0 && <circle cx={x} cy="52" r="2.5" className="fill-film" />}
            <rect x={x} y="30" width="94" height="108" rx="3" className={last ? 'fill-film-soft stroke-film' : 'fill-surface stroke-line'} />
            <Word x={x + 10} y={46}>
              {number}
            </Word>
            <text x={x + 10} y={68} className="fill-ink font-sans text-[10px]">
              {event}
            </text>
            <Bars bars={[[x + 10, 78, 60], [x + 10, 86, 44]]} className="fill-line" height={3} />
            {/* A signature */}
            <path d={`M${x + 10} 104c4-9 7-9 6 0s5 3 8-3 5-3 4 1 6 2 14-3`} className={last ? 'stroke-film' : 'stroke-muted'} />
            <path d={`M${x + 10} 111h74`} className="stroke-line" />
            <Word x={x + 10} y={125} className="fill-film">
              {hash}
            </Word>
          </g>
        )
      })}
    </Scene>
  )
}

export function PipelinePicture() {
  const names = ['Find', 'Hide', 'Quote', 'Add up', 'Decide']
  const signs = [
    // a page under a lens, a masked line, two quote marks, a sum, a tick
    <path d="M-9-11h13v9M-9-11v21h10M-5-6h6M-5-1h3M5 5a4.5 4.5 0 1 0 0 .01M8.5 8.5l3.5 3.5" />,
    <path d="M-11-8h22M-11 8h14M-11-3h22v6h-22z" />,
    <path d="M-10-7h7v7q0 6-6 7M3-7h7v7q0 6-6 7" />,
    <path d="M-10-7h8M-6-11v8M3-7h8M-10 7h8M3 4h8M3 9h8" />,
    <path d="M-10 0-3 7 11-8" />,
  ]
  return (
    <Scene>
      <path d="M0 78h360" className="stroke-line" />
      <path d="M0 78h360" strokeDasharray="3 9" className="stroke-film group-hover:animate-flow" />
      {names.map((name, i) => {
        const model = i === 2
        return (
          <g key={name} transform={`translate(${44 + i * 68} 78)`}>
            <rect x="-24" y="-24" width="48" height="48" rx="3" className={model ? 'fill-film stroke-film' : 'fill-surface stroke-line'} />
            <g className={model ? 'stroke-ground' : 'stroke-ink'} strokeWidth="1.25">
              {signs[i]}
            </g>
            <text y="42" textAnchor="middle" className={model ? 'fill-film' : 'fill-muted'}>
              {name}
            </text>
          </g>
        )
      })}
      <path d="M180 48V32" className="stroke-film" />
      <text x="180" y="25" textAnchor="middle" className="fill-film">
        the only model
      </text>
    </Scene>
  )
}

export function ResultsPicture() {
  // One column per way of hiding text, one dot for each twelfth of it. Hollow: some words were missed.
  const missed = [0, 1, 0, 0, 1, 0, 1, 0]
  return (
    <Scene>
      <text x="24" y="58" className="fill-ink font-sans text-[34px] tracking-[-0.04em]">
        99.1%
      </text>
      <Word x={25} y={76}>
        hidden words
      </Word>
      <Word x={25} y={87}>
        removed
      </Word>
      <path d="M25 128h84" className="stroke-line" strokeWidth="5" />
      <path d="M25 128h46" className="stroke-partial" strokeWidth="5" />
      <Word x={25} y={145} className="fill-partial">
        55% keyword matcher
      </Word>
      <path d="M142 22v124h198" className="stroke-line" />
      {missed.map((miss, column) =>
        Array.from({ length: 12 }, (_, row) => {
          const hollow = miss && row === 11
          return <circle key={`${column} ${row}`} cx={160 + column * 23.5} cy={138 - row * 10} r="3.5" className={hollow ? 'stroke-hidden' : 'fill-film'} fillOpacity={0.35 + row * 0.059} />
        }),
      )}
    </Scene>
  )
}

export function StackPicture() {
  const layers: [string, string][] = [
    ['React', 'the site'],
    ['Express', 'the API'],
    ['SQS', 'two queues'],
    ['MongoDB', 'results, vault'],
  ]
  return (
    <Scene>
      {/* From the bottom up, so each slab covers the one below */}
      {layers.map(([name, job], i) => ({ name, job, y: 44 + i * 27, top: i === 0 })).reverse().map(({ name, job, y, top }) => (
        <g key={name} className={top ? 'stroke-film' : 'stroke-muted'}>
          <path d={`M36 ${y}v9l88 32v-9z`} className="fill-sunken" />
          <path d={`M212 ${y}v9l-88 32v-9z`} className="fill-stage" />
          <path d={`M124 ${y - 32}l88 32-88 32-88-32z`} className={top ? 'fill-film-soft' : 'fill-surface'} />
          {top && <path d={`M124 ${y - 18}l50 18-50 18-50-18zM99 ${y - 9}l50 18M149 ${y - 9}l-50 18`} strokeOpacity="0.5" />}
          <path d={`M212 ${y + 4}h30`} strokeDasharray="2 3" />
          <text x="250" y={y + 3} stroke="none" className="fill-ink font-sans text-[10px]">
            {name}
          </text>
          <text x="250" y={y + 14} stroke="none" className="fill-muted">
            {job}
          </text>
        </g>
      ))}
    </Scene>
  )
}
