import { Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'

type Theme = 'light' | 'dark'

function current(): Theme {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

function apply(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  try {
    localStorage.setItem('theme', theme)
  } catch {
    /* ignore */
  }
}

/** Botón claro/oscuro.  */
export default function ThemeToggle({ tr = (s) => s }: { tr?: (texto: string) => string }) {
  const [theme, setTheme] = useState<Theme>(current)

  useEffect(() => {
    setTheme(current())
  }, [])

  function toggle() {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    apply(next)
    setTheme(next)
  }

  return (
    <button
      onClick={toggle}
      title={tr(theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro')}
      aria-label={tr('Cambiar tema')}
      className="btn-icon"
    >
      {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  )
}
