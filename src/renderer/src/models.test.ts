import { describe, it, expect } from 'vitest'
import {
  pickBackendId,
  providerReady,
  providerOfModel,
  modelExists,
  type TransportEnable,
  type StatusMap
} from './models'

const ALL_ENABLED: TransportEnable = {
  claude: { cli: true, api: true },
  codex: { cli: true, api: true },
  opencode: { cli: true, api: false }
}

const CLAUDE_CLI_READY: StatusMap = {
  'claude-cli': { id: 'claude-cli', ready: true, detail: 'Installed' },
  'anthropic-api': { id: 'anthropic-api', ready: false, detail: 'No API key' },
  'codex-cli': { id: 'codex-cli', ready: false, detail: '`codex` not found' },
  'codex-api': { id: 'codex-api', ready: false, detail: 'No API key' }
}

const CLAUDE_API_ONLY_READY: StatusMap = {
  'claude-cli': { id: 'claude-cli', ready: false, detail: '`claude` not found' },
  'anthropic-api': { id: 'anthropic-api', ready: true, detail: 'API key set' },
  'codex-cli': { id: 'codex-cli', ready: false, detail: '`codex` not found' },
  'codex-api': { id: 'codex-api', ready: false, detail: 'No API key' }
}

const CODEX_API_READY: StatusMap = {
  'claude-cli': { id: 'claude-cli', ready: false, detail: '`claude` not found' },
  'anthropic-api': { id: 'anthropic-api', ready: false, detail: 'No API key' },
  'codex-cli': { id: 'codex-cli', ready: false, detail: '`codex` not found' },
  'codex-api': { id: 'codex-api', ready: true, detail: 'API key set' }
}

const NONE_READY: StatusMap = {
  'claude-cli': { id: 'claude-cli', ready: false, detail: '`claude` not found' },
  'anthropic-api': { id: 'anthropic-api', ready: false, detail: 'No API key' },
  'codex-cli': { id: 'codex-cli', ready: false, detail: '`codex` not found' },
  'codex-api': { id: 'codex-api', ready: false, detail: 'No API key' }
}

describe('pickBackendId', () => {
  it('prefers ready CLI when both claude transports are ready', () => {
    const statuses: StatusMap = {
      ...CLAUDE_CLI_READY,
      'anthropic-api': { id: 'anthropic-api', ready: true, detail: 'API key set' }
    }
    expect(pickBackendId('claude-opus-4-8', ALL_ENABLED, statuses)).toBe('claude-cli')
  })

  it('falls back to ready API when CLI is not ready', () => {
    expect(pickBackendId('claude-opus-4-8', ALL_ENABLED, CLAUDE_API_ONLY_READY)).toBe('anthropic-api')
  })

  it('falls back to first enabled transport when none is ready (claude-cli)', () => {
    expect(pickBackendId('gpt-5.5', ALL_ENABLED, NONE_READY)).toBe('codex-cli')
  })

  it('falls back to first enabled transport when both disabled (codex-cli as fallback)', () => {
    const bothDisabled: TransportEnable = {
      claude: { cli: true, api: true },
      codex: { cli: false, api: false },
      opencode: { cli: true, api: false }
    }
    // no enabled transport -> falls back to first transport in array
    expect(pickBackendId('gpt-5.5', bothDisabled, NONE_READY)).toBe('codex-cli')
  })

  it('picks codex-api when codex-cli is disabled but codex-api is enabled and ready', () => {
    const cliDisabled: TransportEnable = {
      claude: { cli: true, api: true },
      codex: { cli: false, api: true },
      opencode: { cli: true, api: false }
    }
    expect(pickBackendId('gpt-5.5', cliDisabled, CODEX_API_READY)).toBe('codex-api')
  })
})

describe('providerReady', () => {
  it('is true when at least one enabled+ready transport exists', () => {
    expect(providerReady('claude', ALL_ENABLED, CLAUDE_CLI_READY)).toBe(true)
    expect(providerReady('codex', ALL_ENABLED, CODEX_API_READY)).toBe(true)
  })

  it('is false when no transport is both enabled and ready', () => {
    expect(providerReady('codex', ALL_ENABLED, CLAUDE_CLI_READY)).toBe(false)
    expect(providerReady('claude', ALL_ENABLED, NONE_READY)).toBe(false)
  })

  it('is false when transport is ready but disabled by user', () => {
    const cliDisabled: TransportEnable = {
      claude: { cli: false, api: false },
      codex: { cli: true, api: true },
      opencode: { cli: true, api: false }
    }
    expect(providerReady('claude', cliDisabled, CLAUDE_CLI_READY)).toBe(false)
  })
})

describe('providerOfModel', () => {
  it('resolves claude models to the claude provider', () => {
    expect(providerOfModel('claude-opus-4-8')?.id).toBe('claude')
    expect(providerOfModel('claude-sonnet-4-6')?.id).toBe('claude')
    expect(providerOfModel('claude-haiku-4-5-20251001')?.id).toBe('claude')
  })

  it('resolves codex models to the codex provider', () => {
    expect(providerOfModel('gpt-5.5')?.id).toBe('codex')
    expect(providerOfModel('gpt-5.4')?.id).toBe('codex')
  })

  it('returns undefined for unknown models', () => {
    expect(providerOfModel('unknown-model')).toBeUndefined()
  })
})

describe('modelExists', () => {
  it('returns true for a static model id', () => {
    expect(modelExists('claude-opus-4-8')).toBe(true)
    expect(modelExists('gpt-5.5')).toBe(true)
  })

  it('returns false for a junk/unknown id', () => {
    expect(modelExists('totally-unknown-model-xyz')).toBe(false)
    expect(modelExists('')).toBe(false)
    expect(modelExists('deprecated-claude-v0')).toBe(false)
  })
})
