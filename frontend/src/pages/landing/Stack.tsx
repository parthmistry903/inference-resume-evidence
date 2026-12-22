// The technology, each part with the one job it has here.
import { Rise } from '../../ui/Rise.tsx'
import { TwoTone } from '../../ui/TwoTone.tsx'

const stack = [
  ['TypeScript', 'The same types and rules in the browser and on the server'],
  ['Node.js, Express', 'The API and two background programs'],
  ['React', 'This site'],
  ['MongoDB', 'Results in one database, encrypted people in another'],
  ['AWS S3', 'Direct uploads, and a locked copy of each record'],
  ['AWS SQS', 'Two queues that retry a failed resume'],
  ['OpenAI SDK', 'Quotes, from any provider that speaks its protocol'],
  ['Firebase', 'Sign in and live progress'],
  ['Docker, Jest', 'One command starts everything, another tests it'],
]

export function Stack() {
  return (
    <section id="stack" className="page grid gap-10 pb-18 lg:grid-cols-12 lg:pb-28">
      <Rise className="lg:col-span-4">
        <TwoTone className="text-title" first="The parts," second="and what each one does." />
      </Rise>
      <dl className="grid content-start gap-x-10 border-t border-line sm:grid-cols-2 lg:col-span-8">
        {stack.map(([name, job]) => (
          <div key={name} className="border-b border-line py-3.5">
            <dt className="font-medium">{name}</dt>
            <dd className="text-small text-muted">{job}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
