// Everybody who applied, in order of arrival. The filters live in the address, so a view can be shared or reloaded.
import { Link, useSearchParams } from 'react-router'
import { useCandidates, type Candidate, type JobDetail } from '../../lib/api.ts'
import { count, when } from '../../lib/format.ts'
import { recorded } from '../../lib/recorded.ts'
import { BandChip } from '../../ui/BandChip.tsx'
import { Button } from '../../ui/Button.tsx'
import { Icon } from '../../ui/Icon.tsx'
import { Panel } from '../../ui/Panel.tsx'
import { Segments } from '../../ui/Segments.tsx'
import { Empty, Loading, Problem } from '../../ui/States.tsx'
import { CoverageDots } from './CoverageDots.tsx'

const states = { '': 'All', READY: 'Waiting', DECIDED: 'Decided', FAILED: 'Failed' }
const bandNames = { '': 'Any band', HIGH_RISK: 'High risk', REVIEW: 'Review', CLEAR: 'Clear' }
const orders = { '': 'In order of arrival', coverage: 'Highest coverage first' }

export function Candidates({ job }: { job: JobDetail }) {
  const [filter, setFilter] = useSearchParams()
  const { data, error, refetch } = useCandidates(job._id, filter)
  const page = Number(filter.get('page') ?? 1)

  // An empty value takes the filter away. Any change but the page itself goes back to page one.
  function set(name: string, value: string) {
    setFilter(
      (old) => {
        if (name !== 'page') old.delete('page')
        if (value) old.set(name, value)
        else old.delete(name)
        return old
      },
      { replace: true, preventScrollReset: true },
    )
  }

  return (
    <Panel title="Candidates" side={data && <span className="text-muted tabular-nums">{data.total}</span>} className="lg:col-span-12">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segments label="Status" options={states} value={filter.get('status') ?? ''} onPick={(value) => set('status', value)} />
        <Select label="Band" options={bandNames} value={filter.get('band') ?? ''} onPick={(value) => set('band', value)} />
        <Select label="Order" options={orders} value={filter.get('sort') ?? ''} onPick={(value) => set('sort', value)} />
        {filter.has('batchId') && (
          <Button look="outline" onClick={() => set('batchId', '')}>
            Show every batch
          </Button>
        )}
      </div>

      {error && !data ? (
        <Problem error={error} onRetry={() => void refetch()} />
      ) : !data ? (
        <Loading rows={6} />
      ) : data.applications.length === 0 ? (
        filter.size ? (
          <Empty title="Nobody here">No resume fits these filters.</Empty>
        ) : (
          <Empty title="No resumes yet">{recorded ? 'Reading new resumes needs a server, and this public site has none. The recorded jobs have resumes to look at.' : 'Drop some PDFs above. Each one appears here as soon as it is queued.'}</Empty>
        )
      ) : (
        <Table rows={data.applications} version={job.rubric.version} />
      )}

      {data && data.total > data.pageSize && (
        <div className="mt-5 flex items-center justify-between">
          <Button look="outline" disabled={page <= 1} onClick={() => set('page', String(page - 1))}>
            Earlier
          </Button>
          <span className="text-muted tabular-nums">
            Page {page} of {Math.ceil(data.total / data.pageSize)}
          </span>
          <Button look="outline" disabled={page * data.pageSize >= data.total} onClick={() => set('page', String(page + 1))}>
            Later
          </Button>
        </div>
      )}
    </Panel>
  )
}

function Select({ label, options, value, onPick }: { label: string; options: Record<string, string>; value: string; onPick: (value: string) => void }) {
  return (
    <span className="relative">
      <select aria-label={label} value={value} onChange={(event) => onPick(event.target.value)} className="h-10 cursor-pointer appearance-none rounded-control border border-line bg-surface pr-9 pl-3 hover:border-ink">
        {Object.entries(options).map(([value, word]) => (
          <option key={value} value={value}>
            {word}
          </option>
        ))}
      </select>
      <Icon name="chevron" className="pointer-events-none absolute top-3.5 right-3 size-3" />
    </span>
  )
}

function Table({ rows, version }: { rows: Candidate[]; version: number }) {
  const offline = rows.filter(({ extractedBy }) => extractedBy === 'offline').length
  return (
    <>
      <table className="w-full">
        <thead>
          <tr className="label border-b border-line text-left text-muted [&>th]:py-2 [&>th]:font-normal">
            <th className="md:w-1/4">Name</th>
            <th className="max-md:hidden">Evidence</th>
            <th className="max-lg:hidden">Must-haves</th>
            <th className="text-right">Coverage</th>
            <th className="pl-10 max-md:hidden">Band</th>
            <th className="max-md:hidden">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <Row key={row._id} row={row} version={version} />
          ))}
        </tbody>
      </table>
      {offline > 0 && <p className="mt-4 text-small text-muted">{count(offline, 'resume')} on this page read offline, by the keyword matcher. It misses evidence that uses other words than the criterion.</p>}
    </>
  )
}

function Row({ row, version }: { row: Candidate; version: number }) {
  const { _id, status, name, createdAt, coverage, results, band, rubricVersion } = row
  return (
    <tr className="group relative border-b border-line last:border-0 [&>td]:py-3">
      <td className="pr-4">
        {status === 'ERASED' ? (
          <span className="text-muted">Erased person</span>
        ) : (
          // Its ::after covers the whole row, so the row can be clicked anywhere
          <Link to={`/app/applications/${_id}`} className={`group-hover:text-film after:absolute after:inset-0 ${name ? 'font-medium' : 'text-muted'}`}>
            {name ?? 'No name found'}
          </Link>
        )}
        <span className="block text-small text-muted max-md:hidden">{when(createdAt)}</span>
        <span className="block text-small text-muted md:hidden">{statusOf(row)}</span>
      </td>
      <td className="max-md:hidden">{results && <CoverageDots statuses={results.map(({ status }) => status)} />}</td>
      <td className="tabular-nums max-lg:hidden">{coverage && `${coverage.requiredMet} of ${coverage.requiredTotal}`}</td>
      <td className="text-right text-panel whitespace-nowrap tabular-nums">
        {coverage && `${coverage.percent}%`}
        {coverage && rubricVersion! < version && <span className="block text-small text-muted">rubric v{rubricVersion}</span>}
      </td>
      <td className="pl-10 max-md:hidden">{band && status !== 'FAILED' && <BandChip band={band} />}</td>
      <td className="max-md:hidden">{statusOf(row)}</td>
    </tr>
  )
}

function statusOf({ status, failure, decision }: Candidate) {
  if (status === 'FAILED') return failure ?? 'Could not be read'
  if (status === 'ERASED') return 'Erased'
  if (status !== 'READY' && status !== 'DECIDED') return 'Being read'
  const decided = { ADVANCE: 'Advanced', REJECT: 'Rejected', HOLD: 'Waiting, on hold', CLARIFY: 'Waiting, to clarify' }
  return decision ? decided[decision.action] : 'Waiting'
}
