// Firebase: checks logins, and shows live batch progress through Firestore.
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { BatchProgress } from '../../../shared/types.ts'
import { config } from '../config.ts'
import { countByStatus } from './db.ts'

const app = initializeApp({ projectId: config.FIREBASE_PROJECT_ID })
export const auth = getAuth(app)
export const firestore = getFirestore(app)

// Counts again from MongoDB instead of adding one, so a repeated message can't make the numbers wrong.
export async function updateProgress(batchId: string, pausedUntil: Date | null = null) {
  const ref = firestore.doc(`batches/${batchId}`)
  await firestore.runTransaction(async (transaction) => {
    // Reading first makes two updates take turns, so an older count can't overwrite a newer one.
    await transaction.get(ref)
    const { QUEUED = 0, PARSED = 0, READY = 0, DECIDED = 0, FAILED = 0 } = await countByStatus({ batchId })
    const progress: BatchProgress = {
      total: QUEUED + PARSED + READY + DECIDED + FAILED,
      parsed: PARSED + READY + DECIDED,
      ready: READY + DECIDED,
      failed: FAILED,
      pausedUntil,
      updatedAt: new Date(),
    }
    transaction.set(ref, BatchProgress.parse(progress))
  })
}
