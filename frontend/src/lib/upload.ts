// Sends resumes: ask for one link per file, send each file straight to S3, then start the batch.
import { MAX_FILE_BYTES, MAX_FILES } from '../../../shared/types.ts'
import { api } from './api.ts'

export type Refused = { name: string; problem: string }

// Finds what the server would refuse anyway, before anything is sent
export function sortFiles(files: File[]) {
  const problemOf = ({ name, size }: File, i: number) => {
    if (!name.toLowerCase().endsWith('.pdf')) return 'Only PDF files can be read'
    if (size === 0) return 'The file is empty'
    if (size > MAX_FILE_BYTES) return 'The file is larger than 10 MB'
    if (i >= MAX_FILES) return `A batch holds ${MAX_FILES} resumes. Add this one to the next batch`
  }
  const good: File[] = []
  const refused: Refused[] = []
  for (const file of files) {
    const problem = problemOf(file, good.length)
    if (problem) refused.push({ name: file.name, problem })
    else good.push(file)
  }
  return { good, refused }
}

export async function uploadResumes(jobId: string, files: File[], onSent: (sent: number) => void) {
  // Sizes only. A file name often holds the candidate's name, so it never leaves this browser.
  const { batchId, uploads } = await api<{ batchId: string; uploads: { applicationId: string; url: string }[] }>('POST', `/jobs/${jobId}/batches`, { fileSizes: files.map((file) => file.size) })
  let sent = 0
  // One failed upload must not stop the others: the server checks each file when the batch starts.
  await Promise.allSettled(uploads.map(async ({ url }, i) => {
    await fetch(url, { method: 'PUT', body: files[i] })
    onSent(++sent)
  }))
  const { queued, rejected } = await api<{ queued: number; rejected: { applicationId: string; problem: string }[] }>('POST', `/batches/${batchId}/start`)
  const refused = rejected.map(({ applicationId, problem }) => ({ name: files[uploads.findIndex((upload) => upload.applicationId === applicationId)]!.name, problem }))
  return { batchId, queued, refused }
}
