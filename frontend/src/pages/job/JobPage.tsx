// One job: what it asks for, a place to add resumes, and everybody who applied.
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useJob, type JobDetail } from '../../lib/api.ts'
import { useSession } from '../../lib/auth.ts'
import { Button } from '../../ui/Button.tsx'
import { Drawer } from '../../ui/Drawer.tsx'
import { Panel } from '../../ui/Panel.tsx'
import { Loading, Problem } from '../../ui/States.tsx'
import { Weight } from '../../ui/Weight.tsx'
import { JobForm } from '../jobs/JobForm.tsx'
import { AddResumes } from './AddResumes.tsx'
import { Candidates } from './Candidates.tsx'

export function JobPage() {
  const { id } = useParams()
  const { data: job, error, refetch } = useJob(id!)
  const [editing, setEditing] = useState(false)
  const isAdmin = useSession()?.role === 'admin'

  if (error && !job) return <Problem error={error} onRetry={() => void refetch()} />
  if (!job) return <Loading />
  return (
    <>
      <title>{`${job.title} · Inference`}</title>
      <Link to="/app/jobs" className="label text-muted hover:text-film">
        All jobs
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-4 pt-3 pb-8">
        <h1 className="text-section">
          {job.title}
          {job.status === 'CLOSED' && <span className="ml-4 inline-block rounded-control bg-sunken px-2 py-0.5 align-middle text-small tracking-normal text-muted">Closed</span>}
        </h1>
        {isAdmin && (
          <Button look="outline" onClick={() => setEditing(true)}>
            Edit job
          </Button>
        )}
      </div>

      <div className="grid gap-2 lg:grid-cols-12">
        <Rubric job={job} />
        <AddResumes job={job} />
        <Candidates job={job} />
      </div>

      {editing && (
        <Drawer title="Edit job" onClose={() => setEditing(false)}>
          <JobForm job={job} onSaved={() => setEditing(false)} />
        </Drawer>
      )}
    </>
  )
}

function Rubric({ job: { description, rubric } }: { job: JobDetail }) {
  return (
    <Panel title="What it asks for" side={<span className="font-mono text-label text-muted">Rubric v{rubric.version}</span>} className="lg:col-span-7">
      <ul className="border-t border-line">
        {rubric.criteria.map(({ id, label, description, weight, required }) => (
          <li key={id} className="flex items-start justify-between gap-6 border-b border-line py-3">
            <div>
              <h3 className="font-medium">
                {label}
                {required && <span className="ml-2.5 inline-block rounded-control border border-line px-1.5 text-small font-normal whitespace-nowrap text-muted">Must have</span>}
              </h3>
              <p className="text-small text-muted">{description}</p>
            </div>
            <span className="mt-1.5">
              <Weight weight={weight} />
            </span>
          </li>
        ))}
      </ul>
      <details className="group mt-4">
        <summary className="label w-fit cursor-pointer list-none hover:text-film">
          <span className="group-open:hidden">Read the job description</span>
          <span className="hidden group-open:inline">Hide the job description</span>
        </summary>
        <p className="mt-3 max-w-[68ch] whitespace-pre-line">{description}</p>
      </details>
    </Panel>
  )
}
