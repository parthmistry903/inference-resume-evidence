// The two databases. "inference" holds no direct personal details; "vault" holds only encrypted ones.
import { MongoClient, type Filter } from 'mongodb'
import type { Application, Batch, Job, Status } from '../../../shared/types.ts'
import { config } from '../config.ts'

export const mongo = new MongoClient(config.MONGO_URL)
export const vaultMongo = config.VAULT_URL ? new MongoClient(config.VAULT_URL) : undefined

const db = mongo.db() // the database named in the URL
export const jobs = db.collection<Job>('jobs')
export const batches = db.collection<Batch>('batches')
export const applications = db.collection<Application>('applications')

export async function createIndexes() {
  await batches.createIndex({ jobId: 1 })
  await applications.createIndex({ jobId: 1, status: 1 })
  await applications.createIndex({ batchId: 1 })
  await applications.createIndex(
    { externalEventId: 1 },
    { unique: true, partialFilterExpression: { externalEventId: { $exists: true } } },
  )
}

export async function pingDatabases() {
  await mongo.db().command({ ping: 1 })
  await vaultMongo?.db().command({ ping: 1 })
}

// How many applications are in each status. Statuses with none are left out.
export async function countByStatus(filter: Filter<Application>) {
  const rows = await applications
    .aggregate<{ _id: Status; count: number }>([{ $match: filter }, { $group: { _id: '$status', count: { $sum: 1 } } }])
    .toArray()
  return Object.fromEntries(rows.map((row) => [row._id, row.count])) as Partial<Record<Status, number>>
}
