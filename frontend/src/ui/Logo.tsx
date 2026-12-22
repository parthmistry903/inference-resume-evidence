// The mark: a spark over a stem, which together read as the letter "i". The spark's edges curve in very slightly.
export function Logo({ className = 'h-6' }: { className?: string }) {
  return (
    <svg viewBox="6 0 20 32" className={className} aria-hidden="true">
      <path
        className="fill-film"
        d="M16 0Q17.14 3.42 19 6.5Q22.08 8.36 25.5 9.5Q22.08 10.64 19 12.5Q17.14 15.58 16 19Q14.86 15.58 13 12.5Q9.92 10.64 6.5 9.5Q9.92 8.36 13 6.5Q14.86 3.42 16 0Z"
      />
      <path className="fill-ink" d="M14 20.5h4a1 1 0 0 1 1 1V31a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-9.5a1 1 0 0 1 1-1z" />
    </svg>
  )
}
