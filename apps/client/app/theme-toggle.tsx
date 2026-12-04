'use client'

import { useEffect, useState } from 'react'

type Theme = 'light' | 'dark'
const themeKey = 'synapse-theme'

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme | null>(null)

  useEffect(() => {
    const system = window.matchMedia('(prefers-color-scheme: dark)')
    const sync = () => {
      let preference
      try { preference = localStorage.getItem(themeKey) } catch {}
      const next = preference === 'light' || preference === 'dark' ? preference : system.matches ? 'dark' : 'light'
      document.documentElement.dataset.theme = next
      setTheme(next)
    }
    sync()
    system.addEventListener('change', sync)
    window.addEventListener('storage', sync)
    return () => {
      system.removeEventListener('change', sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  function toggle() {
    const next = theme === 'light' ? 'dark' : 'light'
    document.documentElement.dataset.theme = next
    try { localStorage.setItem(themeKey, next) } catch {}
    setTheme(next)
  }

  return <button className="quiet theme-toggle" type="button" disabled={!theme} onClick={toggle}>
    {theme === 'light' ? 'Chế độ tối' : theme === 'dark' ? 'Chế độ sáng' : 'Giao diện'}
  </button>
}
