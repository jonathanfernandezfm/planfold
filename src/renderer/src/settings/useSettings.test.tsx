import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useSettings, SETTINGS_KEY, DEFAULT_SETTINGS } from './useSettings'

beforeEach(() => {
  localStorage.clear()
})

describe('useSettings', () => {
  it('returns defaults when nothing is stored', () => {
    const { result } = renderHook(() => useSettings())
    expect(result.current.settings).toEqual(DEFAULT_SETTINGS)
  })

  it('persists a patch and reads it back on next mount', () => {
    const { result } = renderHook(() => useSettings())
    act(() => result.current.update({ defaultModel: 'claude-sonnet-4-6' }))
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}')).toMatchObject({
      defaultModel: 'claude-sonnet-4-6'
    })
    const { result: second } = renderHook(() => useSettings())
    expect(second.current.settings.defaultModel).toBe('claude-sonnet-4-6')
  })

  it('migrates the legacy planfold.genDefaults key on first read', () => {
    localStorage.setItem(
      'planfold.genDefaults',
      JSON.stringify({ model: 'claude-haiku-4-5-20251001', effort: 'high', contextDirs: ['/r'] })
    )
    const { result } = renderHook(() => useSettings())
    expect(result.current.settings).toEqual({
      defaultModel: 'claude-haiku-4-5-20251001',
      defaultEffort: 'high',
      defaultContextDirs: ['/r']
    })
  })

  it('prefers the new key over the legacy key when both exist', () => {
    localStorage.setItem('planfold.genDefaults', JSON.stringify({ model: 'legacy' }))
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ defaultModel: 'new' }))
    const { result } = renderHook(() => useSettings())
    expect(result.current.settings.defaultModel).toBe('new')
  })
})
