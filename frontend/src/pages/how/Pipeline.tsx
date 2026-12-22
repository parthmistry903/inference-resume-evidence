// The way of one resume, as a diagram: three programs, the two queues between them, and what each program may touch.
import type { ReactNode } from 'react'
import { TwoTone } from '../../ui/TwoTone.tsx'

const stations: { name: string; job: string; steps: string[]; queue?: string }[] = [
  { name: 'API', job: 'Takes resumes in', steps: ['Checks who is asking', 'Gives the browser an upload link', 'Checks an ATS by its signature'], queue: 'parse' },
  { name: 'Parser', job: 'Opens the file', steps: ['Takes out hidden text', 'Compares the page with OCR', 'Hides the person, looks for copies'], queue: 'extract' },
  { name: 'Worker', job: 'Finds the evidence', steps: ['Asks the model for quotes', 'Drops any quote that is not in the text', 'Adds up the coverage'] },
  { name: 'You', job: 'Decide', steps: ['Read the page and the quotes', 'Advance, clarify, hold or reject', 'Sign the ledger with your click'] },
]

// API, parser, worker. The networks and logins in docker-compose.yml enforce this.
const access: [string, boolean, boolean, boolean][] = [
  ['Opens PDF files', false, true, false],
  ['Can reach the internet', true, false, true],
  ['Has the login for names and contact details', true, true, false],
  ['Holds the model key', false, false, true],
]

export function Pipeline() {
  return (
    <section id="pipeline" data-tone="dark" className="rounded-b-curve bg-stage">
      <div className="page pt-28 pb-12 md:pt-36 lg:pb-18">
        <div className="grid items-end gap-x-12 gap-y-6 lg:grid-cols-[1fr_380px]">
          <TwoTone as="h1" className="text-hero" first="Three programs." second="None of them trusts a resume." />
          <p className="max-w-[52ch] text-lead">The one that opens files has no way out to the internet. The one that talks to a model never sees a name.</p>
        </div>

        <ol className="group mt-10 grid lg:mt-14 lg:grid-cols-[1fr_72px_1fr_72px_1fr_72px_1fr]">
          {stations.map(({ name, job, steps, queue }, i) => (
            <li key={name} className="contents">
              <div className={`rounded-panel border p-5 ${name === 'You' ? 'border-film bg-film-soft' : 'border-line bg-surface'}`}>
                <h2 className="label text-film">{name}</h2>
                <p className="mt-2 text-panel">{job}</p>
                <ul className="mt-4 grid gap-1.5 text-small text-muted">
                  {steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ul>
              </div>
              {i < stations.length - 1 && <Way>{queue ? `${queue} queue` : 'evidence'}</Way>}
            </li>
          ))}
        </ol>
        <p className="mt-6 max-w-[72ch] text-small text-muted">A queue hands out a message again until the work is done. After three failures the message goes to a second queue, and the resume is marked as failed where you can see it.</p>

        <table className="mt-12 w-full text-left lg:mt-18">
          <caption className="mb-4 text-left text-panel">What each program may touch</caption>
          <thead>
            <tr className="label border-b border-line text-muted [&>th]:py-2 [&>th]:font-normal">
              <th>
                <span className="sr-only">Right</span>
              </th>
              <th className="w-16 text-center md:w-1/6">API</th>
              <th className="w-16 text-center md:w-1/6">Parser</th>
              <th className="w-16 text-center md:w-1/6">Worker</th>
            </tr>
          </thead>
          <tbody>
            {access.map(([right, ...programs]) => (
              <tr key={right} className="border-b border-line">
                <th scope="row" className="py-3 pr-3 font-normal">
                  {right}
                </th>
                {programs.map((may, i) => (
                  <td key={i} className={`text-center ${may ? 'font-medium text-ink' : 'text-muted'}`}>
                    {may ? 'Yes' : 'No'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

// The dashes run while the mouse is on the diagram
function Way({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center justify-center gap-3 py-1 text-center max-lg:pl-5 max-lg:justify-start lg:flex-col lg:gap-2 lg:py-0">
      <svg viewBox="0 0 72 8" className="h-2 w-18 max-lg:-mx-7 max-lg:my-7 max-lg:rotate-90" aria-hidden="true">
        <path d="M0 4h72" strokeWidth="1.5" strokeDasharray="3 9" className="stroke-film group-hover:animate-flow" />
      </svg>
      <span className="label text-muted">{children}</span>
    </div>
  )
}
