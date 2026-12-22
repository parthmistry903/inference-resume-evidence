// The bar at the bottom. Like the navbar it grows: choosing an action opens its form inside the bar.
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Decision } from '../../../../shared/types.ts'
import { ApiError, decide, useCandidates, type Card } from '../../lib/api.ts'
import { when } from '../../lib/format.ts'
import { Button, ButtonLink } from '../../ui/Button.tsx'
import { Icon } from '../../ui/Icon.tsx'
import { Problem } from '../../ui/States.tsx'
import { nextOf } from './claims.ts'

type Action = Decision['action']
const actions: Record<Action, { word: string; title: string; effect: string; confirm: string; done: string }> = {
  ADVANCE: { word: 'Advance', title: 'Advance', effect: 'This is final.', confirm: 'Advance this resume', done: 'Advanced' },
  CLARIFY: { word: 'Clarify', title: 'Clarify with', effect: 'The resume keeps waiting for a final decision.', confirm: 'Mark to clarify', done: 'To clarify' },
  HOLD: { word: 'Hold', title: 'Hold', effect: 'The resume keeps waiting for a final decision.', confirm: 'Put on hold', done: 'On hold' },
  REJECT: { word: 'Reject', title: 'Reject', effect: 'This is final.', confirm: 'Reject this resume', done: 'Rejected' },
}
const reasons: Record<NonNullable<Decision['reason']>, string> = {
  MUST_HAVE_MISSING: 'A must-have is missing',
  EVIDENCE_TOO_WEAK: 'The evidence is too weak',
  INTEGRITY_CONCERN: 'Concern about integrity',
  POSITION_FILLED: 'The position is filled',
  CANDIDATE_WITHDREW: 'The candidate withdrew',
  OTHER: 'Something else',
}
const CHANGED = ['NOT_READY', 'RUBRIC_CHANGED', 'CHANGED_MEANWHILE'] // the resume is no longer what the screen shows

export function DecisionBar({ card }: { card: Card }) {
  const { _id, jobId, status, person, rubricVersion, decision } = card
  const [action, setAction] = useState<Action>()
  const [reason, setReason] = useState('')
  const [decisionId, setDecisionId] = useState(() => crypto.randomUUID()) // one id until it is saved, so a second click is the same decision
  const [opened] = useState(() => Date.now())
  const [saved, setSaved] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const next = useRef<HTMLAnchorElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const queries = useQueryClient()
  const { data: waiting } = useCandidates(jobId, new URLSearchParams({ status: 'READY' }))
  const name = person.name ?? 'this person'

  const save = useMutation({
    mutationFn: (note: string) =>
      decide(_id, { id: decisionId, action: action!, reason: action === 'REJECT' ? (reason as NonNullable<Decision['reason']>) : null, note, reviewMs: Date.now() - opened, rubricVersion: rubricVersion! }),
    onSuccess: async () => {
      await queries.invalidateQueries()
      setAction(undefined)
      setDecisionId(crypto.randomUUID())
      setSaved(true)
    },
    onError: (error) => {
      if (!CHANGED.includes((error as ApiError).code)) return // the same id again is safe, and finishes a decision that was cut off
      setDecisionId(crypto.randomUUID())
      void queries.invalidateQueries()
    },
  })

  // So Enter opens the next resume. The button appears only when the new data has been drawn, so this looks after each drawing.
  useEffect(() => {
    if (!saved || !next.current) return
    next.current.focus()
    setSaved(false)
  })

  useEffect(() => {
    if (!action) return
    form.current?.focus()
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && cancel()
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [action])

  function cancel() {
    setAction(undefined)
    opener.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // the browser has already checked that a rejection has a reason
    save.mutate(new FormData(event.currentTarget).get('note') as string)
  }

  const nextOne = waiting && nextOf(waiting.applications, card)
  return (
    <section aria-label="Your decision" className="page fixed inset-x-0 bottom-3 z-40 animate-rise [animation-delay:320ms] [animation-fill-mode:backwards]">
      <div className="rounded-panel border border-line bg-glass shadow-float backdrop-blur-xl">
        <div inert={!action} className={`grid transition-[grid-template-rows] duration-320 ease-out ${action ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
          <div className="max-h-[calc(100dvh-180px)] min-h-0 overflow-y-auto">
            {action && (
              <form ref={form} key={action} tabIndex={-1} aria-labelledby="decision-title" onSubmit={submit} className="grid gap-4 border-b border-line p-4 outline-none md:p-5">
                <p>
                  <span id="decision-title" className="text-panel">
                    {actions[action].title} {name}?
                  </span>
                  <span className="block text-small text-muted">{actions[action].effect} It goes into the ledger with your account and the time.</span>
                </p>
                {action === 'REJECT' && (
                  <fieldset>
                    <legend className="mb-1.5">Reason</legend>
                    <div className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
                      {Object.entries(reasons).map(([value, words]) => (
                        <label key={value} className="flex items-center gap-2.5">
                          <input type="radio" name="reason" value={value} required checked={reason === value} onChange={() => setReason(value)} className="size-4 accent-ink" />
                          {words}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
                <label>
                  Note for your team {action === 'REJECT' && reason === 'OTHER' ? '' : <span className="text-muted">(optional)</span>}
                  <textarea name="note" rows={2} maxLength={2000} required={action === 'REJECT' && reason === 'OTHER'} className="mt-1.5 block w-full rounded-control border border-line bg-surface px-3 py-2 hover:border-muted" />
                  <span className="mt-1 block text-small text-muted">Encrypted, never in the ledger, and gone if the person is erased.</span>
                </label>
                {save.error && <Problem error={save.error} />}
                <div className="flex gap-2">
                  <Button type="submit" look={action === 'REJECT' ? 'danger' : 'solid'} disabled={save.isPending}>
                    {save.isPending ? 'Saving…' : actions[action].confirm}
                  </Button>
                  <Button look="outline" onClick={cancel}>
                    Cancel
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 p-2 md:pl-5">
          <p role="status" className="text-small max-md:pl-2">
            {decision ? (
              <>
                <span className="text-body font-medium">{actions[decision.action].done}</span>
                <span className={`text-muted ${status === 'READY' ? 'max-md:hidden' : ''}`}>
                  , {when(decision.at)}
                  {decision.reason && `. ${reasons[decision.reason]}`}
                </span>
              </>
            ) : (
              <span className="text-body">Waiting for your decision</span>
            )}
          </p>
          <div className="flex flex-wrap items-center gap-2 max-md:contents">
            {decision && waiting && (nextOne ? (
              <ButtonLink ref={next} look={status === 'READY' ? 'outline' : 'solid'} to={`/app/applications/${nextOne._id}`}>
                Next: {nextOne.name ?? 'No name found'} <Icon name="arrow" />
              </ButtonLink>
            ) : (
              <ButtonLink ref={next} look="outline" to={`/app/jobs/${jobId}`}>
                Nobody else waits. Back to the job
              </ButtonLink>
            ))}
            {status === 'READY' && (
              <div className="grid grid-cols-4 gap-1 max-md:w-full md:flex md:gap-2">
                {(Object.keys(actions) as Action[]).toReversed().map((one) => (
                  <Button key={one} look={one === 'ADVANCE' ? 'solid' : 'outline'} aria-expanded={action === one} onClick={(event) => {
                      opener.current = event.currentTarget
                      setAction(one)
                    }} className="aria-expanded:border-film max-md:px-1">
                    {actions[one].word}
                  </Button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
