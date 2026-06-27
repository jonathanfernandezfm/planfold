import { useSyncExternalStore } from 'react'

export type ThemePreference = 'light' | 'dark' | 'system'
export type Theme = 'light' | 'dark'
export const STORAGE_KEY = 'planfold.theme'

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function getOsTheme(): Theme {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function resolveTheme(pref: ThemePreference): Theme {
  return pref === 'system' ? getOsTheme() : pref
}

function getInitialPreference(): ThemePreference {
  const stored =
    typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null
  if (stored === 'light' || stored === 'dark' || stored === 'system') return stored
  // New installs default to 'system' to follow OS preference automatically.
  return 'system'
}

function applyThemeDom(t: Theme): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = t === 'dark' ? 'dark' : ''
  }
}

function persistPreference(pref: ThemePreference): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, pref)
    }
  } catch {
    /* ignore quota / private-mode errors */
  }
}

// ---------------------------------------------------------------------------
// Module-level shared store
// ---------------------------------------------------------------------------

let preferenceState: ThemePreference = getInitialPreference()
let themeState: Theme = resolveTheme(preferenceState)
const listeners = new Set<() => void>()

function emit(): void {
  for (const l of listeners) l()
}

// OS matchMedia change listener — only has effect when preference is 'system'
function handleOsChange(): void {
  if (preferenceState === 'system') {
    const next = getOsTheme()
    if (next !== themeState) {
      themeState = next
      applyThemeDom(themeState)
      emit()
    }
  }
}

// ---------------------------------------------------------------------------
// OS MQL management — re-attachable so tests can swap the matchMedia mock
// ---------------------------------------------------------------------------

let _attachedMql: MediaQueryList | null = null

function attachOsListener(): void {
  if (typeof window === 'undefined' || !window.matchMedia) return
  const mql = window.matchMedia('(prefers-color-scheme: dark)')
  if (_attachedMql === mql) return // already attached to this instance
  // Detach from previous MQL if any
  if (_attachedMql) {
    if (typeof _attachedMql.removeEventListener === 'function') {
      _attachedMql.removeEventListener('change', handleOsChange)
    } else if (typeof _attachedMql.removeListener === 'function') {
      // eslint-disable-next-line @typescript-eslint/no-deprecated
      _attachedMql.removeListener(handleOsChange)
    }
  }
  // Attach to the new MQL
  if (typeof mql.addEventListener === 'function') {
    mql.addEventListener('change', handleOsChange)
  } else if (typeof mql.addListener === 'function') {
    // Older Safari / Chromium 79-
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    mql.addListener(handleOsChange)
  }
  _attachedMql = mql
}

// Attach at module load
attachOsListener()

// Apply initial theme to DOM
applyThemeDom(themeState)

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function setPreference(pref: ThemePreference): void {
  preferenceState = pref
  themeState = resolveTheme(pref)
  persistPreference(pref)
  applyThemeDom(themeState)
  emit()
}

/**
 * Backward-compatible: sets a concrete light/dark preference (maps 1:1 to
 * a preference value so existing call sites don't need updating).
 */
export function setTheme(t: Theme): void {
  setPreference(t)
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

/** @internal — test helper only; reloads state from localStorage */
export function _resetThemeStore(): void {
  preferenceState = getInitialPreference()
  themeState = resolveTheme(preferenceState)
  applyThemeDom(themeState)
  // Detach from whatever MQL we currently hold, then re-attach to whatever
  // window.matchMedia returns now (allows tests to swap the mock).
  if (_attachedMql) {
    if (typeof _attachedMql.removeEventListener === 'function') {
      _attachedMql.removeEventListener('change', handleOsChange)
    } else if (typeof _attachedMql.removeListener === 'function') {
      // eslint-disable-next-line @typescript-eslint/no-deprecated
      _attachedMql.removeListener(handleOsChange)
    }
    _attachedMql = null
  }
  attachOsListener()
  emit()
}

export function useTheme(): {
  theme: Theme
  preference: ThemePreference
  setPreference: (pref: ThemePreference) => void
  /** @deprecated use setPreference — kept for backward compatibility */
  setTheme: (t: Theme) => void
} {
  const theme = useSyncExternalStore(
    subscribe,
    () => themeState,
    () => themeState
  )
  const preference = useSyncExternalStore(
    subscribe,
    () => preferenceState,
    () => preferenceState
  )
  return { theme, preference, setPreference, setTheme }
}
