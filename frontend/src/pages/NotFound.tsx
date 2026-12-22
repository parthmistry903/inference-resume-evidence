// For an address that leads nowhere.
import { ButtonLink } from '../ui/Button.tsx'
import { TwoTone } from '../ui/TwoTone.tsx'

export function NotFound() {
  return (
    <div className="page py-48">
      <title>Nothing here · Inference</title>
      <TwoTone as="h1" first="Nothing here." second="The address may have a typo." />
      <ButtonLink to="/" className="mt-8">
        Go to the start page
      </ButtonLink>
    </div>
  )
}
