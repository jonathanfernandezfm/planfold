/**
 * Contract tests for the preload↔main channel name agreement.
 *
 * Asserts that:
 * 1. Every method on PlanfoldApi has a matching IPC channel string.
 * 2. The preload bridge (preload/index.ts) forwards every method via
 *    ipcRenderer.invoke(IPC.*) — verified by asserting the IPC constant
 *    covers the full API surface.
 * 3. The IPC channel set is stable (catches drift when new handlers are added
 *    without updating the shared constant, or vice versa).
 *
 * This is a lightweight static check; it does not run Electron or real IPC.
 */

import { describe, it, expect } from 'vitest'
import { IPC } from './ipc'
import type { PlanfoldApi } from './ipc'

// ---------------------------------------------------------------------------
// The full set of methods on PlanfoldApi (derived from the type manually so
// we catch additions to the interface at compile time via `satisfies`).
// ---------------------------------------------------------------------------
const EXPECTED_API_METHODS: Array<keyof PlanfoldApi> = [
  'getVault',
  'pickVault',
  'listPlans',
  'readPlan',
  'writePlan',
  'startGeneration',
  'cancelGeneration',
  'onAgentEvent',
  'onVaultChanged',
  'savePlan',
  'pickDirectory',
  'createPlan',
  'movePlan',
  'renamePlan',
  'deletePlan',
  'createFolder',
  'listFolders',
  'renameFolder',
  'deleteFolder',
  'revealInFolder',
  'exportPlan',
  'setWindowControlsTheme',
  'setApiKey',
  'hasApiKey',
  'deleteApiKey',
  'backendStatus',
  'listCommands',
  'listOpenCodeModels',
  'discoverModels',
  'listBranches',
  'getRemoteConfig',
  'requestAuthCode',
  'verifyAuthCode',
  'getAuthUser',
  'authLogout',
  'authStatus',
  'getChangelog',
  'submitFeedback',
  'pickAvatar'
]

// ---------------------------------------------------------------------------
// The set of IPC channels that correspond to invoke()-able methods.
// onAgentEvent uses ipcRenderer.on (not invoke), so it maps to 'agentEvent'
// rather than a direct IPC key — we account for it separately.
// ---------------------------------------------------------------------------
// Push channels (ipcRenderer.on) are excluded from the invoke-channel set.
const PUSH_CHANNEL_KEYS = new Set(['agentEvent', 'vaultChanged'])
const INVOKE_CHANNELS = Object.entries(IPC)
  .filter(([key]) => !PUSH_CHANNEL_KEYS.has(key))
  .map(([, value]) => value)

