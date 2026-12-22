// The ledger: many writers, repeats, and every way of tampering we could think of.
import { randomUUID } from 'node:crypto'
import { DeleteObjectCommand } from '@aws-sdk/client-s3'
import { afterAll, beforeAll, expect, jest, test } from '@jest/globals'
import type { LedgerRecord } from '../../shared/types.ts'
import { ledger } from '../src/services/db.ts'
import { ledgerPublicKey, signText, toP1363 } from '../src/services/keys.ts'
import { record, repairCopies } from '../src/services/ledger.ts'
import { hasCopy, listCopies, s3 } from '../src/services/storage.ts'
import { call, signInAs, startApi, stopApi } from './helpers.ts'

const BUCKET = `${process.env.AWS_NAME_PREFIX}-ledger`
let recruiter: string

beforeAll(async () => {
  await startApi()
  recruiter = await signInAs('recruiter')
})
afterAll(stopApi)

type Verdict = { ok: boolean; checked: number; problems: { seq: number; problem: string }[] }
const verify = async () => (await call<Verdict>(recruiter, 'GET', '/api/ledger/verify')).body
const all = () => ledger.find({}, { projection: { _id: 0 } }).sort({ seq: 1 }).toArray()
const problemsAt = ({ problems }: Verdict, seq: number) => problems.filter((found) => found.seq === seq).map(({ problem }) => problem)

test('twenty parallel writers make one valid chain, each record once', async () => {
  const ids = Array.from({ length: 20 }, () => randomUUID())
  await Promise.all(ids.map((id) => record('INGESTED', id, { digest: 'abc', pages: 1 })))
  const records = await all()
  expect(records.map(({ seq }) => seq)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1))
  expect(new Set(records.map(({ applicationId }) => applicationId))).toEqual(new Set(ids))
  expect(await verify()).toEqual({ ok: true, checked: 20, problems: [] })
}, 60_000)

test('a repeated record adds nothing, even at the same moment, and repairs a missing copy', async () => {
  const id = randomUUID()
  const [first, ...others] = await Promise.all([1, 2, 3].map((pages) => record('INGESTED', id, { pages })))
  for (const other of others) expect(other).toEqual(first)
  expect(await ledger.countDocuments({ applicationId: id })).toBe(1)

  // As if the program died after MongoDB and before S3
  await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: `${first!.seq}.json` })) // only hides it: the locked version stays
  expect(await hasCopy(first!.seq)).toBe(false)
  await record('INGESTED', id, { pages: 9 })
  expect(await hasCopy(first!.seq)).toBe(true)
  expect((await verify()).ok).toBe(true)
})

test('a locked copy cannot be deleted', async () => {
  const VersionId = (await listCopies()).get(1)
  await expect(s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: '1.json', VersionId }))).rejects.toThrow()
})

test('a signature made by KMS is accepted by browser crypto, and only for the same text', async () => {
  const spki = Uint8Array.fromBase64(await ledgerPublicKey())
  const key = await crypto.subtle.importKey('spki', spki, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
  const check = (text: string, signature: string) =>
    crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, Uint8Array.fromBase64(signature), new TextEncoder().encode(text))
  // Many times, because the length of a DER signature changes with its numbers.
  for (let i = 0; i < 40; i++) expect(await check(`text ${i}`, await signText(`text ${i}`))).toBe(true)
  expect(await check('another text', await signText('text'))).toBe(false)
})

test('a short number in a signature is filled up with zeros', () => {
  const der = Uint8Array.from([0x30, 0x26, 0x02, 0x01, 0x05, 0x02, 0x21, 0x00, ...Array<number>(32).fill(0xff)])
  expect(toP1363(der).toString('hex')).toBe('05'.padStart(64, '0') + 'ff'.repeat(32))
})

