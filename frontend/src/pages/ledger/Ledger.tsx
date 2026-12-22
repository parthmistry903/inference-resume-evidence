// The signed records of everything that happened, newest first, and a button that checks all of them.
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { Problem as Finding } from '../../../../shared/chain.ts'
import type { LedgerRecord } from '../../../../shared/types.ts'
import { api, useLedger, type Verdict } from '../../lib/api.ts'
import { count, eventNames, when } from '../../lib/format.ts'
import { recorded } from '../../lib/recorded.ts'
import { Blocks } from '../../ui/Blocks.tsx'
import { Button } from '../../ui/Button.tsx'
import { CountUp } from '../../ui/CountUp.tsx'
import { PlusMinus } from '../../ui/PlusMinus.tsx'
import { Empty, Loading, Problem } from '../../ui/States.tsx'
import { Tamper } from './Tamper.tsx'

const MOST_SQUARES = 600 // shortcut: a longer ledger draws only its newest records

const findings: Record<Finding['problem'], string> = {
  CHANGED: 'was changed after it was written',
  BROKEN_LINK: 'no longer fits the record before it',
  BAD_SIGNATURE: 'has a signature that is not ours',
  DIFFERS_FROM_COPY: 'differs from its locked copy',
  NO_COPY: 'has no locked copy',
  DELETED: 'was deleted',
}

export function Ledger() {
  const { data, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useLedger()
  const queries = useQueryClient()
  const verify = useMutation({ mutationFn: () => api<Verdict>('GET', '/ledger/verify') })

  if (error && !data) return <Problem error={error} onRetry={() => void refetch()} />
  if (!data) return <Loading />
  const records = data.pages.flatMap((page) => page.records)
  const { total } = data.pages[0]!
  const newest = records[0]?.seq ?? 0
  const problems = Map.groupBy(verify.data?.problems ?? [], ({ seq }) => seq)
  const onTampered = async () => {
    await queries.invalidateQueries({ queryKey: ['ledger'] })
    verify.mutate()
  }
  return (
    <>
      <title>Ledger · Inference</title>
      <section data-tone="dark" className="grid gap-x-12 gap-y-8 rounded-panel bg-stage p-5 md:p-7 lg:grid-cols-[5fr_7fr]">
        <div>
          <h1 className="text-panel">Records in the ledger</h1>
          <p className="mt-6 text-[clamp(80px,12vw,144px)] leading-[0.85] tracking-[-0.06em]">
            <CountUp to={total} />
          </p>
          <p className="mt-6 max-w-[46ch] text-muted">Every step and every decision leaves one. Each is signed and carries the code of the record before it, so a quiet edit breaks the chain.</p>
        </div>
        <div className="flex flex-col-reverse justify-between gap-6 lg:flex-col">
          <Blocks
            label="One square per record, newest first"
            colours={Array.from({ length: Math.min(total, MOST_SQUARES) }, (_, i) => (!verify.data ? 'bg-line' : problems.has(newest - i) ? 'bg-hidden' : 'bg-found'))}
          />
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div role="status" className="max-w-[46ch]">
              {verify.isPending ? recorded ? 'Checking every record and its signature…' : 'Checking every record against its signature and its locked copy…' : verify.data ? <Answer verdict={verify.data} /> : <span className="text-muted">{recorded ? 'Try to cheat: open a record below, change something in it, and see what the check says.' : 'Not checked since you opened this page.'}</span>}
            </div>
            <Button disabled={verify.isPending || !records.length} onClick={() => verify.mutate()}>
              {verify.data ? 'Verify again' : 'Verify all records'}
            </Button>
          </div>
          {verify.error && <Problem error={verify.error} />}
        </div>
      </section>

      <div className="mt-8">
        {records.length ? (
          <ol className="border-t border-line">
            {records.map((record) => (
              <Record key={record.seq} record={record} problems={problems.get(record.seq) ?? []}>
                {recorded && <Tamper record={record} changed={problems.get(record.seq)?.some(({ problem }) => problem === 'CHANGED') ?? false} onDone={() => void onTampered()} />}
              </Record>
            ))}
          </ol>
        ) : (
          <Empty title="No records yet">The first one is written when a resume arrives.</Empty>
        )}
        {hasNextPage && (
          <Button look="outline" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()} className="mt-5">
            {isFetchingNextPage ? 'Loading…' : 'Show earlier records'}
          </Button>
        )}
      </div>
    </>
  )
}

function Answer({ verdict: { ok, checked, problems } }: { verdict: Verdict }) {
  if (ok) return <span className="text-found">{count(checked, 'record')} checked. {recorded ? 'All signed and all in the chain. Your browser did the check. The locked copies in S3 are not part of this recording.' : 'All signed, all in the chain, all the same as their locked copies.'}</span>
  return (
    <div className="text-hidden">
      <p>
        {count(checked, 'record')} checked, {count(problems.length, 'problem')} found.
      </p>
      <ul className="mt-2 max-h-40 overflow-y-auto text-small" tabIndex={0} aria-label="Problems">
        {problems.map(({ seq, problem }) => (
          <li key={`${seq} ${problem}`}>
            Record {seq} {findings[problem]}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Record({ record, problems, children }: { record: LedgerRecord; problems: Finding[]; children?: ReactNode }) {
  const bad = problems.length > 0
  const { seq, event, applicationId, at, data, prevHash, hash, signature } = record
  const facts: [string, string][] = [...Object.entries(data).map(([name, value]): [string, string] => [name.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`), String(value)]), ['previous hash', prevHash], ['hash', hash], ['signature', signature]]
  return (
    <li className="border-b border-line">
      <details className="group">
        <summary className={`-mx-3 grid cursor-pointer list-none grid-cols-[3rem_1fr_auto] items-center gap-x-4 rounded-control px-3 py-3.5 transition-colors duration-180 hover:bg-sunken md:grid-cols-[3rem_2fr_1fr_7rem_auto] ${bad ? 'text-hidden' : ''}`}>
          <span className="font-mono text-small text-muted tabular-nums">{seq}</span>
          <span className="font-medium">
            {eventNames[event]}
            {bad && <span className="ml-2 text-small">Problem found</span>}
            <span className="block text-small font-normal text-muted md:hidden">{when(at)}</span>
          </span>
          <span className="text-small text-muted max-md:hidden">{when(at)}</span>
          <span className="font-mono text-small text-muted max-md:hidden">{hash.slice(0, 8)}</span>
          <PlusMinus />
        </summary>
        <div className="pt-1 pb-5 md:pl-16">
          {bad && <p className="mb-4 w-fit rounded-control bg-hidden-soft px-3 py-2 text-small text-hidden">This record {problems.map(({ problem }) => findings[problem]).join(', and ')}.</p>}
          <dl className="grid gap-x-6 gap-y-1.5 text-small md:grid-cols-[9rem_1fr]">
            {facts.map(([name, value]) => (
              <div key={name} className="contents">
                <dt className="text-muted">{name}</dt>
                <dd className="font-mono wrap-anywhere max-md:mb-1.5">{value}</dd>
              </div>
            ))}
          </dl>
          <Link to={`/app/applications/${applicationId}`} className="label mt-4 inline-block hover:text-film">
            Open the resume
          </Link>
          {children}
        </div>
      </details>
    </li>
  )
}
