// What else helps to decide: the integrity signals, questions for an interview, the team's notes, and erasing the person.
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { erase, type Card } from '../../lib/api.ts'
import { useSession } from '../../lib/auth.ts'
import { count } from '../../lib/format.ts'
import { BandChip } from '../../ui/BandChip.tsx'
import { Button } from '../../ui/Button.tsx'
import { Drawer } from '../../ui/Drawer.tsx'
import { Panel } from '../../ui/Panel.tsx'
import { Problem } from '../../ui/States.tsx'

const signalNames = { HIDDEN_TEXT: 'Hidden text', REUSED_TEMPLATE: 'Same text as another resume', OVERLAPPING_JOBS: 'Overlapping jobs', DISPOSABLE_EMAIL: 'Throwaway email address' }

export function Signals({ card: { signals = [], hidden = [], band } }: { card: Card }) {
  const words = hidden.reduce((sum, { wordCount }) => sum + wordCount, 0)
  return (
    <Panel title="Signals" side={band && <BandChip band={band} />} className="lg:col-span-5">
      {signals.length ? (
        <ul className="border-t border-line">
          {signals.map(({ kind, strength, detail }, i) => (
            <li key={i} className="border-b border-line py-3">
              <p className="flex items-baseline justify-between gap-4">
                <span className="font-medium">{signalNames[kind]}</span>
                <span className="text-small text-muted">{strength}</span>
              </p>
              <Detail text={detail} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">None. {words > 0 && `${count(words, 'hidden word')} on its own is too little to count as one.`}</p>
      )}
      <p className="mt-4 text-small text-muted">One strong signal, or two weak ones, ask for a second look. They never change the coverage.</p>
    </Panel>
  )
}

// A copy names the other application by its id. Here it becomes a link.
function Detail({ text }: { text: string }) {
  const [before, id, after] = text.split(/application ([\da-f-]{36})/)
  return (
    <p className="text-small text-muted">
      {before}
      {id && (
        <Link to={`/app/applications/${id}`} className="text-ink underline underline-offset-2 hover:text-film">
          this other resume
        </Link>
      )}
      {after}
    </p>
  )
}

export function Questions({ card: { questions = [], criteria = [] } }: { card: Card }) {
  return (
    <Panel title="Questions to ask" className="lg:col-span-7">
      {questions.length ? (
        <ol className="border-t border-line">
          {questions.map(({ criterionId, text }) => (
            <li key={criterionId} className="border-b border-line py-3 last:border-0">
              <p className="text-small text-muted">{criteria.find(({ id }) => id === criterionId)?.label}</p>
              <p className="max-w-[68ch]">{text}</p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-muted">None. A question starts from a quote, and this resume has no quote for these criteria.</p>
      )}
    </Panel>
  )
}

export function Notes({ card: { person } }: { card: Card }) {
  if (!person.notes.length) return null
  return (
    <Panel title="Notes" className="lg:col-span-12">
      <ul className="grid gap-3">
        {person.notes.map(({ decisionId, text }) => (
          <li key={decisionId} className="max-w-[68ch] whitespace-pre-line">
            {text}
          </li>
        ))}
      </ul>
    </Panel>
  )
}

export function Erase({ card: { _id, person } }: { card: Card }) {
  const [asking, setAsking] = useState(false)
  const queries = useQueryClient()
  const erasing = useMutation({
    mutationFn: () => erase(_id),
    onSuccess: async () => {
      queries.removeQueries({ queryKey: ['page', _id] })
      await queries.resetQueries({ queryKey: ['card', _id] }) // forgets the person here, then asks again and hears "erased"
      await queries.invalidateQueries()
    },
  })
  if (useSession()?.role !== 'admin') return null
  const name = person.name ?? 'this person'
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 pt-4 md:px-7 lg:col-span-12">
        <p className="text-small text-muted">If this person asks you to delete their data.</p>
        <Button look="outline" onClick={() => setAsking(true)}>
          Erase {name}
        </Button>
      </div>
      {asking && (
        <Drawer title={`Erase ${name}?`} onClose={() => setAsking(false)}>
          <div className="grid max-w-[56ch] gap-5">
            <p>
              <span className="font-medium">This goes for good:</span> the name and contact details, the PDF and its page images, the evidence, and your team’s notes.
            </p>
            <p className="text-muted">This stays: an empty row in the candidate list, and the ledger. The ledger never held a personal detail, so it can still be verified.</p>
            {erasing.error && <Problem error={erasing.error} />}
            <Button look="danger" disabled={erasing.isPending} onClick={() => erasing.mutate()} className="justify-self-start">
              {erasing.isPending ? 'Erasing…' : 'Erase for good'}
            </Button>
          </div>
        </Drawer>
      )}
    </>
  )
}
