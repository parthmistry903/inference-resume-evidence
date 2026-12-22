// The floating bar. It has no dropdowns: the bar itself grows, and the menu is inside it.
// Mouse: pointing opens a menu. Touch and keyboard: pressing the button does. Escape closes it.
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { Icon } from './Icon.tsx'
import { Logo } from './Logo.tsx'
import { ThemeSwitch } from './ThemeSwitch.tsx'

type Props = {
  home: string
  links?: { title: string; to: string }[]
  menus: { title: string; content: ReactNode }[]
  action?: ReactNode // the button at the end; on a phone it stands at the end of the menu
}

// True while a full-width section that is always dark lies under the bar, so the bar can turn dark too.
function useOverDark() {
  const [over, setOver] = useState(false)
  const { pathname } = useLocation()
  useEffect(() => {
    const under = new Set<Element>()
    // Shrinks the watched area to a thin strip near the top, where the bar is
    const observer = new IntersectionObserver(
      (changes) => {
        for (const { target, isIntersecting } of changes) {
          if (isIntersecting) under.add(target)
          else under.delete(target)
        }
        setOver(under.size > 0)
      },
      { rootMargin: '-5% 0px -94% 0px' },
    )
    document.querySelectorAll('main > [data-tone="dark"]').forEach((section) => observer.observe(section))
    return () => {
      observer.disconnect()
      setOver(false)
    }
  }, [pathname])
  return over
}

export function Navbar({ home, links = [], menus, action }: Props) {
  // The open menu: its number, 'all' for the full menu on a phone, or null
  const [open, setOpen] = useState<number | 'all' | null>(null)
  const bar = useRef<HTMLElement>(null)
  const overDark = useOverDark()
  const close = () => setOpen(null)

  useEffect(() => {
    if (open === null) return
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && close()
    const onPress = (event: Event) => !bar.current?.contains(event.target as Node) && close()
    addEventListener('keydown', onKey)
    addEventListener('pointerdown', onPress)
    return () => {
      removeEventListener('keydown', onKey)
      removeEventListener('pointerdown', onPress)
    }
  }, [open])

  const onMouse = (change: () => void) => (event: PointerEvent) => event.pointerType === 'mouse' && change()
  // With a mouse the menu is open already when the click arrives, so the click must not close it again.
  const press = (menu: number) => (event: MouseEvent) => {
    const byMouse = (event.nativeEvent as globalThis.PointerEvent).pointerType === 'mouse'
    setOpen(open === menu && !byMouse ? null : menu)
  }

  return (
    <header className="page fixed inset-x-0 top-3 z-50">
      <nav
        ref={bar}
        aria-label="Main"
        data-tone={overDark ? 'dark' : undefined}
        onPointerLeave={onMouse(close)}
        onBlur={(event) => event.relatedTarget && !event.currentTarget.contains(event.relatedTarget) && close()}
        onClick={(event) => (event.target as Element).closest('a') && close()}
        className="rounded-panel border border-line bg-glass shadow-float backdrop-blur-xl transition-[background-color,border-color,color] duration-350"
      >
        <div className="flex h-14 items-center gap-1 pr-2 pl-4">
          <Link to={home} className="mr-auto flex items-center gap-2.5 text-[19px] font-medium tracking-[-0.02em]">
            <Logo />
            Inference
          </Link>
          {links.map(({ title, to }) => (
            <NavLink key={to} to={to} end onPointerEnter={onMouse(close)} className="hidden h-10 items-center rounded-control px-3 hover:text-film aria-[current=page]:text-film md:flex">
              {title}
            </NavLink>
          ))}
          {menus.map(({ title }, i) => (
            <button
              key={title}
              type="button"
              aria-expanded={open === i}
              aria-controls="menu"
              onPointerEnter={onMouse(() => setOpen(i))}
              onClick={press(i)}
              className="hidden h-10 items-center gap-1.5 rounded-control px-3 hover:text-film aria-expanded:text-film md:flex"
            >
              {title}
              <Icon name="chevron" className={`size-3 transition-transform duration-320 ease-out ${open === i ? 'rotate-180' : ''}`} />
            </button>
          ))}
          <span onPointerEnter={onMouse(close)} className="flex items-center gap-1">
            <ThemeSwitch />
            {action && <span className="contents max-sm:hidden">{action}</span>}
            <button
              type="button"
              aria-label="Menu"
              aria-expanded={open === 'all'}
              aria-controls="menu"
              onClick={() => setOpen(open === 'all' ? null : 'all')}
              className="grid size-10 place-items-center md:hidden"
            >
              <Icon name={open === 'all' ? 'close' : 'menu'} className="size-5" />
            </button>
          </span>
        </div>

        {/* 0fr to 1fr is how CSS animates a height nobody has to measure */}
        <div id="menu" inert={open === null} className={`grid transition-[grid-template-rows] duration-320 ease-out ${open === null ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]'}`}>
          <div className={`grid min-h-0 overflow-hidden transition-opacity duration-200 ${open === null ? 'opacity-0' : ''}`}>
            {links.length > 0 && (
              <div className="mx-4 grid border-t border-line py-3 md:hidden">
                {links.map(({ title, to }) => (
                  <Link key={to} to={to} className="py-2 font-medium">
                    {title}
                  </Link>
                ))}
              </div>
            )}
            {/* On a phone the menus stand below each other. On a wide screen they share one place and slide past each other. */}
            {menus.map(({ title, content }, i) => (
              <section
                key={title}
                aria-label={title}
                inert={open !== i && open !== 'all'}
                className={`mx-4 border-t border-line pt-3 pb-4 transition-[opacity,translate] duration-320 ease-out md:col-start-1 md:row-start-1 ${
                  open === i || open === 'all' ? '' : `md:opacity-0 ${i < Number(open) ? 'md:-translate-x-8' : 'md:translate-x-8'}`
                }`}
              >
                <h2 className="label pb-2 text-muted md:hidden">{title}</h2>
                {content}
              </section>
            ))}
            {action && <div className="grid px-4 pb-4 sm:hidden">{action}</div>}
          </div>
        </div>
      </nav>
    </header>
  )
}
