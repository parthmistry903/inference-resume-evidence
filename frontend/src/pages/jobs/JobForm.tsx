// Creates a job, or edits one: its text and its rubric of 4 to 8 criteria.
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import type { Criterion, JobInput } from '../../../../shared/types.ts'
import { saveJob, type JobRow } from '../../lib/api.ts'
import { count } from '../../lib/format.ts'
import { Button } from '../../ui/Button.tsx'
import { Problem } from '../../ui/States.tsx'
import { WeightPicker } from '../../ui/Weight.tsx'

const MIN = 4
const MAX = 8
const newCriterion = (): Criterion => ({ id: crypto.randomUUID(), label: '', description: '', weight: 3, required: false })
const wording = (criteria: Criterion[]) => JSON.stringify(criteria.map(({ id, label, description }) => [id, label.trim(), description.trim()]).sort())

const field = 'mt-1.5 block w-full rounded-control border border-line bg-surface px-3 py-2.5 hover:border-muted'

export function JobForm({ job, onSaved }: { job?: JobRow; onSaved: (job: { _id: string }) => void }) {
  const [input, setInput] = useState<JobInput>(
    job ? { title: job.title, description: job.description, status: job.status, criteria: job.rubric.criteria } : { title: '', description: '', status: 'OPEN', criteria: Array.from({ length: MIN }, newCriterion) },
  )
  const queries = useQueryClient()
  const save = useMutation({
    mutationFn: () => saveJob(job?._id, input),
    onSuccess: async (saved) => {
      await queries.invalidateQueries() // the rubric changes numbers on every screen
      onSaved(saved)
    },
  })

  const { criteria } = input
  const total = criteria.reduce((sum, { weight }) => sum + weight, 0)
  const change = (id: string, part: Partial<Criterion>) => setInput({ ...input, criteria: criteria.map((criterion) => (criterion.id === id ? { ...criterion, ...part } : criterion)) })

  function submit(event: FormEvent) {
    event.preventDefault() // the browser has already checked the fields
    save.mutate()
  }

  return (
    <form onSubmit={submit} className="grid gap-6">
      <label>
        Title
        <input value={input.title} onChange={(event) => setInput({ ...input, title: event.target.value })} required maxLength={150} className={field} />
      </label>
      <label>
        Full job description
        <textarea value={input.description} onChange={(event) => setInput({ ...input, description: event.target.value })} required minLength={100} maxLength={20_000} rows={6} className={field} />
        <span className="mt-1 block text-small text-muted">At least 100 letters. Candidates should know what they are measured against.</span>
      </label>

      <fieldset>
        <legend className="text-panel">Criteria</legend>
        <p className="mt-1 text-muted">Four to eight. Describe what a resume has to show, not only a keyword.</p>
        <ol className="mt-4 grid gap-2">
          {criteria.map(({ id, label, description, weight, required }, i) => (
            <li key={id} className="grid gap-4 rounded-panel border border-line bg-ground p-4">
              <label>
                Criterion {i + 1}
                <input value={label} onChange={(event) => change(id, { label: event.target.value })} required maxLength={100} placeholder="Node.js in production" className={field} />
              </label>
              <label>
                What counts as evidence
                <input value={description} onChange={(event) => change(id, { description: event.target.value })} required maxLength={1000} placeholder="Has run Node.js services that customers used" className={field} />
              </label>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <WeightPicker name={id} weight={weight} onPick={(weight) => change(id, { weight })} />
                <span className="text-small text-muted tabular-nums">{Math.round((100 * weight) / total)}% of coverage</span>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={required} onChange={(event) => change(id, { required: event.target.checked })} className="size-4 accent-ink" />
                  Must have
                </label>
                {criteria.length > MIN && (
                  <button type="button" onClick={() => setInput({ ...input, criteria: criteria.filter((criterion) => criterion.id !== id) })} className="ml-auto text-muted hover:text-hidden">
                    Remove<span className="sr-only"> criterion {i + 1}</span>
                  </button>
                )}
              </div>
            </li>
          ))}
        </ol>
        {criteria.length < MAX && (
          <Button look="outline" className="mt-2" onClick={() => setInput({ ...input, criteria: [...criteria, newCriterion()] })}>
            Add a criterion
          </Button>
        )}
      </fieldset>

      {job && (
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={input.status === 'OPEN'} onChange={(event) => setInput({ ...input, status: event.target.checked ? 'OPEN' : 'CLOSED' })} className="size-4 accent-ink" />
          Open for new resumes
        </label>
      )}
      {job && <Effect job={job} criteria={criteria} />}
      {save.error && <Problem error={save.error} />}
      <Button type="submit" disabled={save.isPending} className="justify-self-start">
        {save.isPending ? 'Saving…' : job ? 'Save changes' : 'Create job'}
      </Button>
    </form>
  )
}

// Says what saving will do to resumes nobody has decided on. The rules are in ARCHITECTURE.md, section 6.5.
function Effect({ job, criteria }: { job: JobRow; criteria: Criterion[] }) {
  const old = job.rubric.criteria
  if (JSON.stringify(old) === JSON.stringify(criteria)) return null
  const waiting = count(job.applications.READY ?? 0, 'waiting resume')
  return (
    <p role="status" className="rounded-panel bg-film-soft p-4">
      {wording(old) === wording(criteria) ? `Saving recalculates the coverage of ${waiting}.` : `The criteria changed, so saving reads ${waiting} again.`} Resumes with a decision stay as they are.
    </p>
  )
}
