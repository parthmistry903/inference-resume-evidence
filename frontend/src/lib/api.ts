// Every call to our API, and the shape of each answer. The routes are described in ARCHITECTURE.md, section 7.
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import type { Application, Batch, DecisionInput, Job, JobInput, LedgerRecord, Person, Status } from '../../../shared/types.ts'
import type { Problem } from '../../../shared/chain.ts'
import type { z } from 'zod'
import { idToken } from './auth.ts'

export class ApiError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

export async function api<T>(method: Method, path: string, body?: unknown) {
  return (await (await request(method, path, body)).json()) as T
}

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE'

async function request(method: Method, path: string, body?: unknown) {
  const response = await fetch(`/api${path}`, {
    method,
    headers: { authorization: `Bearer ${await idToken()}`, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw new ApiError('OFFLINE', 'The server did not answer. Check that it is running, then try again.')
  })
  if (response.ok) return response
  const { error } = (await response.json().catch(() => ({}))) as { error?: { code: string; message: string } }
  throw new ApiError(error?.code ?? 'INTERNAL', error?.message ?? 'The server could not answer. Try again in a moment.')
}

// ---- Shapes ----

// JSON has no dates, so they arrive as text
type Json<T> = T extends Date ? string : T extends object ? { [Key in keyof T]: Json<T[Key]> } : T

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
export type Card = Json<Application> & { job: { title: string; status: Job['status']; rubricVersion: number }; person: Pick<Person, 'name' | 'email' | 'phone' | 'hiddenText' | 'notes'> }
export type Verdict = { ok: boolean; checked: number; problems: Problem[] }
type LedgerPage = { total: number; records: LedgerRecord[] }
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

export const useCard = (id: string) =>
  useQuery({
    queryKey: ['card', id],
    queryFn: () => api<Card>('GET', `/applications/${id}`),
    retry: (failures, error) => failures < 1 && (error as ApiError).code !== 'ERASED',
    refetchInterval: ({ state }) => state.data && countUnread({ [state.data.status]: 1 }) > 0 && 2000, // until it has been read
  })

// The picture of one page. It needs the login header, so an <img> can't load it by itself.
export const usePage = (id: string, page: number) =>
  useQuery({
    queryKey: ['page', id, page],
    queryFn: async () => `data:image/png;base64,${new Uint8Array(await (await request('GET', `/applications/${id}/pages/${page}`)).arrayBuffer()).toBase64()}`,
    staleTime: Infinity,
    gcTime: 0, // forgotten as soon as the screen closes, so nothing outlives an erasure
  })

export const useLedger = () =>
  useInfiniteQuery({
    queryKey: ['ledger'],
    queryFn: ({ pageParam }) => api<LedgerPage>('GET', `/ledger${pageParam ? `?before=${pageParam}` : ''}`),
    initialPageParam: 0,
    getNextPageParam: ({ records }) => ((records.at(-1)?.seq ?? 1) > 1 ? records.at(-1)!.seq : undefined),
  })

export const decide = (id: string, decision: z.input<typeof DecisionInput>) => api('POST', `/applications/${id}/decision`, decision)
export const erase = (id: string) => api('DELETE', `/applications/${id}/person`)
export const saveJob = (id: string | undefined, job: JobInput) => (id ? api<Json<Job>>('PUT', `/jobs/${id}`, job) : api<Json<Job>>('POST', '/jobs', job))
