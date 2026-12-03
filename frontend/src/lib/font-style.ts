import { useSyncExternalStore } from 'react'

export interface FontStyle {
  id: string
  label: string
  stack: string
}

const MALAYALAM = "'Noto Sans Malayalam', 'Nirmala UI', 'Malayalam Sangam MN'"

export const FONT_STYLES: FontStyle[] = [
  {
    id: 'inter',
    label: 'Inter',
    stack: `'Inter Variable', 'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, ${MALAYALAM}, sans-serif`,
  },
  {
    id: 'system',
    label: 'System',
    stack: `system-ui, -apple-system, 'Segoe UI', Roboto, ${MALAYALAM}, sans-serif`,
  },
  {
    id: 'rounded',
    label: 'Rounded',
    stack: `ui-rounded, 'SF Pro Rounded', 'Nunito', 'Segoe UI', system-ui, ${MALAYALAM}, sans-serif`,
  },
  {
    id: 'serif',
    label: 'Serif',
    stack: `ui-serif, Georgia, 'Times New Roman', ${MALAYALAM}, serif`,
  },
  {
    id: 'mono',
    label: 'Mono',
    stack: `ui-monospace, 'SF Mono', Menlo, Consolas, ${MALAYALAM}, monospace`,
  },
]

const KEY = 'garage.fontStyle'
const listeners = new Set<() => void>()

function read(): string {
  try {
    const id = localStorage.getItem(KEY)
    if (id && FONT_STYLES.some((f) => f.id === id)) return id
  } catch {
    /* storage unavailable */
  }
  return FONT_STYLES[0].id
}

let current = read()

function apply(id: string) {
  const font = FONT_STYLES.find((f) => f.id === id) ?? FONT_STYLES[0]
  document.documentElement.style.setProperty('--app-font', font.stack)
}

/** Call once at startup so the saved choice is applied before first paint. */
export function initFontStyle() {
  apply(current)
}

export function setFontStyle(id: string) {
  current = id
  apply(id)
  try {
    localStorage.setItem(KEY, id)
  } catch {
    /* storage unavailable */
  }
  listeners.forEach((l) => l())
}

export function useFontStyle() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => current,
  )
}
