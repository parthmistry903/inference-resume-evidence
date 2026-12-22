// A block chart: one square per resume, so a number can be seen as well as read.
export function Blocks({ colours, label }: { colours: string[]; label: string }) {
  return (
    <div role="img" aria-label={label} className="flex flex-wrap gap-1">
      {colours.map((colour, i) => (
        <span key={i} className={`size-3.5 transition-colors duration-350 md:size-4 ${colour}`} />
      ))}
    </div>
  )
}
