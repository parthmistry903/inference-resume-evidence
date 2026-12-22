// Only on the public site: change a record behind the program's back, the way somebody inside the database could.
// The real API has no such route.
import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { LedgerRecord } from '../../../../shared/types.ts'
import { api } from '../../lib/api.ts'
import { Button } from '../../ui/Button.tsx'

type Value = LedgerRecord['data'][string]
const sameKind = (text: string, old: Value): Value => (typeof old === 'number' ? Number(text) : typeof old === 'boolean' ? text === 'true' : text)

export function Tamper({ record: { seq, at, data }, changed, onDone }: { record: LedgerRecord; changed: boolean; onDone: () => void }) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const justChanged = useRef(false)
  // Closing the form moves everything on a phone, so the focus brings the changed record back into view.
  useEffect(() => {
    if (changed && justChanged.current) button.current?.focus()
    justChanged.current = false
  }, [changed])

  const change = useMutation({
    mutationFn: (record?: Pick<LedgerRecord, 'at' | 'data'>) => api(record ? 'PUT' : 'DELETE', `/ledger/${seq}`, record),
    onSuccess: () => {
      justChanged.current = true
      setOpen(false)
      onDone()
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: string) => form.get(name) as string
    change.mutate({ at: text('at'), data: Object.fromEntries(Object.entries(data).map(([name, old]) => [name, text(name) === String(old) ? old : sameKind(text(name), old)])) })
  }

  if (!open) {
    return (
      <div className="mt-4">
        <Button ref={button} look="outline" onClick={() => (changed ? change.mutate(undefined) : setOpen(true))}>
          {changed ? 'Put it back' : 'Change this record'}
        </Button>
      </div>
    )
  }
  return (
    <form onSubmit={submit} className="mt-4 grid max-w-xl gap-3 rounded-control bg-sunken p-4 text-small">
      {Object.entries({ at, ...data }).map(([name, value]) => (
        <label key={name} className="grid gap-1 sm:grid-cols-[9rem_1fr] sm:items-center">
          {name === 'at' ? 'time' : name.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)}
          <input name={name} defaultValue={String(value)} className="h-9 min-w-0 rounded-control border border-line bg-surface px-2 font-mono hover:border-muted" />
        </label>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" look="danger">
          Change it in secret
        </Button>
        <Button look="outline" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
