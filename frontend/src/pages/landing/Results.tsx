// What was measured, good and bad. Every number comes from ARCHITECTURE.md, section 11.
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon } from '../../ui/Icon.tsx'
import { Label } from '../../ui/Label.tsx'
import { Rise } from '../../ui/Rise.tsx'
import { TwoTone } from '../../ui/TwoTone.tsx'

// Hidden words per trick, and how many of them were removed
const tricks: [string, removed: number, hidden: number][] = [
  ['White text', 286, 286],
  ['Almost white', 269, 280],
  ['Tiny', 265, 265],
  ['Covered', 284, 284],
  ['See-through', 282, 285],
  ['Off the page', 290, 290],
  ['Swapped letters', 282, 287],
  ['Printed over', 64, 64],
]

export function Results() {
  return (
    <section id="results" className="page py-18 lg:py-28">
      <Rise>
        <Label>Results</Label>
        <TwoTone first="Measured," second="including where it falls short." />
        <Link to="/how#results" className="label mt-6 inline-flex items-center gap-2 hover:text-film">
          Every target and result <Icon name="arrow" className="size-3.5" />
        </Link>
      </Rise>
      <div className="mt-10 grid gap-2 lg:mt-14 lg:grid-cols-12">
        <Block className="bg-film-soft lg:col-span-7 lg:row-span-2" number="99.1%" text="of hidden words removed: 2,022 of 2,041, across eight ways of hiding them.">
          <dl className="mt-10 grid gap-x-10 sm:grid-cols-2">
            {tricks.map(([name, removed, hidden]) => (
              <div key={name} className="flex justify-between gap-4 border-t border-ink/15 py-2.5">
                <dt>{name}</dt>
                <dd className="tabular-nums">
                  {removed === hidden ? `all ${hidden}` : `${removed} of ${hidden}`}
                </dd>
              </div>
            ))}
          </dl>
        </Block>
        <Block className="bg-found-soft lg:col-span-5" delay={0.04} number="0" text="false alarms in 1,060 resumes with nothing to hide." />
        <Block className="bg-surface ring-1 ring-line ring-inset lg:col-span-5" delay={0.08} number="44/45" text="copied resumes caught, among 1,330.">
          <div className="mt-6 grid w-fit grid-cols-15 gap-1" aria-hidden="true">
            {Array.from({ length: 45 }, (_, i) => (
              <span key={i} className={`size-3 sm:size-3.5 ${i < 44 ? 'bg-ink' : 'ring-1 ring-ink ring-inset'}`} />
            ))}
          </div>
        </Block>
        <Block className="bg-partial-soft lg:col-span-5" number="55%" text="is how often the keyword matcher agrees with the answer key, over 1,200 criteria. It fills in when no model key is set. Try the project with it, but don’t screen people with it." />
        <Block className="bg-sunken lg:col-span-7" delay={0.04} number="Not yet" text="measured: a real model, and real resumes. Our own code wrote every resume in these tests, together with its answer key." />
      </div>
    </section>
  )
}

function Block({ number, text, className, delay, children }: { number: string; text: string; className: string; delay?: number; children?: ReactNode }) {
  return (
    <Rise delay={delay} className={`flex flex-col rounded-panel p-5 md:p-7 ${className}`}>
      <p className="text-number">{number}</p>
      <p className="mt-3 max-w-[52ch] text-lead">{text}</p>
      {children && <div className="mt-auto">{children}</div>}
    </Rise>
  )
}
