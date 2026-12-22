// The drop zone. Choosing files, sending them and watching them being read all happen in this one panel.
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { MAX_FILES } from '../../../../shared/types.ts'
import { api, countUnread, type JobDetail } from '../../lib/api.ts'
import { count, when } from '../../lib/format.ts'
import { useProgress, type Progress } from '../../lib/progress.ts'
import { recorded } from '../../lib/recorded.ts'
import { sortFiles, uploadResumes, type Refused } from '../../lib/upload.ts'
import { Blocks } from '../../ui/Blocks.tsx'
import { Button, ButtonLink } from '../../ui/Button.tsx'
import { DropZone } from '../../ui/DropZone.tsx'
import { Panel } from '../../ui/Panel.tsx'
import { Problem } from '../../ui/States.tsx'

export function AddResumes({ job }: { job: JobDetail }) {
  const [files, setFiles] = useState<File[]>([])
  const [refused, setRefused] = useState<Refused[]>([])
  const [sent, setSent] = useState(0)
  const [started, setStarted] = useState<string>() // the batch this panel follows
  const queries = useQueryClient()

  const upload = useMutation({
    mutationFn: () => uploadResumes(job._id, files, setSent),
    onSuccess: async ({ batchId, queued, refused }) => {
      setRefused((earlier) => [...earlier, ...refused])
      setFiles([])
      if (queued) setStarted(batchId)
      await queries.invalidateQueries()
    },
  })

  // Somebody who opens the page in the middle of a run sees it too.
  const running = job.recentBatches.find(({ applications }) => countUnread(applications) > 0)?._id
  const batchId = started ?? running
  const busy = job.status === 'OPEN' && (upload.isPending || (files.length === 0 && batchId !== undefined))

  function choose(chosen: FileList) {
    const { good, refused } = sortFiles([...files, ...chosen])
    setFiles(good)
    setRefused(refused)
    setSent(0)
  }

  return (
    <Panel title={busy ? 'This batch' : 'Add resumes'} dark={busy} className="flex flex-col lg:col-span-5">
      {job.status === 'CLOSED' ? (
        <p className="text-muted">This job is closed, so it takes no new resumes.</p>
      ) : recorded ? (
        <div className="flex flex-1 flex-col justify-between gap-6 rounded-control border border-dashed border-muted bg-ground p-5">
          <p>
            Here you would drop up to {MAX_FILES} resumes and watch them being read. This public site has no server to read them.
            <span className="mt-2 block text-muted">Your browser can still X-ray one PDF for hidden text. The file stays on your computer.</span>
          </p>
          <ButtonLink to="/xray" className="self-start">X-ray your own PDF</ButtonLink>
        </div>
      ) : upload.isPending ? (
        <div role="status" className="flex flex-1 flex-col justify-between gap-6">
          <Blocks label={`${sent} of ${files.length} sent`} colours={files.map((_, i) => (i < sent ? 'bg-ink' : 'bg-line'))} />
          <p>
            Sent {sent} of {files.length}
          </p>
        </div>
      ) : files.length > 0 ? (
        <div className="flex flex-1 flex-col justify-between gap-6">
          <ul className="max-h-64 overflow-y-auto border-y border-line">
            {files.map(({ name }, i) => (
              <li key={i} className="truncate border-b border-line py-2 last:border-0">
                {name}
              </li>
            ))}
          </ul>
          {upload.error && <Problem error={upload.error} />}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => upload.mutate()}>Queue {count(files.length, 'resume')}</Button>
            <Button look="outline" onClick={() => setFiles([])}>
              Clear
            </Button>
          </div>
        </div>
      ) : batchId ? (
        <Reading key={batchId} batchId={batchId} onDone={() => setStarted(undefined)} />
      ) : (
        <DropZone multiple title="Drop PDFs here" hint={`Up to ${MAX_FILES} at a time, 10 MB and 10 pages each. File names stay on this computer.`} onChoose={choose} />
      )}
      {refused.length > 0 && (
        <div role="alert" className="mt-5 rounded-control bg-hidden-soft p-4 text-small text-hidden">
          <p className="font-medium">{count(refused.length, 'file')} left out</p>
          <ul className="mt-1">
            {refused.map(({ name, problem }, i) => (
              <li key={i} className="break-words">
                {name}: {problem}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  )
}

function Reading({ batchId, onDone }: { batchId: string; onDone: () => void }) {
  const progress = useProgress(batchId)
  const queries = useQueryClient()
  const retry = useMutation({ mutationFn: () => api('POST', `/batches/${encodeURIComponent(batchId)}/retry`) })
  const finished = progress ? progress.ready + progress.failed : 0

  // Each finished resume belongs in the table below
  useEffect(() => {
    if (finished) void queries.invalidateQueries()
  }, [finished, queries])

  if (!progress) return <p role="status">Queued. The first resume is being opened.</p>
  const { total, parsed, ready, failed, pausedUntil } = progress
  const done = finished >= total
  return (
    <div className="flex flex-1 flex-col justify-between gap-6">
      <div>
        <p role="status" className="text-title">
          {done ? 'All read' : `Read ${finished} of ${total}`}
          <span className="block text-muted">{done ? `${ready} ready for you${failed ? `, ${failed} failed` : ''}` : 'You can leave this page'}</span>
        </p>
        <div className="mt-6">
          <Blocks label={`${ready} read, ${failed} failed, ${total - finished} to go`} colours={coloursOf(progress)} />
        </div>
      </div>
      {pausedUntil && !done && (
        <p className="rounded-control bg-partial-soft p-4 text-partial">
          Paused until {when(pausedUntil)}. The model’s limit is used up, and reading goes on by itself after that.
        </p>
      )}
      {done ? (
        <div className="flex flex-wrap gap-2">
          <Button look="outline" onClick={onDone}>
            Add more
          </Button>
          {failed > 0 && (
            <Button look="outline" disabled={retry.isPending} onClick={() => retry.mutate()}>
              Read the failed {failed === 1 ? 'one' : failed} again
            </Button>
          )}
        </div>
      ) : (
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-small text-muted">
          <Key colour="bg-film">Person hidden, {parsed - ready} waiting for quotes</Key>
          <Key colour="bg-found">Read</Key>
        </ul>
      )}
      {retry.error && <Problem error={retry.error} />}
    </div>
  )
}

const coloursOf = ({ total, parsed, ready, failed }: Progress) => [
  ...Array<string>(ready).fill('bg-found'),
  ...Array<string>(parsed - ready).fill('bg-film'),
  ...Array<string>(failed).fill('bg-hidden'),
  ...Array<string>(total - parsed - failed).fill('bg-line'),
]

function Key({ colour, children }: { colour: string; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      <span className={`size-2.5 ${colour}`} />
      {children}
    </li>
  )
}
