import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useTheme, STORAGE_KEY, _resetThemeStore } from './useTheme'

beforeEach(() => {
  localStorage.clear()
  document.documentElement.dataset.theme = ''
  _resetThemeStore()
})

describe('useTheme', () => {
  it('returns light theme when nothing stored and system prefers light', () => {
    const { result } = renderHook(() => useTheme())
    // vitest setup stubs matchMedia to return matches: false (light)
    expect(result.current.theme).toBe('light')
  })

  it('returns stored theme when localStorage has a value', () => {
    localStorage.setItem(STORAGE_KEY, 'dark')
    _resetThemeStore()
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('dark')
  })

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

  it('persists to localStorage after setTheme', () => {
    const { result } = renderHook(() => useTheme())
    act(() => result.current.setTheme('dark'))
    expect(localStorage.getItem(STORAGE_KEY)).toBe('dark')
  })
})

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
})
