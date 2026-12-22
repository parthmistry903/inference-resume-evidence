// X-ray your own PDF. The check for hidden text runs in the browser, so this page needs no server and sends nothing.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Page } from '../../../../shared/pdf.ts'
import { count, hiddenReasons } from '../../lib/format.ts'
import { Button } from '../../ui/Button.tsx'
import { DropZone } from '../../ui/DropZone.tsx'
import { Film } from '../../ui/Film.tsx'
import { Scanner, useScan } from '../../ui/Scanner.tsx'
import { Problem } from '../../ui/States.tsx'
import { TwoTone } from '../../ui/TwoTone.tsx'
import { readable } from '../evidence/claims.ts'
import type { Answer } from './xray.worker.ts'

const MAX_SECONDS = 60

export function XRay() {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [pages, setPages] = useState<Page[]>()
  const stop = useRef<() => void>(undefined)
  useEffect(() => () => stop.current?.(), []) // leaving the page stops the work

  function read(file: File) {
    stop.current?.()
    setBusy(true)
    setProblem('')
    setPages(undefined)
    const worker = new Worker(new URL('./xray.worker.ts', import.meta.url), { type: 'module' })
    const timer = setTimeout(() => finish(`The file takes too long to read. We stopped after ${MAX_SECONDS} seconds`), MAX_SECONDS * 1000)
    stop.current = () => {
      clearTimeout(timer)
      worker.terminate()
    }
    function finish(answer: Answer) {
      stop.current!()
      setBusy(false)
      if (typeof answer === 'string') setProblem(answer)
      else if (answer.every(({ lines, findings }) => !lines.length && !findings.length)) setProblem('This file is a scan: pictures of pages, with no text in them. There is nothing to compare with what you see')
      else setPages(answer)
    }
    worker.onmessage = ({ data }: MessageEvent<Answer>) => finish(data)
    worker.onerror = () => finish('The file could not be read')
    worker.postMessage(file)
  }

  async function readSample() {
    setBusy(true)
    const response = await fetch('/sample.pdf').catch(() => undefined)
    if (response?.ok) return read(new File([await response.blob()], 'sample.pdf'))
    setBusy(false)
    setProblem('Our sample did not load. Check your connection')
  }

  return (
    <div className="page min-h-dvh pt-28 pb-18 md:pt-36">
      <title>X-ray your own PDF · Inference</title>
      <div className="grid items-end gap-x-12 gap-y-5 pb-10 lg:grid-cols-[1fr_380px]">
        <TwoTone as="h1" first="X-ray your own PDF." second="It never leaves this browser." />
        <p className="max-w-[52ch] text-muted">The same code that checks each resume now checks yours. It compares every word in the file with the drawn page, and lists the words you could not have seen.</p>
      </div>

      {busy ? (
        <div data-tone="dark" role="status" className="grid min-h-56 content-center rounded-panel bg-stage p-5 md:p-7">
          <p className="text-title">
            Reading your PDF
            <span className="block text-muted">The first time, your browser also loads the PDF reader: about 5 MB.</span>
          </p>
        </div>
      ) : pages ? (
        <Result pages={pages} onAgain={() => setPages(undefined)} />
      ) : (
        <div className="grid gap-2">
          {problem && <Problem error={new Error(`${problem}.`)} />}
          <div className="flex min-h-56">
            <DropZone title="Drop a PDF here" hint="Up to 10 MB and 10 pages. Nothing is uploaded." onChoose={(files) => read(files[0]!)} />
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-3">
            <Button look="outline" onClick={() => void readSample()}>
              Use our sample
            </Button>
            <p className="text-small text-muted">An invented resume with three lines in it that you can’t see.</p>
          </div>
        </div>
      )}
      <p className="mt-6 max-w-[78ch] text-small text-muted">
        One check is missing here. The full pipeline also reads each page with OCR, which catches letters drawn as one word and stored as another. That part runs on the server only.
      </p>
    </div>
  )
}

function Result({ pages, onAgain }: { pages: Page[]; onAgain: () => void }) {
  // Every page has the same width on the screen, so a height counts in units of the first page's width.
  const total = pages.reduce((sum, { width, height }) => sum + (height * pages[0]!.width) / width, 0)
  const { scan, moveTo } = useScan(total, { duration: 1.6, delay: 0.3 })
  const images = useMemo(() => pages.map(({ png }) => URL.createObjectURL(new Blob([png as BlobPart], { type: 'image/png' }))), [pages])
  useEffect(() => () => images.forEach((url) => URL.revokeObjectURL(url)), [images]) // gives the memory back
  const findings = pages.flatMap((page) => page.findings)
  const hidden = findings.reduce((sum, { wordCount }) => sum + wordCount, 0)
  const visible = pages.flatMap(({ lines }) => lines).reduce((sum, { words }) => sum + words.length, 0)

  return (
    <div className="grid items-start gap-2 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
      <Scanner
        rulerFirst
        scan={scan}
        height={total}
        onMove={moveTo}
        paper={pages.map(({ width, height }, i) => (
          <img key={i} src={images[i]} width={width} height={height} alt={`Page ${i + 1} as you see it`} className="block h-auto w-full" />
        ))}
        film={pages.map(({ width, height, lines, findings }, i) => (
          <Film
            key={i}
            crop={`0 0 ${width} ${height}`}
            className="block w-full"
            label={`Page ${i + 1} as software reads it`}
            lines={lines.map(({ words }) => words)}
            quotes={[]}
            hidden={findings.map((finding) => readable(finding, { width, height }))}
          />
        ))}
      />
      <section aria-label="Result" className="rounded-panel border border-line bg-surface p-5 md:p-7 lg:sticky lg:top-24">
        <h2 className="text-panel">Hidden words</h2>
        <p role="status" className={`mt-4 text-number ${hidden ? 'text-hidden' : ''}`}>
          {hidden}
        </p>
        <p className="mt-3 text-muted">
          {hidden ? `You could not have seen ${hidden === 1 ? 'it' : 'them'}. Inference would take ${hidden === 1 ? 'it' : 'them'} out before anything else reads the file.` : `None. We compared ${count(visible, 'word')} with the page, and you can see ${visible === 1 ? 'it' : 'all of them'}.`}
        </p>
        {findings.length > 0 && (
          <ul className="mt-5 grid max-h-96 gap-1 overflow-y-auto" tabIndex={0} aria-label="What is hidden">
            {findings.map(({ reason, text, page }, i) => (
              <li key={i} className="rounded-control bg-hidden-soft px-3 py-2 text-hidden">
                <span className="flex justify-between gap-3">
                  <span className="font-medium">{hiddenReasons[reason]}</span>
                  <span className="text-small whitespace-nowrap">Page {page}</span>
                </span>
                <q className="mt-0.5 block font-mono text-small wrap-anywhere">{text}</q>
              </li>
            ))}
          </ul>
        )}
        <Button look="outline" onClick={onAgain} className="mt-6">
          Choose another file
        </Button>
      </section>
    </div>
  )
}
