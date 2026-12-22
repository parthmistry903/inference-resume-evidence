// All jobs as a list. A talent lead can add one.
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { countAll, useJobs } from '../../lib/api.ts'
import { useSession } from '../../lib/auth.ts'
import { count } from '../../lib/format.ts'
import { Button } from '../../ui/Button.tsx'
import { Drawer } from '../../ui/Drawer.tsx'
import { Icon } from '../../ui/Icon.tsx'
import { Empty, Loading, Problem } from '../../ui/States.tsx'
import { JobForm } from './JobForm.tsx'

export function Jobs() {
  const { data: jobs, error, refetch } = useJobs()
  const [creating, setCreating] = useState(false)
  const isAdmin = useSession()?.role === 'admin'
  const navigate = useNavigate()

  return (
    <>
      <title>Jobs · Inference</title>
      <div className="flex flex-wrap items-end justify-between gap-4 pb-8">
        <h1 className="text-section">Jobs</h1>
        {isAdmin ? <Button onClick={() => setCreating(true)}>New job</Button> : <p className="text-small text-muted">A talent lead creates jobs.</p>}
      </div>

      {error && !jobs ? (
        <Problem error={error} onRetry={() => void refetch()} />
      ) : !jobs ? (
        <Loading />
      ) : jobs.length === 0 ? (
        <Empty title="No jobs yet">A job holds the criteria that resumes are checked against. {isAdmin ? 'Create the first one.' : 'Ask a talent lead to create one.'}</Empty>
      ) : (
        <ul className="border-t border-line">
          {jobs.map(({ _id, title, status, rubric, applications }) => (
            <li key={_id} className="border-b border-line">
              <Link to={`/app/jobs/${_id}`} className="group grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 py-5 md:grid-cols-[5fr_4fr_auto_16px] md:gap-x-10">
                <span>
                  <span className="text-panel group-hover:text-film">{title}</span>
                  {status === 'CLOSED' && <span className="ml-3 rounded-control bg-sunken px-2 py-0.5 text-small text-muted">Closed</span>}
                  <span className="mt-1 block text-small text-muted">
                    {rubric.criteria
                      .filter(({ required }) => required)
                      .map(({ label }) => label)
                      .join(', ') || 'No must-haves'}
                  </span>
                </span>
                <span className="text-small text-muted max-md:hidden">
                  {count(countAll(applications), 'resume')}, {applications.DECIDED ?? 0} decided
                </span>
                <span className="text-right">
                  <span className="block text-title tabular-nums">{applications.READY ?? 0}</span>
                  <span className="text-small text-muted">waiting</span>
                </span>
                <Icon name="arrow" className="size-4 text-muted transition-transform duration-180 group-hover:translate-x-1 group-hover:text-film max-md:hidden" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      {creating && (
        <Drawer title="New job" onClose={() => setCreating(false)}>
          <JobForm onSaved={(job) => void navigate(`/app/jobs/${job._id}`)} />
        </Drawer>
      )}
    </>
  )
}
