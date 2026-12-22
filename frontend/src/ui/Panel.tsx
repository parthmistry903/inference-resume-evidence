// A white block with a hairline around it and a title.
import type { ReactNode } from 'react'

// `dark` is for a panel in which the program is at work.
export function Panel({ title, side, dark, children, className = '' }: { title: string; side?: ReactNode; dark?: boolean; children: ReactNode; className?: string }) {
  return (
    <section data-tone={dark ? 'dark' : undefined} className={`rounded-panel border border-line p-5 transition-colors duration-350 md:p-7 ${dark ? 'bg-stage' : 'bg-surface'} ${className}`}>
      <div className="mb-5 flex min-h-7 items-center justify-between gap-4">
        <h2 className="text-panel">{title}</h2>
        {side}
      </div>
      {children}
    </section>
  )
}
