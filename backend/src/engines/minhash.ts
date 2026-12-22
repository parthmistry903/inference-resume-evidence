// Finds resumes with nearly the same text without comparing every pair.
// Each text becomes 128 small numbers. The share of equal numbers is close to the share of common 5-word pieces.
import type { Signature } from '../../../shared/types.ts'

const NUMBERS = 128
const PIECE_WORDS = 5
const BAND_SIZE = 4 // 32 bands of 4

// Unrelated resumes stay under 0.25. A copy with a new name, layout and a few edits is usually above 0.5.
const MIN_SIMILARITY = 0.5

export function minhash(text: string): number[] {
  const words = text.toLowerCase().match(/[\p{L}\d]+/gu) ?? []
  const smallest = new Array<number>(NUMBERS).fill(0xffffffff)
  // A text shorter than five words still gives one piece.
  for (let i = 0; i === 0 || i + PIECE_WORDS <= words.length; i++) {
    const piece = hash(words.slice(i, i + PIECE_WORDS).join(' '))
    // Mixing with a different seed gives 128 different orders of the same pieces. We keep the first piece of each.
    for (let seed = 0; seed < NUMBERS; seed++) smallest[seed] = Math.min(smallest[seed]!, mix(piece ^ mix(seed + 1)))
  }
  return smallest
}

// Two texts share a band key when all four numbers in that band are equal. Only those pairs are compared.
export const bandKeys = (numbers: number[]) =>
  Array.from({ length: NUMBERS / BAND_SIZE }, (_, band) => `${band}:${numbers.slice(band * BAND_SIZE, (band + 1) * BAND_SIZE).join('.')}`)

export const similarity = (a: number[], b: number[]) => a.filter((number, i) => number === b[i]).length / NUMBERS

// The same text from somebody else. One person applying for two jobs shares a name or an email address.
export function isCopy(a: Omit<Signature, 'applicationId'>, b: Omit<Signature, 'applicationId'>) {
  const sameName = a.nameHash !== null && a.nameHash === b.nameHash
  const sameEmail = a.emailHash !== null && a.emailHash === b.emailHash
  return !sameName && !sameEmail && similarity(a.minhash, b.minhash) >= MIN_SIMILARITY
}

// FNV-1a: turns text into a 32-bit number
function hash(text: string) {
  let result = 2166136261
  for (let i = 0; i < text.length; i++) result = Math.imul(result ^ text.charCodeAt(i), 16777619)
  return result
}

// The last step of MurmurHash3: spreads the bits, so that near numbers end far apart
function mix(number: number) {
  let result = number
  result = Math.imul(result ^ (result >>> 16), 0x85ebca6b)
  result = Math.imul(result ^ (result >>> 13), 0xc2b2ae35)
  return (result ^ (result >>> 16)) >>> 0
}
