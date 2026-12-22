// The vault: who the candidate is, encrypted with a key of their own. Deleting that key makes every copy unreadable.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { Application, Person, VaultKey, VaultPerson } from '../../../shared/types.ts'
import { applications, ignoreDuplicate, ledger, signatures, vaultKeys, vaultPeople } from './db.ts'
import { newWrappedKey, unwrapKey } from './keys.ts'
import { record } from './ledger.ts'
import { deleteFiles } from './storage.ts'

export async function savePerson(applicationId: string, person: Person) {
  await vaultPeople().replaceOne({ applicationId }, encrypt(applicationId, await keyFor(applicationId), person), { upsert: true })
}

// The name an ATS sends along. Never replaces anything: a repeated webhook may arrive after the parser is done.
export async function saveKnownName(applicationId: string, name: string) {
  const person = { name, email: null, phone: null, lines: [], hiddenText: [], notes: [] }
  await vaultPeople().insertOne(encrypt(applicationId, await keyFor(applicationId), person)).catch(ignoreDuplicate)
}

// A recruiter's note. Never creates a person: if they were erased meanwhile, there is nothing left to add it to.
export async function addNote(applicationId: string, note: Person['notes'][number]) {
  for (;;) {
    const [key, saved] = await Promise.all([vaultKeys().findOne({ applicationId }), vaultPeople().findOne({ applicationId })])
    if (!key || !saved) return
    const bytes = await unwrapKey(key.wrappedKey)
    const person = decrypt(saved, bytes)
    if (person.notes.some(({ decisionId }) => decisionId === note.decisionId)) return
    const changed = encrypt(applicationId, bytes, { ...person, notes: [...person.notes, note] })
    // The iv is new at every save, so it tells whether someone else saved in between. Then we start over.
    const { matchedCount } = await vaultPeople().replaceOne({ applicationId, iv: saved.iv }, changed)
    if (matchedCount) return
  }
}

export async function readPerson(applicationId: string): Promise<Person | undefined> {
  const [key, saved] = await Promise.all([vaultKeys().findOne({ applicationId }), vaultPeople().findOne({ applicationId })])
  if (!key || !saved) return undefined
  return decrypt(saved, await unwrapKey(key.wrappedKey))
}

function decrypt(saved: VaultPerson, key: Uint8Array): Person {
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(saved.iv, 'base64'))
  decipher.setAuthTag(Buffer.from(saved.tag, 'base64')) // decrypting fails if anyone changed the data
  const text = decipher.update(saved.data, 'base64', 'utf8') + decipher.final('utf8')
  return Person.parse(JSON.parse(text))
}

// Erases a person for good. The stub goes first: from then on every program that is still working
// on this resume has its save refused, and cleans up what it wrote.
export async function erasePerson({ _id, jobId, batchId, createdAt, externalEventId }: Application) {
  // The event id stays, or a repeated webhook would bring the person back.
  const stub = Application.parse({ _id, jobId, batchId, createdAt, status: 'ERASED', ...(externalEventId && { externalEventId }) })
  await applications.replaceOne({ _id }, stub)
  await finishErasure(_id)
}

async function finishErasure(applicationId: string) {
  await deletePerson(applicationId)
  await record('ERASED', applicationId, {})
}

// Runs when the API starts: finishes an erasure that a crash cut off after the stub.
export async function finishErasures() {
  const recorded = await ledger.distinct('applicationId', { event: 'ERASED' })
  const unfinished = await applications.distinct('_id', { status: 'ERASED', _id: { $nin: recorded } })
  for (const applicationId of unfinished) await finishErasure(applicationId)
}

// Removes everything that could say who this was. The key goes first: without it the rest can't be read.
export async function deletePerson(applicationId: string) {
  await vaultKeys().deleteOne({ applicationId })
  await vaultPeople().deleteOne({ applicationId })
  await signatures.deleteOne({ applicationId })
  await deleteFiles(applicationId)
}

function encrypt(applicationId: string, key: Uint8Array, person: Person): VaultPerson {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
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
