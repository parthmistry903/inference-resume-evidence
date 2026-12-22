// The five steps. Each one shows what it did to the resume at the top of the page.
import { useEffect, useState, type ReactNode } from 'react'
import { Label } from '../../ui/Label.tsx'
import { Rise } from '../../ui/Rise.tsx'
import { StatusChip } from '../../ui/StatusChip.tsx'
import { TwoTone } from '../../ui/TwoTone.tsx'
import { Film, sample } from './Sample.tsx'

const steps: { id: string; title: string; text: string; panel: ReactNode }[] = [
  {
    id: 'hidden-text',
    title: 'Find the hidden text',
    text: 'Every word is checked against the drawn page: its size, its colour, and whether a reader could see it at all.',
    panel: <Rules />,
  },
  {
    id: 'mask',
    title: 'Hide the person',
    text: 'Name, contact details, pronouns and graduation years become tags. The program that talks to the model has no login for the originals.',
    panel: <Film className="h-full w-full" />,
  },
  {
    id: 'quotes',
    title: 'Collect quotes',
    text: 'This is the one step for a model. It answers each criterion with a line from the resume, and a line that is not there word for word is thrown out.',
    panel: <Quotes />,
  },
  {
    id: 'coverage',
    title: 'Do the arithmetic',
    text: 'Weight times points, added up. The same evidence gives the same number each time, and you can check it by hand.',
    panel: <Sum />,
  },
  {
    id: 'decision',
    title: 'Leave the decision to you',
    text: 'Advance, clarify, hold or reject. Only a signed-in person can do it, and the click joins a signed chain of records.',
    panel: <Chain />,
  },
]

