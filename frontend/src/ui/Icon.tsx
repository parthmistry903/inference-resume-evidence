// The few icons we use, drawn on one 16-unit grid with one line width.
const paths = {
  arrow: 'M2.5 8h11M9 3.5 13.5 8 9 12.5',
  chevron: 'm4 6 4 4 4-4',
  menu: 'M2 5.5h12M2 10.5h12',
  close: 'm3.5 3.5 9 9M12.5 3.5l-9 9',
  sun: 'M8 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3 3l1 1M12 12l1 1M3 13l1-1M12 4l1-1',
  moon: 'M13.5 9.5A6 6 0 0 1 6.5 2.5a6 6 0 1 0 7 7Z',
}

export function Icon({ name, className = 'size-4' }: { name: keyof typeof paths; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.25" className={className} aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}
