// Lets a block rise into place the first time it is scrolled into view.
import { useInView } from 'motion/react'
import { useRef, type ReactNode } from 'react'

export function Rise({ children, className = '', delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const block = useRef<HTMLDivElement>(null)
  const seen = useInView(block, { once: true, amount: 0.15 })
  return (
    <div ref={block} className={`${className} ${seen ? 'animate-rise [animation-fill-mode:backwards]' : 'opacity-0'}`} style={{ animationDelay: `${delay}s` }}>
      {children}
    </div>
  )
}
