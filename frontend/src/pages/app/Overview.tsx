// The first screen after signing in: how many resumes wait for a person, and what arrived lately.
import { useOverview, type Band } from '../../lib/api.ts'
import { bands } from '../../ui/BandChip.tsx'
import { BatchRows } from '../../ui/BatchRows.tsx'
import { Blocks } from '../../ui/Blocks.tsx'
import { CountUp } from '../../ui/CountUp.tsx'
import { Panel } from '../../ui/Panel.tsx'
import { Empty, Loading, Problem } from '../../ui/States.tsx'

export function Overview() {
  const { data, error, refetch } = useOverview()
  if (error && !data) return <Problem error={error} onRetry={() => void refetch()} />
  if (!data) return <Loading />

  const { READY = 0, DECIDED = 0, FAILED = 0, QUEUED = 0, PARSED = 0 } = data.applications
  const order = Object.keys(bands) as Band[]
  const facts: [string, number][] = [
    ['Open jobs', data.openJobs],
    ['Being read now', QUEUED + PARSED],
    ['Decided', DECIDED],
    ['Could not be read', FAILED],
  ]
  return (
    <div className="grid gap-2 lg:grid-cols-12">
      <title>Overview · Inference</title>
      <section data-tone="dark" className="flex flex-col justify-between gap-10 rounded-panel bg-stage p-5 md:p-7 lg:col-span-7">
        <div>
          <h1 className="text-panel">Waiting for your decision</h1>
          <p className="mt-6 text-[clamp(96px,16vw,192px)] leading-[0.85] tracking-[-0.06em]">
            <CountUp to={READY} />
          </p>
        </div>
        {READY > 0 ? (
          <div className="grid gap-5">
            <Blocks label="One square per waiting resume, coloured by band" colours={order.flatMap((band) => Array<string>(data.waitingByBand[band] ?? 0).fill(bands[band].block))} />
            <ul className="flex flex-wrap gap-x-6 gap-y-2">
              {order.map((band) => (
                <li key={band} className="flex items-center gap-2">
                  <span className={`size-2.5 ${bands[band].block}`} /> {bands[band].word}
                  <span className="text-muted tabular-nums">{data.waitingByBand[band] ?? 0}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-muted">Nothing waits for you. New resumes show up here once they are read.</p>
        )}
      </section>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-panel border border-line bg-line lg:col-span-5">
        {facts.map(([name, value]) => (
          <div key={name} className="flex flex-col justify-between gap-8 bg-surface p-5 md:p-7">
            <dt className="text-muted">{name}</dt>
            <dd className="text-number">
              <CountUp to={value} />
            </dd>
          </div>
        ))}
      </dl>

      <Panel title="Recent batches" className="lg:col-span-12">
        {data.recentBatches.length ? (
          <BatchRows batches={data.recentBatches} />
        ) : (
          <Empty title="No resumes yet">
            Open a job and drop in some PDFs.
          </Empty>
        )}
      </Panel>
    </div>
  )
}
