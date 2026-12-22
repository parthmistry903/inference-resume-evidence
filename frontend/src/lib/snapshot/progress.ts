// The public site reads no new batches, so nothing is ever in progress.
import type { useProgress as real } from '../progress.ts'

export const useProgress: typeof real = () => null
