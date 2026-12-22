// A plus that turns into a minus when the row around it opens: its upright stroke folds away.
// The row is a `group`: either a button with aria-expanded, or a <details>.
export function PlusMinus() {
  return (
    <span className="relative size-4 shrink-0 text-muted transition-colors duration-180 group-hover:text-film" aria-hidden="true">
      <span className="absolute inset-x-0 top-[7px] h-0.5 bg-current" />
      <span className="absolute inset-y-0 left-[7px] w-0.5 bg-current transition-transform duration-320 ease-out group-open:scale-y-0 group-aria-expanded:scale-y-0" />
    </span>
  )
}
