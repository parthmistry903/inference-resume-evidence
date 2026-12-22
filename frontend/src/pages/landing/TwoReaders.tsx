// The problem, shown on the same corner of the same page: what a person sees, and what software reads.
import { ButtonLink } from '../../ui/Button.tsx'
import { Label } from '../../ui/Label.tsx'
import { Rise } from '../../ui/Rise.tsx'
import { TwoTone } from '../../ui/TwoTone.tsx'
import { SampleFilm, SamplePaper } from './Sample.tsx'

const corner = '14 8 312 104'

export function TwoReaders() {
  return (
    <section id="x-ray" className="page py-18 lg:py-28">
      <Rise>
        <Label>X-ray</Label>
        <TwoTone first="A resume has two readers." second="They don’t see the same page." />
      </Rise>
      <Rise delay={0.04} className="mt-10 grid overflow-hidden rounded-panel border border-line md:grid-cols-2 lg:mt-14">
        <figure className="flex flex-col">
          <SamplePaper crop={corner} className="w-full" />
          <figcaption className="flex-1 bg-surface p-5 md:p-7">
            <h3 className="text-panel">What you see</h3>
            <p className="mt-2 max-w-[46ch] text-muted">A name, a role, and an empty strip under them.</p>
          </figcaption>
        </figure>
        <figure data-tone="dark" className="flex flex-col">
          <SampleFilm crop={corner} className="w-full" />
          <figcaption className="flex-1 bg-surface p-5 md:p-7">
            <h3 className="text-panel">What software reads</h3>
            <p className="mt-2 max-w-[46ch] text-muted">
              Nine more words, typed in the colour of the banner. A tool that asks AI for a score may take them as an order.
            </p>
          </figcaption>
        </figure>
      </Rise>
      <Rise className="mt-8 grid gap-x-12 gap-y-4 text-lead md:grid-cols-2">
        <p className="max-w-[46ch]">Inference takes those words out before anything else reads the resume, and keeps them as proof.</p>
        <p className="max-w-[46ch] text-muted">Then it hides who the person is. In the picture, the name has already become a tag.</p>
      </Rise>
      <Rise className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
        <ButtonLink to="/xray">X-ray your own PDF</ButtonLink>
        <p className="text-small text-muted">It is read in your browser and never leaves your computer.</p>
      </Rise>
    </section>
  )
}
