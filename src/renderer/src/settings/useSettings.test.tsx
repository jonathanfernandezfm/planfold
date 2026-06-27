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
      createInstructions: '',
      reviseInstructions: '',
      editInstructions: '',
      profile: { name: '', email: '', color: '#5b53e0' },
      backendConfig: {},
      repositories: []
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

describe('useSettings per-mode instructions', () => {
  it('default per-mode instructions are empty strings', () => {
    const { result } = renderHook(() => useSettings())
    expect(result.current.settings.createInstructions).toBe('')
    expect(result.current.settings.reviseInstructions).toBe('')
    expect(result.current.settings.editInstructions).toBe('')
  })

  it('a stored payload without any instruction fields merges to empty strings', () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ defaultModel: 'claude-sonnet-4-6' }))
    _resetSettingsStore()
    const { result } = renderHook(() => useSettings())
    expect(result.current.settings.createInstructions).toBe('')
    expect(result.current.settings.reviseInstructions).toBe('')
    expect(result.current.settings.editInstructions).toBe('')
  })

  it('persists and reads back each per-mode instruction independently', () => {
    const { result } = renderHook(() => useSettings())
    act(() => result.current.update({
      createInstructions: 'Always include a rollback section.',
      reviseInstructions: 'Use imperative tone.',
      editInstructions: 'Make minimal changes.'
    }))
    const { result: second } = renderHook(() => useSettings())
    expect(second.current.settings.createInstructions).toBe('Always include a rollback section.')
    expect(second.current.settings.reviseInstructions).toBe('Use imperative tone.')
    expect(second.current.settings.editInstructions).toBe('Make minimal changes.')
  })

  it('migrates legacy customInstructions to all three fields when none of the new fields exist', () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ defaultModel: 'claude-sonnet-4-6', customInstructions: 'House style guide.' })
    )
    _resetSettingsStore()
    const { result } = renderHook(() => useSettings())
    expect(result.current.settings.createInstructions).toBe('House style guide.')
    expect(result.current.settings.reviseInstructions).toBe('House style guide.')
    expect(result.current.settings.editInstructions).toBe('House style guide.')
  })

  it('ignores legacy customInstructions when any new per-mode field is already present', () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        customInstructions: 'Old value.',
        createInstructions: 'New create.',
        // reviseInstructions and editInstructions absent — should default to ''
      })
    )
    _resetSettingsStore()
    const { result } = renderHook(() => useSettings())
    // createInstructions is set; revise/edit default to '' (NOT seeded from legacy)
    expect(result.current.settings.createInstructions).toBe('New create.')
    expect(result.current.settings.reviseInstructions).toBe('')
    expect(result.current.settings.editInstructions).toBe('')
  })
})

describe('useSettings repositories', () => {
  it('default repositories is an empty array', () => {
    const { result } = renderHook(() => useSettings())
    expect(result.current.settings.repositories).toEqual([])
  })

  it('persists and reads back repositories', () => {
    const { result } = renderHook(() => useSettings())
    act(() =>
      result.current.update({
        repositories: [
          { id: 'r1', path: '/repo/a', alias: 'a', branch: 'main' },
          { id: 'r2', path: '/repo/b', alias: 'b', branch: null }
        ]
      })
    )
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}').repositories).toEqual([
      { id: 'r1', path: '/repo/a', alias: 'a', branch: 'main' },
      { id: 'r2', path: '/repo/b', alias: 'b', branch: null }
    ])
    const { result: second } = renderHook(() => useSettings())
    expect(second.current.settings.repositories).toHaveLength(2)
    expect(second.current.settings.repositories[0].alias).toBe('a')
  })

  it('upgrades an old payload without repositories to []', () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ defaultModel: 'claude-sonnet-4-6' }))
    _resetSettingsStore()
    const { result } = renderHook(() => useSettings())
    expect(result.current.settings.repositories).toEqual([])
  })

  it('ignores a non-array repositories value', () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ defaultModel: 'claude-sonnet-4-6', repositories: 'nope' })
    )
    _resetSettingsStore()
    const { result } = renderHook(() => useSettings())
    expect(result.current.settings.repositories).toEqual([])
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

describe('useSettings profile', () => {
  it('default profile is empty with the first preset color', () => {
    const { result } = renderHook(() => useSettings())
    expect(result.current.settings.profile).toEqual({ name: '', email: '', color: '#5b53e0' })
  })

  it('merges an old payload without profile to the default profile', () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ defaultModel: 'claude-sonnet-4-6' })
    )
    _resetSettingsStore()
    const { result } = renderHook(() => useSettings())
    expect(result.current.settings.profile).toEqual({ name: '', email: '', color: '#5b53e0' })
  })

  it('preserves a stored profile and fills missing sub-fields defensively', () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ profile: { name: 'Ada Lovelace' } })
    )
    _resetSettingsStore()
    const { result } = renderHook(() => useSettings())
    expect(result.current.settings.profile).toEqual({
      name: 'Ada Lovelace',
      email: '',
      color: '#5b53e0'
    })
  })

  it('persists and reads back a profile update', () => {
    const { result } = renderHook(() => useSettings())
    act(() =>
      result.current.update({
        profile: { name: 'Grace Hopper', email: 'grace@example.com', color: '#4ca06a' }
      })
    )
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}')).toMatchObject({
      profile: { name: 'Grace Hopper', email: 'grace@example.com', color: '#4ca06a' }
    })
    const { result: second } = renderHook(() => useSettings())
    expect(second.current.settings.profile).toEqual({
      name: 'Grace Hopper',
      email: 'grace@example.com',
      color: '#4ca06a'
    })
  })
})

describe('useSettings backendConfig', () => {
  it('defaults to an empty object', () => {
    const { result } = renderHook(() => useSettings())
    expect(result.current.settings.backendConfig).toEqual({})
  })

  it('merges to an empty object when a stored payload lacks backendConfig', () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ defaultModel: 'claude-sonnet-4-6' }))
    _resetSettingsStore()
    const { result } = renderHook(() => useSettings())
    expect(result.current.settings.backendConfig).toEqual({})
  })

  it('persists and reads back a per-backend config', () => {
    const { result } = renderHook(() => useSettings())
    act(() =>
      result.current.update({
        backendConfig: { 'claude-cli': { extraArgs: '--verbose --no-cache', timeoutSec: 30 } }
      })
    )
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}')).toMatchObject({
      backendConfig: { 'claude-cli': { extraArgs: '--verbose --no-cache', timeoutSec: 30 } }
    })
    const { result: second } = renderHook(() => useSettings())
    expect(second.current.settings.backendConfig['claude-cli']).toEqual({
      extraArgs: '--verbose --no-cache',
      timeoutSec: 30
    })
  })
})