export function Steps() {
  const [active, setActive] = useState(0)

  // A link such as /#quotes opens that step
  useEffect(() => {
    const open = () => {
      const step = steps.findIndex(({ id }) => `#${id}` === location.hash)
      if (step >= 0) setActive(step)
    }
    open()
    addEventListener('hashchange', open)
    return () => removeEventListener('hashchange', open)
  }, [])

  return (
    <section id="steps" className="border-y border-line bg-surface">
      <div className="page py-18 lg:py-28">
        <Rise>
          <Label>How it works</Label>
          <TwoTone first="Five steps." second="A model works on one of them." />
        </Rise>
        {/* On a wide screen the open panel leaves its row and fills the right side */}
        <ol className="relative mt-10 border-t border-line lg:mt-14 lg:min-h-150 lg:pr-[58%]">
          {steps.map(({ id, title, text, panel }, i) => (
            <li key={id} id={id} className="scroll-mt-40 border-b border-line">
              <h3>
                <button type="button" aria-expanded={active === i} onClick={() => setActive(i)} className="group -mx-3 flex w-[calc(100%+1.5rem)] items-center gap-4 rounded-control px-3 py-4 text-left text-panel hover:bg-sunken">
                  <span className="grid size-7 shrink-0 place-items-center rounded-control border border-line font-mono text-small tabular-nums group-aria-expanded:border-ink group-aria-expanded:bg-ink group-aria-expanded:text-surface">{i + 1}</span>
                  <span className="flex-1">{title}</span>
                  {/* A plus that turns into a minus: its upright stroke folds away */}
                  <span className="relative size-4 text-muted transition-colors duration-180 group-hover:text-film" aria-hidden="true">
                    <span className="absolute inset-x-0 top-[7px] h-0.5 bg-current" />
                    <span className={`absolute inset-y-0 left-[7px] w-0.5 bg-current transition-transform duration-320 ease-out ${active === i ? 'scale-y-0' : ''}`} />
                  </span>
                </button>
              </h3>
              <div inert={active !== i} className={`grid transition-[grid-template-rows] duration-320 ease-out ${active === i ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                <p className="min-h-0 overflow-hidden pl-11 text-muted">
                  <span className="block max-w-[48ch] pb-5">{text}</span>
                </p>
              </div>
              {active === i && (
                <div className="mb-5 animate-rise overflow-hidden rounded-panel border border-line bg-ground lg:absolute lg:inset-y-0 lg:right-0 lg:mt-8 lg:mb-0 lg:w-[54%]">{panel}</div>
              )}
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

function Frame({ title, children, note }: { title: string; children: ReactNode; note: string }) {
  return (
    <div className="flex h-full flex-col p-4 sm:p-6">
      <h4 className="label text-muted">{title}</h4>
      <div className="flex flex-1 flex-col justify-center py-5">{children}</div>
      <p className="text-small text-muted">{note}</p>
    </div>
  )
}

function Rules() {
  const rules = ['Too small to read', 'Same colour as its background', 'Nothing of it was drawn', 'Almost no ink on the page', 'Outside the page', 'Other text printed over it', 'Drawn as different letters']
  return (
    <Frame title="Seven ways to hide a word" note="The limits were set on test resumes, then measured on new ones.">
      <ul>
        {rules.map((rule, i) => (
          <li key={rule} className={`flex justify-between gap-4 border-b border-line py-3.5 last:border-0 ${i === 1 ? '-mx-3 rounded-control border-0 bg-hidden-soft px-3 text-hidden' : ''}`}>
            {rule}
            {i === 1 && <span className="shrink-0 font-mono text-small">{sample.hidden.wordCount} words here</span>}
          </li>
        ))}
      </ul>
    </Frame>
  )
}

function Quotes() {
  return (
    <Frame title="Evidence for a backend engineer" note="No model key was set for this resume, so the built-in keyword matcher did this step.">
      <ul>
        {sample.criteria.map(({ id, label }) => {
          const { status, quote } = sample.results.find(({ criterionId }) => criterionId === id)!
          return (
            <li key={id} className="border-b border-line py-2.5 last:border-0">
              <div className="flex items-center justify-between gap-4">
                {label}
                <StatusChip status={status} />
              </div>
              {quote && <q className="mt-1 block font-mono text-small text-muted">{quote}</q>}
            </li>
          )
        })}
      </ul>
    </Frame>
  )
}

function Sum() {
  const points = { EVIDENCED: 1, PARTIAL: 0.5, NOT_FOUND: 0 }
  const rows = sample.criteria.map(({ id, label, weight }) => ({ label, weight, points: points[sample.results.find(({ criterionId }) => criterionId === id)!.status] }))
  const earned = rows.reduce((sum, row) => sum + row.weight * row.points, 0)
  const total = rows.reduce((sum, row) => sum + row.weight, 0)
  return (
    <Frame title="Weight × points" note="Evidenced counts 1, partial counts a half, not found counts 0.">
      <table className="w-full tabular-nums">
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-b border-line">
              <th scope="row" className="py-2 text-left font-normal">
                {row.label}
              </th>
              <td className="text-right text-muted">
                {row.weight} × {row.points}
              </td>
              <td className="w-14 text-right">{row.weight * row.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-5 flex items-baseline justify-between">
        <span className="text-muted tabular-nums">
          {earned} of {total}
        </span>
        <span className="text-number">{sample.percent}%</span>
      </p>
    </Frame>
  )
}

const events: Record<string, string> = {
  INGESTED: 'File received',
  SANITIZED: 'Hidden text removed',
  MASKED: 'Person hidden',
  EXTRACTED: 'Quotes collected',
  RUBRIC_EVALUATED: 'Coverage calculated',
}

function Chain() {
  return (
    <Frame title="The records of this resume" note="Each code is made from the record and the code before it. Change one record and every later one stops matching.">
      <ol className="relative">
        <span className="absolute top-5 bottom-5 left-[5px] w-px bg-line" aria-hidden="true" />
        {sample.ledger.map(({ seq, event, hash }) => (
          <li key={seq} className="relative flex items-center gap-4 py-2.5">
            <span className="size-[11px] shrink-0 bg-ink" aria-hidden="true" />
            <span className="flex-1">{events[event]}</span>
            <span className="font-mono text-small text-muted">{hash}</span>
          </li>
        ))}
        <li className="relative flex items-center gap-4 py-2.5">
          <span className="size-[11px] shrink-0 border border-film bg-ground" aria-hidden="true" />
          <span className="flex-1 text-film">Your decision</span>
          <span className="text-small text-muted">waiting</span>
        </li>
      </ol>
    </Frame>
  )
}
