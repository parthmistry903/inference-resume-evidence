// A place to drop files on, or to press and choose them.
import { useState, type DragEvent } from 'react'

type Props = { title: string; hint: string; multiple?: boolean; onChoose: (files: FileList) => void }

export function DropZone({ title, hint, multiple, onChoose }: Props) {
  const [over, setOver] = useState(false)
  const drag = (inside: boolean) => (event: DragEvent) => {
    event.preventDefault() // without this the browser opens the file
    setOver(inside)
  }
  return (
    <label
      onDragOver={drag(true)}
      onDragLeave={drag(false)}
      onDrop={(event) => {
        drag(false)(event)
        onChoose(event.dataTransfer.files)
      }}
      className={`flex min-h-56 flex-1 cursor-pointer flex-col justify-between rounded-control border border-dashed p-5 transition-colors duration-180 has-focus-visible:outline-2 has-focus-visible:outline-film ${
        over ? 'border-film bg-film-soft' : 'border-muted bg-ground hover:bg-sunken'
      }`}
    >
      <span className="text-title">
        {over ? 'Let go' : title}
        <span className="block text-muted">{over ? 'to add' : 'or click to choose'}</span>
      </span>
      <span className="text-small text-muted">{hint}</span>
      <input
        type="file"
        multiple={multiple}
        accept="application/pdf,.pdf"
        className="sr-only"
        onChange={(event) => {
          if (event.target.files?.length) onChoose(event.target.files)
          event.target.value = '' // so the same file can be chosen again
        }}
      />
    </label>
  )
}
