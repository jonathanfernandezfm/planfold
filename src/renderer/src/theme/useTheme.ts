import { useSyncExternalStore } from 'react'

type Theme = 'light' | 'dark'
export const STORAGE_KEY = 'planfold.theme'

function getInitialTheme(): Theme {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (stored === 'light' || stored === 'dark') return stored
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function applyThemeDom(t: Theme): void {
  document.documentElement.dataset.theme = t === 'dark' ? 'dark' : ''
  try {
    localStorage.setItem(STORAGE_KEY, t)
  } catch {
    /* ignore quota / private-mode errors */
  }
}

// Module-level shared store
let themeState: Theme = getInitialTheme()
const listeners = new Set<() => void>()

function emit(): void {
  for (const l of listeners) l()
}

export function setTheme(t: Theme): void {
  themeState = t
  applyThemeDom(t)
  emit()
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

/** @internal — test helper only; reloads state from localStorage */
export function _resetThemeStore(): void {
  themeState = getInitialTheme()
  emit()
}

export function useTheme(): { theme: Theme; setTheme: (t: Theme) => void } {
  const theme = useSyncExternalStore(
    subscribe,
    () => themeState,
    () => themeState
  )
  return { theme, setTheme }
}
