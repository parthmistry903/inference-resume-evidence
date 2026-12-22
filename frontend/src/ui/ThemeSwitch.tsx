// Switches between light and dark, and remembers the choice. index.html sets the theme before the first paint.
import { useState } from 'react'
import { Icon } from './Icon.tsx'

export function ThemeSwitch() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme)
  const next = theme === 'dark' ? 'light' : 'dark'

  function change() {
    document.documentElement.dataset.theme = next
    localStorage.setItem('theme', next)
    setTheme(next)
  }

  return (
    <button type="button" onClick={change} aria-label={`Use the ${next} theme`} className="grid size-10 place-items-center rounded-control text-muted hover:text-ink">
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
    </button>
  )
}
