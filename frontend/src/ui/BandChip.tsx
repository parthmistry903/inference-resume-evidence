// How much the integrity signals ask for a second look. The rules are in backend/src/engines/integrity.ts.
import type { Band } from '../lib/api.ts'

export const bands: Record<Band, { word: string; block: string; chip: string }> = {
  HIGH_RISK: { word: 'High risk', block: 'bg-hidden', chip: 'bg-hidden-soft text-hidden' },
  REVIEW: { word: 'Review', block: 'bg-partial', chip: 'bg-partial-soft text-partial' },
  CLEAR: { word: 'Clear', block: 'bg-found', chip: 'bg-found-soft text-found' },
}

export function BandChip({ band }: { band: Band }) {
  return <span className={`rounded-control px-2 py-0.5 text-small font-medium whitespace-nowrap ${bands[band].chip}`}>{bands[band].word}</span>
}
