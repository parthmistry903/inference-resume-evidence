// Program 2 of 3. Opens each resume. It has no internet access, because a resume is an untrusted file.
import { createHash } from 'node:crypto'
import { Application } from '../../shared/types.ts'
import { bandOf } from './engines/integrity.ts'
import { pdfProblem } from './engines/pdf.ts'
import { readResume } from './engines/resume.ts'
import { textOf } from './engines/sections.ts'
import { flagCopies, saveSignature } from './services/copies.ts'
import { applications } from './services/db.ts'
import { consume, send } from './services/queue.ts'
import { peekPdf, readPdf, savePage } from './services/storage.ts'
import { deletePerson, readPerson, savePerson } from './services/vault.ts'

export async function parseResume(applicationId: string) {
  const application = await applications.findOne({ _id: applicationId })
  if (application?.status === 'QUEUED') {
    const found = Application.partial().parse(await processResume(applicationId))
    // Saved only if it is still QUEUED: the person may have been erased while we worked.
    await applications.updateOne({ _id: applicationId, status: 'QUEUED' }, { $set: found })
  }
  // Everything below is always done, even when the work was done before: the last run may have crashed right here.
  if (await applications.findOne({ _id: applicationId, status: 'ERASED' })) await deletePerson(applicationId)
  else await flagCopies(applicationId)
  // A failed file is passed on too, because only the worker can update live progress.
  await send('extract', applicationId)
}

// Saves the personal part in the vault and returns the part that may be seen by everyone else.
async function processResume(applicationId: string): Promise<Partial<Application>> {
  const problem = pdfProblem(await peekPdf(applicationId))
  if (problem) return { status: 'FAILED', failure: problem }
  const bytes = await readPdf(applicationId)
  const known = await readPerson(applicationId) // the ATS may have sent the name
  const resume = await readResume(bytes, known?.name ?? null, new Date())
  if (typeof resume === 'string') return { status: 'FAILED', failure: resume }

  const { masked, lines, findings, signals, images } = resume
  const { name, email, phone, nameFound } = masked
  await Promise.all(images.map((png, i) => savePage(applicationId, i + 1, png)))
  await savePerson(applicationId, { name, email, phone, lines, hiddenText: findings.map(({ text }) => text), notes: [] })
  await saveSignature(applicationId, masked.lines.map(textOf).join(' '), name, email)
  return {
    status: 'PARSED',
    digest: createHash('sha256').update(bytes).digest('hex'),
    nameFound,
    lines: masked.lines,
    hidden: findings.map(({ page, box, wordCount, reason }) => ({ page, box, wordCount, reason })),
    signals,
    band: bandOf(signals),
  }
}

if (import.meta.main) await consume('parse', parseResume)
