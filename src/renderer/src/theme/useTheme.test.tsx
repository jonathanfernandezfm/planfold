import { describe, it, expect, beforeEach, vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useTheme, STORAGE_KEY, _resetThemeStore, setPreference } from './useTheme'

// ---------------------------------------------------------------------------
// matchMedia mock helpers
// ---------------------------------------------------------------------------

type ChangeListener = (e: { matches: boolean }) => void

interface MockMql {
  matches: boolean
  _listeners: ChangeListener[]
  addEventListener: (event: string, cb: ChangeListener) => void
  removeEventListener: (event: string, cb: ChangeListener) => void
  addListener: (cb: ChangeListener) => void
  removeListener: (cb: ChangeListener) => void
  dispatchEvent: () => boolean
  onchange: null
  media: string
  /** Test helper — simulate an OS scheme change */
  _fire: (matches: boolean) => void
}

function createMockMql(matches: boolean): MockMql {
  const mql: MockMql = {
    matches,
    media: '(prefers-color-scheme: dark)',
    onchange: null,
    _listeners: [],
    addEventListener(_event: string, cb: ChangeListener) {
      this._listeners.push(cb)
    },
    removeEventListener(_event: string, cb: ChangeListener) {
      this._listeners = this._listeners.filter((l) => l !== cb)
    },
    addListener(cb: ChangeListener) {
      this._listeners.push(cb)
    },
    removeListener(cb: ChangeListener) {
      this._listeners = this._listeners.filter((l) => l !== cb)
    },
    dispatchEvent: () => false,
    _fire(nextMatches: boolean) {
      this.matches = nextMatches
      for (const l of this._listeners) l({ matches: nextMatches })
    }
  }
  return mql
}

let currentMql: MockMql = createMockMql(false)

beforeEach(() => {
  // Reset mock MQL (light = no dark match)
  currentMql = createMockMql(false)
  vi.spyOn(window, 'matchMedia').mockImplementation((_query: string) => currentMql as unknown as MediaQueryList)

  localStorage.clear()
  document.documentElement.dataset.theme = ''
  _resetThemeStore()
})

// ---------------------------------------------------------------------------
// Basic preference + resolved theme
// ---------------------------------------------------------------------------

describe('useTheme — initial state', () => {
  it('defaults to system preference when nothing stored', () => {
    const { result } = renderHook(() => useTheme())
    expect(result.current.preference).toBe('system')
  })

  it('resolves to light when OS prefers light (matchMedia matches=false)', () => {
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('light')
  })

  it('resolves to dark when OS prefers dark (matchMedia matches=true)', () => {
    currentMql = createMockMql(true)
    vi.spyOn(window, 'matchMedia').mockImplementation(() => currentMql as unknown as MediaQueryList)
    localStorage.clear()
    _resetThemeStore()

    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('dark')
    expect(result.current.preference).toBe('system')
  })

  it('returns stored preference when localStorage has "light"', () => {
    localStorage.setItem(STORAGE_KEY, 'light')
    _resetThemeStore()
    const { result } = renderHook(() => useTheme())
    expect(result.current.preference).toBe('light')
    expect(result.current.theme).toBe('light')
  })

  it('returns stored preference when localStorage has "dark"', () => {
    localStorage.setItem(STORAGE_KEY, 'dark')
    _resetThemeStore()
    const { result } = renderHook(() => useTheme())
    expect(result.current.preference).toBe('dark')
    expect(result.current.theme).toBe('dark')
  })

  it('returns stored preference when localStorage has "system"', () => {
    localStorage.setItem(STORAGE_KEY, 'system')
    _resetThemeStore()
    const { result } = renderHook(() => useTheme())
    expect(result.current.preference).toBe('system')
  })
})

// ---------------------------------------------------------------------------
// setTheme / setPreference
// ---------------------------------------------------------------------------

