// The newest batches: where the resumes came from and how far they are. A batch that is still being read moves live.
import { Link } from 'react-router'
import { countAll, countUnread, type BatchRow } from '../lib/api.ts'
import { count, when } from '../lib/format.ts'
import { useProgress } from '../lib/progress.ts'

export function BatchRows({ batches }: { batches: BatchRow[] }) {
  return (
    <ul className="-my-3">
      {batches.map((batch) => (
        <li key={batch._id} className="border-b border-line last:border-0">
          <Link to={`/app/jobs/${batch.jobId}?batchId=${encodeURIComponent(batch._id)}`} className="group flex items-center justify-between gap-6 py-3">
            <span>
              <span className="block font-medium group-hover:text-film">{batch.jobTitle ?? when(batch.createdAt)}</span>
              <span className="text-small text-muted">
                {batch.source === 'ats' ? 'Sent by the ATS' : 'Uploaded'}
                {batch.jobTitle && `, ${when(batch.createdAt)}`}
              </span>
            </span>
            {countUnread(batch.applications) > 0 ? <Live batch={batch} /> : <Done batch={batch} />}
          </Link>
        </li>
      ))}
    </ul>
  )
}

function Done({ batch: { applications } }: { batch: BatchRow }) {
  const { READY = 0, FAILED = 0, ERASED = 0, UPLOADING = 0 } = applications
  const read = countAll(applications) - FAILED - ERASED - UPLOADING
  return (
    <span className="shrink-0 text-right text-small">
      <span className="block">{READY ? `${READY} waiting for you` : read ? 'All decided' : 'Nothing to decide'}</span>
      <span className="text-muted">
        {count(read, 'resume')} read
        {FAILED > 0 && `, ${FAILED} failed`}
      </span>
    </span>
  )
}

function Live({ batch: { _id, applications } }: { batch: BatchRow }) {
  const progress = useProgress(_id)
  const total = progress?.total ?? countAll(applications)
  const done = progress ? progress.ready + progress.failed : total - countUnread(applications)
  return (
    <span className="w-32 shrink-0 text-right text-small">
      Read {done} of {total}
      <span className="mt-1 block h-1 overflow-hidden bg-line">
        <span className="block h-full origin-left bg-film transition-transform duration-350" style={{ transform: `scaleX(${done / total})` }} />
      </span>
    </span>
  )
}
