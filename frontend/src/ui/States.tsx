// What a screen shows while it loads, when something failed, and when there is nothing yet.
import type { ReactNode } from 'react'
import { Button } from './Button.tsx'

export function Loading({ rows = 5 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading" className="grid gap-2">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-16 animate-pulse rounded-panel bg-sunken" style={{ animationDelay: `${i * 80}ms` }} />
      ))}
    </div>
  )
}

export function Problem({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-4 rounded-panel bg-hidden-soft p-5 text-hidden">
      <p>{error.message}</p>
      {onRetry && (
        <Button look="outline" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}

export function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-panel border border-dashed border-line px-5 py-12 text-center">
      <p className="text-panel">{title}</p>
      <p className="mx-auto mt-2 max-w-[48ch] text-muted">{children}</p>
    </div>
  )
}
