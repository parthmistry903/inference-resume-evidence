// Live progress of one batch. Firestore pushes each change, so nothing has to ask again and again.
import { connectFirestoreEmulator, doc, getFirestore, onSnapshot, type Timestamp } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import type { BatchProgress } from '../../../shared/types.ts'
import { app } from './auth.ts'

const firestore = getFirestore(app)
connectFirestoreEmulator(firestore, 'localhost', 8080)

export type Progress = Pick<BatchProgress, 'total' | 'parsed' | 'ready' | 'failed' | 'pausedUntil'>

// null while there is nothing to show yet
export function useProgress(batchId: string) {
  const [progress, setProgress] = useState<Progress | null>(null)
  useEffect(
    () =>
      onSnapshot(
        doc(firestore, 'batches', batchId),
        (snapshot) => {
          const data = snapshot.data() as (Omit<Progress, 'pausedUntil'> & { pausedUntil: Timestamp | null }) | undefined
          setProgress(data ? { ...data, pausedUntil: data.pausedUntil?.toDate() ?? null } : null)
        },
        () => setProgress(null),
      ),
    [batchId],
  )
  return progress
}
