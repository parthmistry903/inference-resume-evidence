// The landing page, from top to bottom.
import { Closing } from './Closing.tsx'
import { Hero } from './Hero.tsx'
import { Results } from './Results.tsx'
import { Stack } from './Stack.tsx'
import { Steps } from './Steps.tsx'
import { TwoReaders } from './TwoReaders.tsx'

export function Landing() {
  return (
    <>
      <title>Inference: resume screening you can check</title>
      <Hero />
      <TwoReaders />
      <Steps />
      <Results />
      <Stack />
      <Closing />
    </>
  )
}
