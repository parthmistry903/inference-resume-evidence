// The one button. With `to` it is a link that looks the same.
import type { ComponentProps } from 'react'
import { Link } from 'react-router'

const base = 'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-control border px-4 font-medium whitespace-nowrap'
const looks = {
  solid: 'border-transparent bg-ink text-ground hover:bg-film',
  outline: 'border-line text-ink hover:border-ink',
  danger: 'border-transparent bg-hidden text-ground hover:bg-ink',
}
type Look = { look?: keyof typeof looks }

export function Button({ look = 'solid', className = '', ...rest }: Look & ComponentProps<'button'>) {
  return <button type="button" className={`${base} ${looks[look]} ${className}`} {...rest} />
}

export function ButtonLink({ look = 'solid', className = '', ...rest }: Look & ComponentProps<typeof Link>) {
  return <Link className={`${base} ${looks[look]} ${className}`} {...rest} />
}
