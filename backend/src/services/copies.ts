// Finds other applications with the same resume text, and tells the recruiter about both.
import { bandOf } from '../engines/integrity.ts'
import { bandKeys, isCopy, minhash, similarity } from '../engines/minhash.ts'
import { Signal, Signature } from '../../../shared/types.ts'
import { applications, signatures } from './db.ts'
import { keyedHash } from './keys.ts'

export async function saveSignature(applicationId: string, maskedText: string, name: string | null, email: string | null) {
  const numbers = minhash(maskedText)
  const signature = Signature.parse({
    applicationId,
    minhash: numbers,
    bandKeys: bandKeys(numbers),
    nameHash: name && (await keyedHash(name.toLowerCase())),
    emailHash: email && (await keyedHash(email.toLowerCase())),
  })
  await signatures.replaceOne({ applicationId }, signature, { upsert: true })
}

// Runs after this resume and its signature are saved. If a copy is being read at the same moment,
// whichever of the two gets here last sees both, so neither is missed.
export async function flagCopies(applicationId: string) {
  const own = await signatures.findOne({ applicationId })
  if (!own) return
  const similar = await signatures.find({ bandKeys: { $in: own.bandKeys }, applicationId: { $ne: applicationId } }).toArray()
  for (const other of similar.filter((other) => isCopy(own, other))) {
    const percent = Math.round(similarity(own.minhash, other.minhash) * 100)
    await addSignal(applicationId, other.applicationId, percent)
    await addSignal(other.applicationId, applicationId, percent)
  }
}

// One signal per resume, however many copies there are. A decided resume stays as it was.
async function addSignal(applicationId: string, otherId: string, percent: number) {
  const open = { _id: applicationId, status: { $in: ['PARSED' as const, 'READY' as const] }, 'signals.kind': { $ne: 'REUSED_TEMPLATE' as const } }
  const application = await applications.findOne(open)
  if (!application) return
  const detail = `${percent}% of the text is the same as application ${otherId}, from a different person`
  const signals = [...(application.signals ?? []), Signal.parse({ kind: 'REUSED_TEMPLATE', strength: 'strong', detail })]
  await applications.updateOne(open, { $set: { signals, band: bandOf(signals) } })
}
