// The ledger: one signed record for every step, each tied to the one before, with a locked copy in S3.
import { isDeepStrictEqual } from 'node:util'
import { setTimeout as sleep } from 'node:timers/promises'
import { FIRST_PREV_HASH, hashOf, verifyChain, type Problem } from '../../../shared/chain.ts'
import { LedgerRecord } from '../../../shared/types.ts'
import { ignoreDuplicate, ledger } from './db.ts'
import { ledgerPublicKey, signText } from './keys.ts'
import { hasCopy, listCopies, readCopy, saveCopy } from './storage.ts'

const withoutId = { projection: { _id: 0 } }

// Adds a record and returns it. Doing it again changes nothing and returns the first one.
// `part` tells apart records of the same event, such as two decisions about one resume.
export async function record(event: LedgerRecord['event'], applicationId: string, data: LedgerRecord['data'], part?: string): Promise<LedgerRecord> {
  const key = [applicationId, event, part].filter(Boolean).join(':')
  for (;;) {
    const existing = await ledger.findOne({ key }, withoutId)
    if (existing) {
      // The program may have crashed between the database and S3.
      if (!(await hasCopy(existing.seq))) await saveCopy(existing)
      return existing
    }
    const last = await ledger.findOne({}, { ...withoutId, sort: { seq: -1 } })
    const content = { seq: (last?.seq ?? 0) + 1, key, event, applicationId, at: new Date().toISOString(), data, prevHash: last?.hash ?? FIRST_PREV_HASH }
    const hash = await hashOf(content)
    const next = LedgerRecord.parse({ ...content, hash, signature: await signText(hash) })
    // If another program took this number first, the unique index refuses ours. The next round
    // finds either our own record or a new last one.
    await ledger.insertOne({ ...next }).catch(ignoreDuplicate)
  }
}

// Newest first, 100 at a time. `before` is the last seq of the page before.
export const listRecords = (before = Infinity) =>
  ledger.find({ seq: { $lt: before } }, withoutId).sort({ seq: -1 }).limit(100).toArray()

// Checks the chain itself, then every record against its locked copy.
// shortcut: reads the whole ledger each time, start from the last verified record when that takes too long
export async function verifyLedger() {
  // Copies first: a record always exists before its copy, so a copy without a record was deleted from the database.
  const copiesBefore = await listCopies()
  let copies = copiesBefore
  const records = await ledger.find({}, withoutId).sort({ seq: 1 }).toArray()
  if (records.some(({ seq }) => !copiesBefore.has(seq))) {
    await sleep(2000) // a record written a moment ago may still be on its way to S3
    copies = new Map([...(await listCopies()), ...copiesBefore])
  }

  const problems: Problem[] = await verifyChain(records, await ledgerPublicKey())
  const compared = await Promise.all(
    records.map(async (record): Promise<Problem | undefined> => {
      const version = copies.get(record.seq)
      if (!version) return { seq: record.seq, problem: 'NO_COPY' }
      if (!isDeepStrictEqual(await readCopy(record.seq, version), record)) return { seq: record.seq, problem: 'DIFFERS_FROM_COPY' }
    }),
  )
  problems.push(...compared.filter((problem) => problem !== undefined))
  // Deleting the newest records leaves a chain that looks complete. Only the copies know there was more.
  // Not the second list: it may hold copies of records that were written after we read them.
  const newest = records.at(-1)?.seq ?? 0
  for (const seq of copiesBefore.keys()) if (seq > newest) problems.push({ seq, problem: 'DELETED' })
  return { ok: !problems.length, checked: records.length, problems: problems.sort((a, b) => a.seq - b.seq) }
}

// Runs when the API starts. The queues repeat a message after a crash, but nobody repeats a decision for sure.
export async function repairCopies() {
  const copies = await listCopies()
  const records = await ledger.find({}, withoutId).toArray()
  for (const record of records) if (!copies.has(record.seq)) await saveCopy(record)
}
