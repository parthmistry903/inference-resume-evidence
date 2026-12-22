// The end of the page: the way into the demo, and the footer.
import { recorded } from '../../lib/recorded.ts'
import { ButtonLink } from '../../ui/Button.tsx'
import { Logo } from '../../ui/Logo.tsx'
import { TwoTone } from '../../ui/TwoTone.tsx'

export function Closing() {
  return (
    <footer data-tone="dark" className="rounded-t-curve bg-stage">
      <div className="page pt-18 pb-8 lg:pt-28">
        <div className="flex flex-wrap items-end justify-between gap-8">
          <TwoTone first="Five jobs, 63 resumes." second="Read one and decide." />
          <div>
            <ButtonLink to="/login">Open the demo</ButtonLink>
            <p className="mt-3 max-w-[44ch] text-small text-muted">No sign-up. Every person and company in it is invented.{recorded && ' This public site has no server: it shows what the real backend answered.'}</p>
          </div>
        </div>
        <div className="mt-18 flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-line pt-6 text-small text-muted lg:mt-28">
          <span className="mr-auto flex items-center gap-2.5 text-body font-medium text-ink">
            <Logo className="h-5" /> Inference
          </span>
          <span>Open source, AGPL-3.0</span>
          <a href="https://code.parthmistry.me" className="hover:text-film">
            Designed and built by Parth Mistry
          </a>
        </div>
      </div>
    </footer>
  )
}
