import { useSyncExternalStore } from 'react'

const KEY = 'garage.sidebarOpen'
const listeners = new Set<() => void>()

function read(): boolean {
  try {
    return localStorage.getItem(KEY) !== '0'
  } catch {
    return true
  }
}

let open = read()

export function setSidebarOpen(next: boolean) {
  open = next
  try {
    localStorage.setItem(KEY, next ? '1' : '0')
  } catch {
    /* storage unavailable */
  }
  listeners.forEach((l) => l())
}

export const toggleSidebar = () => setSidebarOpen(!open)

export function useSidebarOpen() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => open,
  )
}
