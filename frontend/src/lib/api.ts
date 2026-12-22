// Every call to our API, and the shape of each answer. The routes are described in ARCHITECTURE.md, section 7.
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { Application, Batch, Job, JobInput, Status } from '../../../shared/types.ts'
import { idToken } from './auth.ts'

export class ApiError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

export async function api<T>(method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: { authorization: `Bearer ${await idToken()}`, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw new ApiError('OFFLINE', 'The server did not answer. Check that it is running, then try again.')
  })
  const answer = (await response.json().catch(() => ({}))) as T & { error?: { code: string; message: string } }
  if (!response.ok) throw new ApiError(answer.error?.code ?? 'INTERNAL', answer.error?.message ?? 'The server could not answer. Try again in a moment.')
  return answer
}

// ---- Shapes ----

// JSON has no dates, so they arrive as text
type Json<T> = T extends Date ? string : T extends (infer Item)[] ? Json<Item>[] : T extends object ? { [Key in keyof T]: Json<T[Key]> } : T

export type Counts = Partial<Record<Status, number>>
export type JobRow = Json<Job> & { applications: Counts }
export type BatchRow = Json<Batch> & { applications: Counts; jobTitle?: string }
export type JobDetail = JobRow & { recentBatches: BatchRow[] }
export type Band = NonNullable<Application['band']>
export type Overview = { openJobs: number; applications: Counts; waitingByBand: Partial<Record<Band, number>>; recentBatches: BatchRow[] }
export type Candidate = Json<
  Pick<Application, '_id' | 'batchId' | 'status' | 'createdAt' | 'failure' | 'band' | 'nameFound' | 'rubricVersion' | 'coverage' | 'extractedBy' | 'decision'> & {
    name: string | null
    results?: Pick<NonNullable<Application['results']>[number], 'criterionId' | 'status'>[]
  }
>
type CandidatePage = { total: number; pageSize: number; applications: Candidate[] }

export const countAll = (counts: Counts) => Object.values(counts).reduce((sum, count) => sum + count, 0)
export const countUnread = ({ QUEUED = 0, PARSED = 0 }: Counts) => QUEUED + PARSED

// ---- Reading and changing ----

export const useOverview = () => useQuery({ queryKey: ['overview'], queryFn: () => api<Overview>('GET', '/overview') })
export const useJobs = () => useQuery({ queryKey: ['jobs'], queryFn: () => api<JobRow[]>('GET', '/jobs') })
export const useJob = (id: string) => useQuery({ queryKey: ['job', id], queryFn: () => api<JobDetail>('GET', `/jobs/${id}`) })
export const useCandidates = (jobId: string, filter: URLSearchParams) =>
  useQuery({
    queryKey: ['candidates', jobId, filter.toString()],
    queryFn: () => api<CandidatePage>('GET', `/jobs/${jobId}/applications?${filter}`),
    placeholderData: keepPreviousData, // the table stays while the next page loads
  })

export const saveJob = (id: string | undefined, job: JobInput) => (id ? api<Json<Job>>('PUT', `/jobs/${id}`, job) : api<Json<Job>>('POST', '/jobs', job))
