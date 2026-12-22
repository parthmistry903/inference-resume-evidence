// One dot per criterion, in the order of the rubric. Full, half or empty: the shape says it too, not only the colour.
import type { Result } from '../../../../shared/types.ts'

const looks: Record<Result['status'], string> = {
  EVIDENCED: 'bg-found',
  PARTIAL: 'border border-partial bg-[linear-gradient(90deg,var(--partial)_50%,transparent_50%)]',
  NOT_FOUND: 'border border-muted/60',
}

export function CoverageDots({ statuses }: { statuses: Result['status'][] }) {
  const number = (status: Result['status']) => statuses.filter((one) => one === status).length
  return (
    <span role="img" aria-label={`${number('EVIDENCED')} evidenced, ${number('PARTIAL')} partial, ${number('NOT_FOUND')} not found`} className="flex gap-1">
      {statuses.map((status, i) => (
        <span key={i} className={`size-3 rounded-full ${looks[status]}`} />
      ))}
    </span>
  )
}
