import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useSettings, SETTINGS_KEY, DEFAULT_SETTINGS, _resetSettingsStore } from './useSettings'


beforeEach(() => {
  localStorage.clear()
  _resetSettingsStore()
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
    _resetSettingsStore()
    const { result } = renderHook(() => useSettings())
    expect(result.current.settings).toEqual({
      defaultModel: 'claude-haiku-4-5-20251001',
      defaultEffort: 'high',
      defaultContextDirs: ['/r'],
      providers: {
        claude: { cli: true, api: true },
        codex: { cli: true, api: true },
        opencode: { cli: true, api: false }
      },
      defaultCommands: [],
      customInstructions: ''
    })
  })

  it('prefers the new key over the legacy key when both exist', () => {
    localStorage.setItem('planfold.genDefaults', JSON.stringify({ model: 'legacy' }))
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ defaultModel: 'new' }))
    _resetSettingsStore()
    const { result } = renderHook(() => useSettings())
    expect(result.current.settings.defaultModel).toBe('new')
  })
})

describe('useSettings cross-instance sync', () => {
  it('two concurrent callers stay in sync after update', () => {
    const { result: a } = renderHook(() => useSettings())
    const { result: b } = renderHook(() => useSettings())

    act(() => a.current.update({ defaultModel: 'claude-sonnet-4-6' }))

    expect(a.current.settings.defaultModel).toBe('claude-sonnet-4-6')
    expect(b.current.settings.defaultModel).toBe('claude-sonnet-4-6')
  })

  it('update from second caller is reflected in first caller', () => {
    const { result: a } = renderHook(() => useSettings())
    const { result: b } = renderHook(() => useSettings())

    act(() => b.current.update({ defaultEffort: 'high' }))

    expect(a.current.settings.defaultEffort).toBe('high')
    expect(b.current.settings.defaultEffort).toBe('high')
  })

  it('persists to localStorage when update is called from any caller', () => {
    const { result: a } = renderHook(() => useSettings())
    act(() => a.current.update({ defaultContextDirs: ['/foo'] }))
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}')).toMatchObject({
      defaultContextDirs: ['/foo']
    })
  })
})

describe('useSettings customInstructions', () => {
  it('default customInstructions is an empty string', () => {
    const { result } = renderHook(() => useSettings())
    expect(result.current.settings.customInstructions).toBe('')
  })

  it('a stored payload without customInstructions merges to empty string', () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ defaultModel: 'claude-sonnet-4-6' }))
    _resetSettingsStore()
    const { result } = renderHook(() => useSettings())
    expect(result.current.settings.customInstructions).toBe('')
  })

  it('persists and reads back customInstructions', () => {
    const { result } = renderHook(() => useSettings())
    act(() => result.current.update({ customInstructions: 'Always include a rollback section.' }))
    const { result: second } = renderHook(() => useSettings())
    expect(second.current.settings.customInstructions).toBe('Always include a rollback section.')
  })
})

describe('useSettings transport toggles + upgrade', () => {
  it('persists a provider transport toggle', () => {
    const { result } = renderHook(() => useSettings())
    act(() =>
      result.current.update({
        providers: {
          claude: { cli: false, api: true },
          codex: { cli: true, api: true },
          opencode: { cli: true, api: false }
        }
      })
    )
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}')).toMatchObject({
      providers: { claude: { cli: false } }
    })
  })

  it('upgrades an old payload (with defaultBackendId, no providers) to default transports', () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ defaultModel: 'claude-sonnet-4-6', defaultBackendId: 'anthropic-api' })
    )
    _resetSettingsStore()
    const { result } = renderHook(() => useSettings())
    expect(result.current.settings.providers).toEqual({
      claude: { cli: true, api: true },
      codex: { cli: true, api: true },
      opencode: { cli: true, api: false }
    })
    expect((result.current.settings as unknown as Record<string, unknown>).defaultBackendId).toBeUndefined()
  })
})