test('changing any field of any record makes Verify name it', async () => {
  const changes: Partial<LedgerRecord>[] = [
    { event: 'MASKED' },
    { applicationId: 'someone-else' },
    { at: '2020-01-01T00:00:00.000Z' },
    { data: { digest: 'abc', pages: 2 } },
    { prevHash: 'f'.repeat(64) },
    { key: 'another-key' },
    { hash: 'f'.repeat(64) },
    { signature: 'not base64!' },
  ]
  for (const [i, change] of changes.entries()) {
    const seq = i + 2
    const { _id, ...original } = (await ledger.findOne({ seq }))!
    await ledger.updateOne({ _id }, { $set: change })
    const verdict = await verify()
    expect(verdict.ok).toBe(false)
    expect(problemsAt(verdict, seq)).toContain('DIFFERS_FROM_COPY')
    expect(problemsAt(verdict, seq).length).toBeGreaterThan(1) // the chain alone notices it too
    await ledger.replaceOne({ _id }, original)
  }
  expect((await verify()).ok).toBe(true)
}, 60_000)

test('deleting records is reported, in the middle and at the end', async () => {
  const before = await all()
  const last = before.at(-1)!.seq

  await ledger.deleteOne({ seq: 5 })
  const middle = await verify()
  expect(problemsAt(middle, 5)).toEqual(['DELETED'])
  expect(problemsAt(middle, 6)).toEqual(['BROKEN_LINK'])
  await ledger.insertOne({ ...before[4]! })

  await ledger.deleteMany({ seq: { $gt: last - 2 } })
  const end = await verify()
  expect(end).toMatchObject({ ok: false, problems: [{ seq: last - 1, problem: 'DELETED' }, { seq: last, problem: 'DELETED' }] })

  // New records fill the gap and make the chain look whole again, but the first copies still tell.
  await record('MASKED', randomUUID(), { nameFound: true })
  await record('MASKED', randomUUID(), { nameFound: true })
  const filled = await verify()
  expect(filled.problems).toEqual([{ seq: last - 1, problem: 'DIFFERS_FROM_COPY' }, { seq: last, problem: 'DIFFERS_FROM_COPY' }])

  await ledger.deleteMany({ seq: { $gt: last - 2 } })
  await ledger.insertMany(before.slice(-2).map((record) => ({ ...record })))
  expect((await verify()).ok).toBe(true)
}, 60_000)

test('records written while Verify is running are not reported as deleted', async () => {
  const find = ledger.find.bind(ledger)
  jest.spyOn(ledger, 'find').mockImplementationOnce((...args: unknown[]) => {
    const cursor = (find as (...args: unknown[]) => ReturnType<typeof find>)(...args)
    const toArray = cursor.toArray.bind(cursor)
    cursor.toArray = async () => {
      await record('MASKED', randomUUID(), { nameFound: true }) // after the copies were listed, before the records are read
      const records = await toArray()
      await record('MASKED', randomUUID(), { nameFound: true }) // after the records were read
      return records
    }
    return cursor
  })
  expect((await verify()).problems).toEqual([])
})

test('a record that never got its copy is reported, and the next start of the API repairs it', async () => {
  const last = (await all()).at(-1)!
  const { hash: prevHash, seq } = last
  await ledger.insertOne({ ...last, seq: seq + 1, key: 'no-copy', prevHash })
  expect(problemsAt(await verify(), seq + 1)).toContain('NO_COPY')
  await repairCopies()
  // It has a copy now, but it was never signed for this place, and that still shows.
  expect(problemsAt(await verify(), seq + 1)).toEqual(['CHANGED', 'BAD_SIGNATURE'])
})

test('the ledger can be read in parts, newest first', async () => {
  type Page = { total: number; publicKey: string; records: LedgerRecord[] }
  const { body } = await call<Page>(recruiter, 'GET', '/api/ledger')
  expect(body.records[0]!.seq).toBe(body.total)
  expect(body.publicKey).toBe(await ledgerPublicKey())
  expect((await call<Page>(recruiter, 'GET', '/api/ledger?before=3')).body.records.map(({ seq }) => seq)).toEqual([2, 1])
  expect((await call(recruiter, 'GET', '/api/ledger?before=x')).status).toBe(400)
})
