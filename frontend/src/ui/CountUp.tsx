// A number that counts up once when it appears, and moves on from where it is when it changes.
import { animate, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'

export function CountUp({ to }: { to: number }) {
  const [shown, setShown] = useState(0)
  const last = useRef(0)
  const still = useReducedMotion()
  useEffect(() => {
    const show = (value: number) => {
      last.current = value
      setShown(Math.round(value))
    }
    if (still) return show(to)
    const run = animate(last.current, to, { duration: 0.6, ease: 'easeOut', onUpdate: show })
    return () => run.stop()
  }, [to, still])
  return <span className="tabular-nums">{shown}</span>
}
