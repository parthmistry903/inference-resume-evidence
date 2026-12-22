// Every target we set, and what was measured. The numbers come from ARCHITECTURE.md, section 11.
import { Label } from '../../ui/Label.tsx'
import { Rise } from '../../ui/Rise.tsx'
import { TwoTone } from '../../ui/TwoTone.tsx'

type State = 'met' | 'missing' | 'info'
const chips: Record<State, [string, string]> = {
  met: ['Met', 'bg-found-soft text-found'],
  missing: ['Not measured', 'bg-partial-soft text-partial'],
  info: ['No target', 'bg-sunken text-muted'],
}

const targets: { what: string; target: string; result: string; sample: string; state: State }[] = [
  { what: 'Hidden words found', target: 'at least 98%', result: '99.1%', sample: '2,022 of 2,041 words, in 240 files', state: 'met' },
  { what: 'Normal words taken for hidden', target: 'at most 0.1%', result: '0', sample: 'of 187,363 words, in 1,060 files', state: 'met' },
  { what: 'Copied resumes found', target: 'at least 85%', result: '97.8%', sample: '44 of 45, among 1,330 resumes', state: 'met' },
  { what: 'Resumes wrongly called a copy', target: 'at most 1%', result: '0', sample: 'of 1,330', state: 'met' },
  { what: 'Names and contact details left after masking', target: 'none', result: '0', sample: 'in 1,330 files', state: 'met' },
  { what: 'From arrival to evidence, slowest 5% left out', target: 'under 15 s', result: '1.3 s', sample: '40 one-page resumes, with the keyword matcher', state: 'met' },
  { what: 'Coverage changed by a new name', target: 'none', result: '0', sample: 'of 134 resumes, with the keyword matcher', state: 'met' },
  { what: 'Decisions made without a person', target: 'none', result: '0', sample: 'No code can do it, and a test checks that', state: 'met' },
  { what: 'Keyword matcher agrees with the answer key', target: 'none set', result: '55%', sample: '659 of 1,200 criteria', state: 'info' },
  { what: 'A real model: invented quotes, injected orders, speed', target: 'at most 2% swayed by an order', result: '–', sample: 'Waits for a model key', state: 'missing' },
]

export function Targets() {
  return (
    <section id="results" className="border-y border-line bg-surface">
      <div className="page py-18 lg:py-28">
        <Rise>
          <Label>Results</Label>
          <TwoTone first="Targets first," second="measurements after." />
        </Rise>
        <ul className="mt-10 border-t border-line lg:mt-14">
          {targets.map(({ what, target, result, sample, state }) => (
            <li key={what} className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 border-b border-line py-4 md:grid-cols-[5fr_7rem_5fr_7rem]">
              <div>
                <h3 className="font-medium">{what}</h3>
                <p className="text-small text-muted">Target: {target}</p>
              </div>
              <p className="text-right text-title tabular-nums">{result}</p>
              <p className="text-small text-muted md:pl-6">{sample}</p>
              <span className={`justify-self-end rounded-control px-2 py-0.5 text-small font-medium whitespace-nowrap ${chips[state][1]}`}>{chips[state][0]}</span>
            </li>
          ))}
        </ul>
        <div className="mt-10 grid gap-x-12 gap-y-4 text-lead md:grid-cols-2">
          <p className="max-w-[46ch]">Our own code wrote every resume in these tests, each with its answer key. So the numbers cover the tricks we thought of.</p>
          <p className="max-w-[46ch] text-muted">Real resumes will hold some that we didn’t. And no false alarm in 1,060 files can still mean about 3 in 1,000.</p>
        </div>
      </div>
    </section>
  )
}