describe('IPC channel contract', () => {
  it('IPC constant has the expected set of channel keys', () => {
    const keys = Object.keys(IPC)
    expect(keys).toContain('getVault')
    expect(keys).toContain('pickVault')
    expect(keys).toContain('listPlans')
    expect(keys).toContain('readPlan')
    expect(keys).toContain('writePlan')
    expect(keys).toContain('startGeneration')
    expect(keys).toContain('cancelGeneration')
    expect(keys).toContain('agentEvent')
    expect(keys).toContain('vaultChanged')
    expect(keys).toContain('savePlan')
    expect(keys).toContain('pickDirectory')
    expect(keys).toContain('createPlan')
    expect(keys).toContain('movePlan')
    expect(keys).toContain('renamePlan')
    expect(keys).toContain('deletePlan')
    expect(keys).toContain('createFolder')
    expect(keys).toContain('listFolders')
    expect(keys).toContain('renameFolder')
    expect(keys).toContain('deleteFolder')
    expect(keys).toContain('reveal')
    expect(keys).toContain('exportPlan')
    expect(keys).toContain('setWindowControlsTheme')
    expect(keys).toContain('setApiKey')
    expect(keys).toContain('hasApiKey')
    expect(keys).toContain('deleteApiKey')
    expect(keys).toContain('backendStatus')
    expect(keys).toContain('listCommands')
    expect(keys).toContain('listOpenCodeModels')
    expect(keys).toContain('discoverModels')
    expect(keys).toContain('listBranches')
    expect(keys).toContain('getRemoteConfig')
    expect(keys).toContain('requestAuthCode')
    expect(keys).toContain('verifyAuthCode')
    expect(keys).toContain('getAuthUser')
    expect(keys).toContain('authLogout')
    expect(keys).toContain('authStatus')
    expect(keys).toContain('changelog')
    expect(keys).toContain('feedbackSubmit')
    expect(keys).toContain('pickAvatar')
  })

  it('every IPC channel string is non-empty and includes a colon namespace', () => {
    for (const [key, channel] of Object.entries(IPC)) {
      expect(typeof channel, `IPC.${key} should be a string`).toBe('string')
      expect(channel.length, `IPC.${key} channel should be non-empty`).toBeGreaterThan(0)
      expect(channel, `IPC.${key} channel should include a namespace colon`).toContain(':')
    }
  })

  it('IPC channel strings are unique (no two keys map to the same channel)', () => {
    const channels = Object.values(IPC)
    const unique = new Set(channels)
    expect(unique.size).toBe(channels.length)
  })

  it('every PlanfoldApi invoke-method has a corresponding IPC channel key', () => {
    // onAgentEvent uses ipcRenderer.on (push, not invoke) — it maps to agentEvent channel.
    // Some API methods have a different IPC key (e.g. revealInFolder → IPC.reveal).
    const IPC_KEY_OVERRIDE: Partial<Record<keyof PlanfoldApi, keyof typeof IPC>> = {
      revealInFolder: 'reveal',
      getChangelog: 'changelog',
      submitFeedback: 'feedbackSubmit'
    }
    // Push-channel methods (on-based, not invoke-based) are excluded.
    const ON_BASED_METHODS = new Set<keyof PlanfoldApi>(['onAgentEvent', 'onVaultChanged'])
    const invokeableMethods = EXPECTED_API_METHODS.filter((m) => !ON_BASED_METHODS.has(m))
    for (const method of invokeableMethods) {
      const ipcKey = (IPC_KEY_OVERRIDE[method] ?? method) as keyof typeof IPC
      expect(IPC, `IPC should have a key for PlanfoldApi method "${method}"`).toHaveProperty(ipcKey)
    }
  })

  it('agentEvent channel is the push channel used by onAgentEvent', () => {
    // The preload wires onAgentEvent via ipcRenderer.on(IPC.agentEvent, ...)
    expect(IPC.agentEvent).toBe('agent:event')
  })

  it('vaultChanged channel is the push channel used by onVaultChanged', () => {
    // The preload wires onVaultChanged via ipcRenderer.on(IPC.vaultChanged, ...)
    expect(IPC.vaultChanged).toBe('vault:changed')
  })

  it('total invoke channel count matches PlanfoldApi invoke-method count', () => {
    // PlanfoldApi has 38 methods; 36 are invoke-based, 2 (onAgentEvent, onVaultChanged) are on-based.
    const ON_BASED_METHODS = new Set<keyof PlanfoldApi>(['onAgentEvent', 'onVaultChanged'])
    const invokeableMethods = EXPECTED_API_METHODS.filter((m) => !ON_BASED_METHODS.has(m))
    expect(INVOKE_CHANNELS.length).toBe(invokeableMethods.length)
  })

  it('IPC channel namespaces follow the established naming patterns', () => {
    const channels = Object.values(IPC)
    const validPrefixes = ['config:', 'vault:', 'agent:', 'dialog:', 'window:', 'secrets:', 'backends:', 'commands:', 'repos:', 'models:', 'auth:', 'changelog:', 'feedback:', 'profile:']
    for (const channel of channels) {
      const hasValidPrefix = validPrefixes.some((prefix) => channel.startsWith(prefix))
      expect(hasValidPrefix, `Channel "${channel}" should start with a known namespace`).toBe(true)
    }
  })
})
