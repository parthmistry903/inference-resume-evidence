// What the resume shows and what it does not: three numbers, then the hidden text and every criterion with its quote.
// Pointing at a row draws a line to its place on the page. Pressing it goes there.
import type { ReactNode } from 'react'
import type { Card } from '../../lib/api.ts'
import { hiddenReasons } from '../../lib/format.ts'
import { CountUp } from '../../ui/CountUp.tsx'
import { Panel } from '../../ui/Panel.tsx'
import { StatusChip } from '../../ui/StatusChip.tsx'
import { Weight } from '../../ui/Weight.tsx'
import { hiddenId } from './claims.ts'

type Props = { card: Card; active: string | undefined; onPoint: (id: string) => void; onShow: (id: string) => void }

export function Claims({ card, active, onPoint, onShow }: Props) {
  const { criteria = [], results = [], hidden = [], person, rubricVersion, job, decision, status } = card
  const row = (id: string) => ({ id, active: id === active, onPoint, onShow })
  return (
    <div className="grid gap-2">
      <Numbers card={card} className="max-lg:hidden" />
      <Panel title="Evidence" side={<span className="font-mono text-label text-muted">Rubric v{rubricVersion}</span>}>
        {rubricVersion! < job.rubricVersion && (
          <p className="mb-4 rounded-control bg-sunken p-3 text-small">
            {status === 'DECIDED' && decision ? `Decided on rubric v${decision.rubricVersion}.` : `Read with rubric v${rubricVersion}.`} The job now uses v{job.rubricVersion}. These numbers stay as they were.
          </p>
        )}
        <ul className="-mx-3 -mt-2">
          {hidden.map(({ reason }, i) => (
            <Row key={i} {...row(hiddenId(i))} hidden>
              <span className="flex items-start justify-between gap-3">
                <span className="font-medium">{hiddenReasons[reason]}</span>
                <span className="text-small">Removed</span>
              </span>
              <q className="mt-0.5 block font-mono text-small wrap-anywhere">{person.hiddenText[i]}</q>
            </Row>
          ))}
          {criteria.map(({ id, label, weight, required }) => {
            const { status, quote, value, note } = results.find(({ criterionId }) => criterionId === id)!
            return (
              <Row key={id} {...row(id)} still={!quote}>
                <span className="flex items-start justify-between gap-3">
                  <span className="font-medium">
                    {label}
                    {required && <span className="ml-2 inline-block rounded-control border border-line px-1.5 text-small font-normal whitespace-nowrap text-muted">Must have</span>}
                  </span>
                  <StatusChip status={status} />
                </span>
                <span className="mt-0.5 flex items-start justify-between gap-3 text-small text-muted">
                  <span className="min-w-0 wrap-anywhere">
                    {value && <span className="mr-2 text-ink">{value}</span>}
                    {quote ? <q className="font-mono">{quote}</q> : (note ?? 'No line in the resume shows this')}
                  </span>
                  <span className="mt-1 origin-right scale-75">
                    <Weight weight={weight} />
                  </span>
                </span>
              </Row>
            )
          })}
        </ul>
        {card.extractedBy === 'offline' && (
          <p className="mt-3 border-t border-line pt-3 text-small text-muted">
            <span className="text-ink">Read offline, by the keyword matcher.</span> {card.nameFound ? 'No model key is set.' : 'No name was found to hide, so this resume never goes to a model.'} The matcher misses evidence that uses other words than the criterion.
          </p>
        )}
      </Panel>
    </div>
  )
}

type RowProps = { id: string; active: boolean; hidden?: boolean; still?: boolean; children: ReactNode; onPoint: (id: string) => void; onShow: (id: string) => void }

// `still`: there is no place on the page to go to
function Row({ id, active, hidden, still, children, onPoint, onShow }: RowProps) {
  const look = 'block w-full rounded-control px-3 py-2 text-left'
  if (still) return <li className={look}>{children}</li>
  return (
    <li className={hidden ? 'pb-1' : ''}>
      <button
        type="button"
        data-claim={id}
        onPointerEnter={() => onPoint(id)}
        onFocus={() => onPoint(id)}
        onClick={() => onShow(id)}
        className={`${look} ${hidden ? 'bg-hidden-soft text-hidden' : active ? 'bg-sunken' : ''}`}
      >
        {children}
      </button>
    </li>
  )
}

// On a narrow screen this stands above the two tabs, so it is there twice and one of the two is hidden.
export function Numbers({ card: { hidden = [], coverage }, className }: { card: Card; className: string }) {
  const words = hidden.reduce((sum, { wordCount }) => sum + wordCount, 0)
  const { percent, requiredMet, requiredTotal } = coverage!
  const missing = requiredTotal - requiredMet
  return (
    <dl className={`grid grid-cols-3 gap-px overflow-hidden rounded-panel border border-line bg-line ${className}`}>
      <Cell name="Hidden words" note={words ? 'Taken out' : 'None found'} className={words ? 'bg-hidden-soft text-hidden' : 'bg-surface'}>
        <CountUp to={words} />
      </Cell>
      <Cell name="Must-haves" note={missing ? `${missing} still missing` : requiredTotal ? 'All evidenced' : 'None set'} className="bg-surface">
        <CountUp to={requiredMet} />
        <span className="text-muted">/{requiredTotal}</span>
      </Cell>
      <Cell name="Coverage" note="By weight" className="bg-surface">
        <CountUp to={percent} />%
      </Cell>
    </dl>
  )
}

function Cell({ name, note, className, children }: { name: string; note: string; className: string; children: ReactNode }) {
  return (
    <div className={`p-3 md:px-5 md:py-4 ${className}`}>
      <dt className="label">{name}</dt>
      <dd>
        <span className="mt-2 block text-[40px] leading-none tracking-[-0.04em]">{children}</span>
        <span className="mt-1.5 block text-small">{note}</span>
      </dd>
    </div>
  )
}
