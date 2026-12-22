// A row of joined buttons, of which one is pressed.
export function Segments<Value extends string>({ label, options, value, onPick, className = '' }: { label: string; options: Record<Value, string>; value: string | undefined; onPick: (value: Value) => void; className?: string }) {
  return (
    <div role="group" aria-label={label} className={`flex w-fit rounded-control border border-line bg-surface p-0.5 ${className}`}>
      {(Object.keys(options) as Value[]).map((option) => (
        <button key={option} type="button" aria-pressed={value === option} onClick={() => onPick(option)} className="h-8.5 flex-1 rounded-[3px] px-3 whitespace-nowrap text-muted hover:text-ink aria-pressed:bg-ink aria-pressed:text-surface">
          {options[option]}
        </button>
      ))}
    </div>
  )
}
