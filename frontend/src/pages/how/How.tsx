// How it works, for an engineer: the way of one resume through the system, what was measured, and what is missing.
import { Label } from '../../ui/Label.tsx'
import { Rise } from '../../ui/Rise.tsx'
import { TwoTone } from '../../ui/TwoTone.tsx'
import { Closing } from '../landing/Closing.tsx'
import { Stack } from '../landing/Stack.tsx'
import { Pipeline } from './Pipeline.tsx'
import { Targets } from './Targets.tsx'

const rules = [
  ['Save, then send, then delete the message', 'A crash in between repeats a step that is safe to repeat. It never skips one.'],
  ['Save only if nothing changed', 'If the person was erased or the rubric edited meanwhile, the database refuses the result.'],
  ['Hide a message for longer than the work takes', 'Five minutes, for a worst case of about thirty seconds of OCR.'],
  ['Only unfinished work can fail', 'A late error message can’t undo a resume that is already read.'],
]

const limits = [
  ['A quote is proof of words, not of truth.', 'It shows that the resume says so. A neat, visible, invented resume passes, which is why the screen suggests interview questions.'],
  ['The keyword matcher is a stand-in.', 'It keeps the project running without a model key. It is not good enough to screen people with.'],
  ['No real model has been measured yet.', 'The client was tested against a small local server that answers like one, with invented quotes and rate limits too.'],
  ['Scans are refused.', 'A resume without selectable text is marked as failed, not guessed at.'],
  ['The cloud is local.', 'S3, SQS, KMS and Firebase run as emulators on one computer. The code has not run on the real services.'],
  ['One company, one workspace.', 'There is no way yet to keep two customers apart.'],
]

export function How() {
  return (
    <>
      <title>How it works · Inference</title>
      <Pipeline />

      <section className="page py-18 lg:py-28">
        <Rise>
          <Label>Crashes</Label>
          <TwoTone first="Any program can die halfway." second="No resume gets lost." />
        </Rise>
        <ol className="mt-10 grid gap-x-10 border-t border-line md:grid-cols-2 lg:mt-14">
          {rules.map(([rule, why], i) => (
            <li key={rule} className="flex gap-5 border-b border-line py-6">
              <span className="grid size-7 shrink-0 place-items-center rounded-control border border-line font-mono text-small">{i + 1}</span>
              <div>
                <h3 className="text-panel">{rule}</h3>
                <p className="mt-1.5 max-w-[52ch] text-muted">{why}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <Targets />

      <section id="limits" className="page py-18 lg:py-28">
        <Rise>
          <Label>Limits</Label>
          <TwoTone first="What it can’t do," second="before you find out yourself." />
        </Rise>
        <dl className="mt-10 grid gap-2 md:grid-cols-2 lg:mt-14 lg:grid-cols-3">
          {limits.map(([limit, text], i) => (
            <Rise key={limit} delay={i * 0.04} className="rounded-panel border border-line bg-surface p-5 md:p-7">
              <dt className="text-panel">{limit}</dt>
              <dd className="mt-2 text-muted">{text}</dd>
            </Rise>
          ))}
        </dl>
      </section>

      <Stack />
      <Closing />
    </>
  )
}
