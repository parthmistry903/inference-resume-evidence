// The vault: who the candidate is, encrypted with a key of their own. Deleting that key makes every copy unreadable.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { Person, VaultKey, VaultPerson } from '../../../shared/types.ts'
import { ignoreDuplicate, signatures, vaultKeys, vaultPeople } from './db.ts'
import { newWrappedKey, unwrapKey } from './keys.ts'
import { deleteFiles } from './storage.ts'

export async function savePerson(applicationId: string, person: Person) {
  await vaultPeople().replaceOne({ applicationId }, await encrypt(applicationId, person), { upsert: true })
}

// The name an ATS sends along. Never replaces anything: a repeated webhook may arrive after the parser is done.
export async function saveKnownName(applicationId: string, name: string) {
  const person = { name, email: null, phone: null, lines: [], hiddenText: [], notes: [] }
  await vaultPeople().insertOne(await encrypt(applicationId, person)).catch(ignoreDuplicate)
}

export async function readPerson(applicationId: string): Promise<Person | undefined> {
  const [key, saved] = await Promise.all([vaultKeys().findOne({ applicationId }), vaultPeople().findOne({ applicationId })])
  if (!key || !saved) return undefined
  const decipher = createDecipheriv('aes-256-gcm', await unwrapKey(key.wrappedKey), Buffer.from(saved.iv, 'base64'))
  decipher.setAuthTag(Buffer.from(saved.tag, 'base64')) // decrypting fails if anyone changed the data
  const text = decipher.update(saved.data, 'base64', 'utf8') + decipher.final('utf8')
  return Person.parse(JSON.parse(text))
}

// Removes everything that could say who this was. The key goes first: without it the rest can't be read.
export async function deletePerson(applicationId: string) {
  await vaultKeys().deleteOne({ applicationId })
  await vaultPeople().deleteOne({ applicationId })
  await signatures.deleteOne({ applicationId })
  await deleteFiles(applicationId)
}

async function encrypt(applicationId: string, person: Person): Promise<VaultPerson> {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', await keyFor(applicationId), iv)
  const data = cipher.update(JSON.stringify(Person.parse(person)), 'utf8', 'base64') + cipher.final('base64')
  return VaultPerson.parse({ applicationId, iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data })
}

// If two programs create the key at the same moment, the first one wins and both use it.
async function keyFor(applicationId: string) {
  if (!(await vaultKeys().findOne({ applicationId }))) {
    const key = VaultKey.parse({ applicationId, wrappedKey: await newWrappedKey() })
    await vaultKeys().insertOne(key).catch(ignoreDuplicate)
  }
  const saved = await vaultKeys().findOne({ applicationId })
  if (!saved) throw new Error('The key was deleted while saving') // the person was erased just now
  return unwrapKey(saved.wrappedKey)
}
