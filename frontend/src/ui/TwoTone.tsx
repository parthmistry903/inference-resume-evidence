// A headline in two tones: the first line in ink, the second in grey.
export function TwoTone({ as: Tag = 'h2', first, second, className = 'text-section' }: { as?: 'h1' | 'h2'; first: string; second: string; className?: string }) {
  return (
    <Tag className={`text-balance ${className}`}>
      {first} <span className="block text-muted">{second}</span>
    </Tag>
  )
}
