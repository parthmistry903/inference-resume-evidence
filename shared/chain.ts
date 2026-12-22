// The ledger chain: how a record is hashed, and how anyone can check it.
// Uses only the crypto that Node and every browser share, so the public site runs this same file.
import type { LedgerContent, LedgerRecord } from './types.ts'

export const FIRST_PREV_HASH = '0'.repeat(64)

export type Problem = {
  seq: number
  problem: 'CHANGED' | 'BROKEN_LINK' | 'BAD_SIGNATURE' | 'DIFFERS_FROM_COPY' | 'NO_COPY' | 'DELETED'
}

const bytesOf = (text: string) => new TextEncoder().encode(text)

// A list with a fixed order, so the same record gives the same hash on every machine.
export async function hashOf({ seq, key, event, applicationId, at, data, prevHash }: LedgerContent) {
  const fields = Object.keys(data).sort().map((name) => [name, data[name]])
  const text = JSON.stringify([seq, key, event, applicationId, at, fields, prevHash])
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytesOf(text))).toHex()
}

// Checks every hash, every link to the record before, and every signature. `publicKey` is base64.
export async function verifyChain(records: LedgerRecord[], publicKey: string): Promise<Problem[]> {
  const curve = { name: 'ECDSA', namedCurve: 'P-256' }
  const key = await crypto.subtle.importKey('spki', Uint8Array.fromBase64(publicKey), curve, false, ['verify'])
  const problems: Problem[] = []
  let prevHash = FIRST_PREV_HASH
  let expectedSeq = 1
  for (const record of records) {
    const { seq, signature } = record
    for (; expectedSeq < seq; expectedSeq++) problems.push({ seq: expectedSeq, problem: 'DELETED' })
    const hash = await hashOf(record)
    if (hash !== record.hash) problems.push({ seq, problem: 'CHANGED' })
    if (record.prevHash !== prevHash) problems.push({ seq, problem: 'BROKEN_LINK' })
    if (!(await isSigned(hash, signature, key))) problems.push({ seq, problem: 'BAD_SIGNATURE' })
    // The recalculated hash, not the stored one: changing a record also breaks the link after it.
    prevHash = hash
    expectedSeq = seq + 1
  }
  return problems
}

async function isSigned(hash: string, signature: string, key: CryptoKey) {
  try {
    return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, Uint8Array.fromBase64(signature), bytesOf(hash))
  } catch {
    return false // not even base64
  }
}
