// A sheet that slides in from the right. The browser's own <dialog> keeps the focus inside and closes on Escape.
import { useEffect, useRef, type ReactNode } from 'react'
import { Icon } from './Icon.tsx'

export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  return (
    <dialog
      ref={dialog}
      aria-labelledby="drawer-title"
      onClose={onClose}
      className="m-0 ml-auto h-dvh max-h-none w-full max-w-2xl bg-surface text-ink shadow-float transition-[opacity,translate] duration-320 ease-out backdrop:bg-stage/50 starting:translate-x-8 starting:opacity-0"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-surface px-5 py-3 md:px-7">
        <h2 id="drawer-title" className="text-panel">
          {title}
        </h2>
        <button type="button" aria-label="Close" onClick={() => dialog.current?.close()} className="-mr-2 grid size-10 place-items-center rounded-control text-muted hover:text-ink">
          <Icon name="close" />
        </button>
      </div>
      <div className="p-5 md:p-7">{children}</div>
    </dialog>
  )
}
