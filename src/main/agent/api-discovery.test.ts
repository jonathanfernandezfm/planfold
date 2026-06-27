import { describe, it, expect, vi } from 'vitest'

// Stub electron before any backend imports (secrets imports electron at module load).
vi.mock('electron', () => ({
  app: { getPath: () => '' },
  safeStorage: {
    isEncryptionAvailable: () => false,
    encryptString: (s: string) => Buffer.from(s, 'utf8'),
    decryptString: (b: Buffer) => b.toString('utf8')
  }
}))

import { discoverAnthropicModels } from './anthropic-api-backend'
import { discoverCodexModels } from './codex-api-backend'

// ---------------------------------------------------------------------------
// discoverAnthropicModels
// ---------------------------------------------------------------------------

describe('discoverAnthropicModels', () => {
  it('returns [] when no key is configured and no listModels override', async () => {
    const result = await discoverAnthropicModels({ getKey: async () => null })
    expect(result).toEqual([])
  })

  it('maps list output to { id, label } using display_name', async () => {
    const fakeModels = [
      { id: 'claude-opus-4-8', display_name: 'Claude Opus 4.8' },
      { id: 'claude-sonnet-4-6', display_name: 'Claude Sonnet 4.6' }
    ]
    const result = await discoverAnthropicModels({
      getKey: async () => 'fake-key',
      listModels: async function* () {
        for (const m of fakeModels) yield m
      }
    })
    expect(result).toEqual([
      { id: 'claude-opus-4-8', label: 'Claude Opus 4.8' },
      { id: 'claude-sonnet-4-6', label: 'Claude Sonnet 4.6' }
    ])
  })

  it('falls back to id as label when display_name is empty', async () => {
    const result = await discoverAnthropicModels({
      getKey: async () => 'fake-key',
      listModels: async function* () {
        yield { id: 'claude-test', display_name: '' }
      }
    })
    expect(result).toEqual([{ id: 'claude-test', label: 'claude-test' }])
  })

  it('returns [] when listModels throws', async () => {
    const result = await discoverAnthropicModels({
      getKey: async () => 'fake-key',
      listModels: async function* () {
        throw new Error('network error')
        // eslint-disable-next-line no-unreachable
        yield { id: 'never', display_name: '' }
      }
    })
    expect(result).toEqual([])
  })

  it('uses listModels override even without a key', async () => {
    const result = await discoverAnthropicModels({
      getKey: async () => null,
      listModels: async function* () {
        yield { id: 'claude-opus-4-8', display_name: 'Claude Opus 4.8' }
      }
    })
    expect(result).toEqual([{ id: 'claude-opus-4-8', label: 'Claude Opus 4.8' }])
  })
})

// ---------------------------------------------------------------------------
// discoverCodexModels
// ---------------------------------------------------------------------------

describe('discoverCodexModels', () => {
  it('returns [] when no key is configured and no listModels override', async () => {
    const result = await discoverCodexModels({ getKey: async () => null })
    expect(result).toEqual([])
  })

  it('maps list output to { id, label } using id as label', async () => {
    const fakeModels = [{ id: 'gpt-5.5' }, { id: 'gpt-5.4' }]
    const result = await discoverCodexModels({
      getKey: async () => 'fake-key',
      listModels: async function* () {
        for (const m of fakeModels) yield m
      }
    })
    expect(result).toEqual([
      { id: 'gpt-5.5', label: 'gpt-5.5' },
      { id: 'gpt-5.4', label: 'gpt-5.4' }
    ])
  })

  it('returns [] when listModels throws', async () => {
    const result = await discoverCodexModels({
      getKey: async () => 'fake-key',
      listModels: async function* () {
        throw new Error('network error')
        // eslint-disable-next-line no-unreachable
        yield { id: 'never' }
      }
    })
    expect(result).toEqual([])
  })

  it('uses listModels override even without a key', async () => {
    const result = await discoverCodexModels({
      getKey: async () => null,
      listModels: async function* () {
        yield { id: 'gpt-5.5' }
      }
    })
    expect(result).toEqual([{ id: 'gpt-5.5', label: 'gpt-5.5' }])
  })
})