describe('useTheme — setTheme (backward-compat)', () => {
  it('sets document.documentElement.dataset.theme to "dark" after setTheme("dark")', () => {
    const { result } = renderHook(() => useTheme())
    act(() => result.current.setTheme('dark'))
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('sets document.documentElement.dataset.theme to "" after setTheme("light")', () => {
    localStorage.setItem(STORAGE_KEY, 'dark')
    _resetThemeStore()
    const { result } = renderHook(() => useTheme())
    act(() => result.current.setTheme('light'))
    expect(document.documentElement.dataset.theme).toBe('')
  })

  it('persists preference to localStorage after setTheme', () => {
    const { result } = renderHook(() => useTheme())
    act(() => result.current.setTheme('dark'))
    expect(localStorage.getItem(STORAGE_KEY)).toBe('dark')
  })
})

describe('useTheme — setPreference', () => {
  it('setPreference("system") stores "system" in localStorage', () => {
    const { result } = renderHook(() => useTheme())
    act(() => result.current.setPreference('system'))
    expect(localStorage.getItem(STORAGE_KEY)).toBe('system')
    expect(result.current.preference).toBe('system')
  })

  it('setPreference("dark") resolves to dark regardless of OS', () => {
    const { result } = renderHook(() => useTheme())
    // OS is light (matches=false), but explicit dark preference wins
    act(() => result.current.setPreference('dark'))
    expect(result.current.theme).toBe('dark')
    expect(result.current.preference).toBe('dark')
  })

  it('setPreference("light") resolves to light regardless of OS', () => {
    currentMql = createMockMql(true)
    vi.spyOn(window, 'matchMedia').mockImplementation(() => currentMql as unknown as MediaQueryList)
    _resetThemeStore()

    const { result } = renderHook(() => useTheme())
    act(() => result.current.setPreference('light'))
    expect(result.current.theme).toBe('light')
    expect(result.current.preference).toBe('light')
  })
})

// ---------------------------------------------------------------------------
// OS matchMedia change events
// ---------------------------------------------------------------------------

describe('useTheme — OS change events', () => {
  it('preference=system: OS change to dark updates resolved theme and emits', () => {
    localStorage.setItem(STORAGE_KEY, 'system')
    _resetThemeStore()

    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('light') // OS is light initially

    act(() => {
      currentMql._fire(true) // OS switches to dark
    })

    expect(result.current.theme).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('preference=system: OS change back to light updates resolved theme', () => {
    currentMql = createMockMql(true) // start with OS dark
    vi.spyOn(window, 'matchMedia').mockImplementation(() => currentMql as unknown as MediaQueryList)
    localStorage.setItem(STORAGE_KEY, 'system')
    _resetThemeStore()

    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('dark')

    act(() => {
      currentMql._fire(false) // OS switches to light
    })

    expect(result.current.theme).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('')
  })

  it('preference=light: OS change is ignored', () => {
    localStorage.setItem(STORAGE_KEY, 'light')
    _resetThemeStore()

    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('light')

    act(() => {
      currentMql._fire(true) // OS switches to dark, should be ignored
    })

    expect(result.current.theme).toBe('light')
    expect(result.current.preference).toBe('light')
  })

  it('preference=dark: OS change is ignored', () => {
    localStorage.setItem(STORAGE_KEY, 'dark')
    _resetThemeStore()

    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('dark')

    act(() => {
      currentMql._fire(false) // OS switches to light, should be ignored
    })

    expect(result.current.theme).toBe('dark')
    expect(result.current.preference).toBe('dark')
  })

  it('switching from system to light stops reacting to OS changes', () => {
    localStorage.setItem(STORAGE_KEY, 'system')
    _resetThemeStore()

    const { result } = renderHook(() => useTheme())

    // Switch to explicit light
    act(() => result.current.setPreference('light'))
    expect(result.current.theme).toBe('light')

    // OS changes — should not affect resolved theme
    act(() => {
      currentMql._fire(true)
    })

    expect(result.current.theme).toBe('light')
  })
})

// ---------------------------------------------------------------------------
// STORAGE_KEY stores the preference (not the resolved value)
// ---------------------------------------------------------------------------

describe('useTheme — STORAGE_KEY stores preference', () => {
  it('stores "system" when preference is system', () => {
    const { result } = renderHook(() => useTheme())
    act(() => result.current.setPreference('system'))
    expect(localStorage.getItem(STORAGE_KEY)).toBe('system')
  })

  it('stores "light" when preference is light', () => {
    const { result } = renderHook(() => useTheme())
    act(() => result.current.setPreference('light'))
    expect(localStorage.getItem(STORAGE_KEY)).toBe('light')
  })

  it('stores "dark" when preference is dark', () => {
    const { result } = renderHook(() => useTheme())
    act(() => result.current.setPreference('dark'))
    expect(localStorage.getItem(STORAGE_KEY)).toBe('dark')
  })

  it('OS changes do not overwrite the stored preference', () => {
    localStorage.setItem(STORAGE_KEY, 'system')
    _resetThemeStore()

    renderHook(() => useTheme())
    act(() => { currentMql._fire(true) })

    // Preference should still be "system", not the resolved "dark"
    expect(localStorage.getItem(STORAGE_KEY)).toBe('system')
  })
})

// ---------------------------------------------------------------------------
// Cross-instance sync
// ---------------------------------------------------------------------------

describe('useTheme cross-instance sync', () => {
  it('two concurrent callers stay in sync after setTheme', () => {
    const { result: a } = renderHook(() => useTheme())
    const { result: b } = renderHook(() => useTheme())

    act(() => a.current.setTheme('dark'))

    expect(a.current.theme).toBe('dark')
    expect(b.current.theme).toBe('dark')
  })

  it('setTheme from second caller is reflected in first caller', () => {
    const { result: a } = renderHook(() => useTheme())
    const { result: b } = renderHook(() => useTheme())

    act(() => b.current.setTheme('dark'))

    expect(a.current.theme).toBe('dark')
    expect(b.current.theme).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('OS change propagates to all callers when system preference', () => {
    localStorage.setItem(STORAGE_KEY, 'system')
    _resetThemeStore()

    const { result: a } = renderHook(() => useTheme())
    const { result: b } = renderHook(() => useTheme())

    act(() => { currentMql._fire(true) })

    expect(a.current.theme).toBe('dark')
    expect(b.current.theme).toBe('dark')
  })
})

// ---------------------------------------------------------------------------
// setPreference exported function (module-level)
// ---------------------------------------------------------------------------

describe('setPreference module-level export', () => {
  it('updates store directly without hook', () => {
    act(() => setPreference('dark'))
    const { result } = renderHook(() => useTheme())
    expect(result.current.preference).toBe('dark')
    expect(result.current.theme).toBe('dark')
  })
})
