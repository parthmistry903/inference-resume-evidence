// Reads each PDF in a thread of its own, and stops that thread when a file takes too long.
// Drawing a page blocks its thread completely, so a timer in the same thread would never get its turn.
import { once } from 'node:events'
import { isMainThread, parentPort, Worker } from 'node:worker_threads'
import { readResume, type Resume } from './resume.ts'

type Order = { bytes: Uint8Array; knownName: string | null }

// The slowest honest file, ten full pages of OCR, takes about 30 seconds. The queue shows a message again after 5 minutes.
const MAX_SECONDS = 120

let thread: Worker | undefined // kept for the next file, because starting OCR takes a second
let turn: Promise<unknown> = Promise.resolve() // one file at a time, so an answer always belongs to the file that waits

export function readInTime(bytes: Uint8Array, knownName: string | null, seconds = MAX_SECONDS): Promise<Resume | string> {
  const reading = turn.then(() => read({ bytes, knownName }, seconds))
  turn = reading.catch(() => {})
  return reading
}

async function read(order: Order, seconds: number) {
  thread ??= new Worker(new URL(import.meta.url))
  const signal = AbortSignal.timeout(seconds * 1000)
  thread.postMessage(order)
  try {
    const [answer] = (await once(thread, 'message', { signal })) as [Resume | string]
    return answer
  } catch (error) {
    await stopReading() // too slow, or it crashed: the next file gets a fresh thread
    if (signal.aborted) return 'The file takes too long to read'
    throw error
  }
}

export async function stopReading() {
  await thread?.terminate()
  thread = undefined
}

// The other side, inside the thread. An error ends the thread, and `once` above passes it on.
if (!isMainThread) {
  parentPort!.on('message', ({ bytes, knownName }: Order) => {
    void readResume(bytes, knownName, new Date()).then((answer) => parentPort!.postMessage(answer))
  })
}
