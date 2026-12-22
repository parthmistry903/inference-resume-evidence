// One resume and everything needed to decide on it: the page on the left, the evidence on the right, the decision below.
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, useParams } from 'react-router'
import { api, useCard, type ApiError, type Card } from '../../lib/api.ts'
import { when } from '../../lib/format.ts'
import { BandChip } from '../../ui/BandChip.tsx'
import { Button, ButtonLink } from '../../ui/Button.tsx'
import { Segments } from '../../ui/Segments.tsx'
import { Empty, Loading, Problem } from '../../ui/States.tsx'
import { Erase, Notes, Questions, Signals } from './Background.tsx'
import { firstOf, marksOf } from './claims.ts'
import { Claims, Numbers } from './Claims.tsx'
import { DecisionBar } from './DecisionBar.tsx'
import { QuoteLink } from './QuoteLink.tsx'
import { Resume } from './Resume.tsx'

export function EvidencePage() {
  const { id } = useParams()
  const { data: card, error, refetch } = useCard(id!)

  // Checked first: the card of somebody who was just erased may still be in memory.
  if ((error as ApiError | null)?.code === 'ERASED') return <Erased />
  if (error && !card) return <Problem error={error} onRetry={() => void refetch()} />
  if (!card) return <Loading rows={8} />
  if (card.status === 'READY' || card.status === 'DECIDED') return <Evidence card={card} />
  return (
    <>
      <Heading card={card} />
      {card.status === 'FAILED' ? (
        <Failed card={card} />
      ) : (
        <Empty title="Still being read">The evidence shows up here as soon as it is ready. You don’t have to reload.</Empty>
      )}
    </>
  )
}

function Evidence({ card }: { card: Card }) {
  const marks = useMemo(() => marksOf(card), [card])
  const [chosen, setChosen] = useState<string>()
  const [tab, setTab] = useState<'resume' | 'evidence'>('resume') // on a narrow screen only one of the two is visible
  const active = chosen ?? firstOf(marks)
  const tone = marks.find(({ id }) => id === active)?.tone

  function show(id: string) {
    flushSync(() => {
      setChosen(id)
      setTab('resume')
    })
    document.querySelector(`[data-mark="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' })
  }

  return (
    <div className="pb-24">
      <div className="relative grid gap-x-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div>
          <Heading card={card} />
          <Numbers card={card} className="mb-3 lg:hidden" />
          <Segments label="Show" options={{ resume: 'Resume', evidence: 'Evidence' }} value={tab} onPick={(tab) => setTab(tab)} className="mb-3 w-full lg:hidden" />
        </div>
        <div className={`lg:col-start-1 ${tab === 'resume' ? '' : 'max-lg:hidden'}`}>
          <Resume card={card} marks={marks} active={active} wait={!chosen} onPoint={setChosen} />
        </div>
        <div className={`lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start ${tab === 'evidence' ? '' : 'max-lg:hidden'}`}>
          <Claims card={card} active={active} onPoint={setChosen} onShow={show} />
        </div>
        {active && tone && <QuoteLink key={active} id={active} tone={tone} wait={!chosen} />}
      </div>
      <div className="mt-8 grid gap-2 lg:grid-cols-12">
        <Signals card={card} />
        <Questions card={card} />
        <Notes card={card} />
        <Erase card={card} />
      </div>
      <DecisionBar card={card} />
    </div>
  )
}

function Heading({ card: { jobId, job, person, band, status, createdAt } }: { card: Card }) {
  return (
    <div className="pb-4 lg:pr-40">
      <title>{`${person.name ?? 'No name found'} · Inference`}</title>
      <Link to={`/app/jobs/${jobId}`} className="label text-muted hover:text-film">
        {job.title}
      </Link>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2">
        <h1 className="text-title">{person.name ?? 'No name found'}</h1>
        {band && status !== 'FAILED' && <BandChip band={band} />}
      </div>
      <p className="mt-1 text-small wrap-anywhere text-muted">{[person.email, person.phone, `arrived ${when(createdAt)}`].filter(Boolean).join(' · ')}</p>
    </div>
  )
}

function Failed({ card }: { card: Card }) {
  const queries = useQueryClient()
  const retry = useMutation({ mutationFn: () => api('POST', `/batches/${encodeURIComponent(card.batchId)}/retry`), onSuccess: () => queries.invalidateQueries() })
  return (
    <>
      <div className="rounded-panel border border-line bg-surface p-5 md:p-7">
        <h2 className="text-panel">This file could not be read</h2>
        <p className="mt-2 max-w-[60ch]">{card.failure}.</p>
        <p className="mt-2 max-w-[60ch] text-muted">So there is no evidence, and nothing to decide on. Ask for a PDF whose text can be selected, or have the file read again.</p>
        {retry.error && <Problem error={retry.error} />}
        <Button look="outline" disabled={retry.isPending} onClick={() => retry.mutate()} className="mt-5">
          Read it again
        </Button>
      </div>
      <Erase card={card} />
    </>
  )
}

function Erased() {
  return (
    <div className="rounded-panel border border-line bg-surface p-5 md:p-7">
      <title>Erased person · Inference</title>
      <h1 className="text-title">This person was erased</h1>
      <p className="mt-3 max-w-[60ch] text-muted">The name, the resume, the evidence and the notes are gone for good. The ledger still says that a resume came in and that it was erased, without saying whose it was.</p>
      <div className="mt-6 flex flex-wrap gap-2">
        <ButtonLink to="/app/jobs">All jobs</ButtonLink>
        <ButtonLink look="outline" to="/app/ledger">
          Open the ledger
        </ButtonLink>
      </div>
    </div>
  )
}
