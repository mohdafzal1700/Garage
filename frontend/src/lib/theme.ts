import { useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'

const KEY = 'garage.theme'
const listeners = new Set<() => void>()

function read(): Theme {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    /* storage unavailable */
  }
  return 'light'
}

let current: Theme = read()

function apply(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
}

/** Call once at startup so the saved theme is applied before first paint. */
export function initTheme() {
  apply(current)
}

export function setTheme(theme: Theme) {
  current = theme
  apply(theme)
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    /* storage unavailable */
  }
  listeners.forEach((l) => l())
}

export const toggleTheme = () => setTheme(current === 'dark' ? 'light' : 'dark')

export function useTheme() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => current,
  )
}
