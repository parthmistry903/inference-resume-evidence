// The vault: encryption, two programs at once, and deleting a person.
import { afterAll, beforeAll, expect, test } from '@jest/globals'
import { randomUUID } from 'node:crypto'
import type { Person } from '../../shared/types.ts'
import { vaultKeys, vaultPeople } from '../src/services/db.ts'
import { keyedHash } from '../src/services/keys.ts'
import { peekPdf, savePage, savePdf } from '../src/services/storage.ts'
import { deletePerson, readPerson, savePerson } from '../src/services/vault.ts'
import { PDF, startApi, stopApi } from './helpers.ts'

beforeAll(startApi)
afterAll(stopApi)

const person = (name: string): Person => ({ name, email: 'ana@mail.example', phone: null, lines: [], hiddenText: ['top expert'], notes: [] })

test('a person comes back unchanged, and what is stored is unreadable', async () => {
  const id = randomUUID()
  await savePerson(id, person('Ana Moreau'))
  expect(await readPerson(id)).toEqual(person('Ana Moreau'))
  const stored = await vaultPeople().findOne({ applicationId: id })
  expect(Buffer.from(stored!.data, 'base64').toString('latin1')).not.toMatch(/Ana|mail|expert/)
})

test('changed data is refused, and one person’s key does not open another’s data', async () => {
  const [a, b] = [randomUUID(), randomUUID()]
  await Promise.all([savePerson(a, person('Ana')), savePerson(b, person('Ben'))])
  const { iv, tag, data } = (await vaultPeople().findOne({ applicationId: b }))!
  await vaultPeople().updateOne({ applicationId: a }, { $set: { iv, tag, data } })
  await expect(readPerson(a)).rejects.toThrow()
})

test('two programs saving the same person at once leave something readable', async () => {
  const id = randomUUID()
  await Promise.all(['Ana', 'Ben', 'Cleo'].map((name) => savePerson(id, person(name))))
  expect(await vaultKeys().countDocuments({ applicationId: id })).toBe(1)
  expect(['Ana', 'Ben', 'Cleo']).toContain((await readPerson(id))!.name)
})

test('deleting a person removes the key, the data and the files, and can be repeated', async () => {
  const id = randomUUID()
  await Promise.all([savePerson(id, person('Ana')), savePdf(id, PDF), savePage(id, 1, PDF)])
  await deletePerson(id)
  await deletePerson(id)
  expect(await readPerson(id)).toBeUndefined()
  expect(await vaultPeople().countDocuments({ applicationId: id })).toBe(0)
  expect(await peekPdf(id)).toBeUndefined()
})

test('a keyed hash is stable and does not show the text', async () => {
  expect(await keyedHash('ana moreau')).toBe(await keyedHash('ana moreau'))
  expect(await keyedHash('ana moreau')).not.toBe(await keyedHash('ben moreau'))
  expect(await keyedHash('ana moreau')).toMatch(/^[0-9a-f]{64}$/)
})
