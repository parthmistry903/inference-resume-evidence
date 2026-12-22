// Program 2 of 3. Opens each resume. It has no internet access, because a resume is an untrusted file.
import { createHash } from 'node:crypto'
import { Application } from '../../shared/types.ts'
import { pdfProblem } from './engines/pdf.ts'
import { applications } from './services/db.ts'
import { consume, send } from './services/queue.ts'
import { peekPdf, readPdf } from './services/storage.ts'

export async function parseResume(applicationId: string) {
  const application = await applications.findOne({ _id: applicationId })
  if (application?.status === 'QUEUED') {
    const found = Application.partial().parse(await readResume(applicationId))
    // Saved only if it is still QUEUED: the person may have been erased while we worked.
    await applications.updateOne({ _id: applicationId, status: 'QUEUED' }, { $set: found })
  }
  // Always sent, even when the work was done before: the last run may have crashed right here.
  // A failed file is passed on too, because only the worker can update live progress.
  await send('extract', applicationId)
}

async function readResume(applicationId: string): Promise<Partial<Application>> {
  const problem = pdfProblem(await peekPdf(applicationId))
  if (problem) return { status: 'FAILED', failure: problem }
  const bytes = await readPdf(applicationId)
  // P2 finds hidden text and masks personal details here.
  return { status: 'PARSED', digest: createHash('sha256').update(bytes).digest('hex') }
}

if (import.meta.main) await consume('parse', parseResume)
