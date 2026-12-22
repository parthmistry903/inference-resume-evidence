// A weight from 1 to 5, drawn as five blocks. The picker is a group of radio buttons underneath.
const levels = [1, 2, 3, 4, 5]


export function Weight({ weight }: { weight: number }) {
  return (
    <span role="img" aria-label={`Weight ${weight} of 5`} className="flex gap-0.5">
      {levels.map((level) => (
        <span key={level} className={`size-3 ${level <= weight ? 'bg-ink' : 'bg-line'}`} />
      ))}
    </span>
  )
}

export function WeightPicker({ name, weight, onPick }: { name: string; weight: number; onPick: (weight: number) => void }) {
  return (
    <fieldset className="flex items-center gap-1">
      <legend className="float-left mr-3">Weight</legend>
      {levels.map((level) => (
        <label key={level} className="cursor-pointer rounded-control p-0.5 has-focus-visible:outline-2 has-focus-visible:outline-film">
          <input type="radio" name={`weight-${name}`} checked={level === weight} onChange={() => onPick(level)} className="sr-only" />
          <span className="sr-only">{level}</span>
          <span className={`block size-5 transition-colors duration-180 ${level <= weight ? 'bg-ink' : 'bg-line hover:bg-muted'}`} />
        </label>
      ))}
    </fieldset>
  )
}
