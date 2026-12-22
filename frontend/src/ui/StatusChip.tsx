// What the evidence says about one criterion. The word is always there: colour never carries it alone.
import type { Result } from '../../../shared/types.ts'

const looks = {
  EVIDENCED: ['Evidenced', 'bg-found-soft text-found'],
  PARTIAL: ['Partial', 'bg-partial-soft text-partial'],
  NOT_FOUND: ['Not found', 'bg-sunken text-muted'],
}

export function StatusChip({ status }: { status: Result['status'] }) {
  const [word, look] = looks[status]
  return <span className={`shrink-0 rounded-control px-2 py-0.5 text-small font-medium ${look}`}>{word}</span>
}
