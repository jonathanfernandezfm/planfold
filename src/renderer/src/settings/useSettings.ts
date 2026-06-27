import { useCallback, useSyncExternalStore } from 'react'
import type { Effort } from '@shared/agent'
import { DEFAULT_MODEL, DEFAULT_EFFORT, type TransportEnable } from '../models'
import type { RepoRef } from '../repos'
export type { RepoRef } from '../repos'

export interface Profile {
  name: string
  email: string
  color: string
  /** Base64 data URL of the uploaded avatar image (e.g. `data:image/png;base64,…`). */
  avatar?: string
}

export interface BackendRunConfig {
  /** Space-separated extra CLI args. Validated to a flag charset at spawn time. */
  extraArgs?: string
  /** Kill the run after this many seconds. Empty/undefined ⇒ no timeout. */
  timeoutSec?: number
}

export interface Settings {
  defaultModel: string
  defaultEffort: Effort
  defaultContextDirs: string[]
  providers: TransportEnable
  defaultCommands: string[]
  createInstructions: string
  reviseInstructions: string
  editInstructions: string
  profile: Profile
  /** Per-CLI-backend run options, keyed by backendId (e.g. 'claude-cli'). */
  backendConfig: Record<string, BackendRunConfig>
  repositories: RepoRef[]
}

export const SETTINGS_KEY = 'planfold.settings'
const LEGACY_KEY = 'planfold.genDefaults'

/** Preset avatar colors (theme-friendly: accent + brand-ish/neutral tones). */
export const PROFILE_COLORS: readonly string[] = [
  '#5b53e0', // accent indigo
  '#4ca06a', // done green
  '#e9a23b', // doing amber
  '#2c2895', // accent-deep indigo
  '#9a948a' // neutral gray
]

const DEFAULT_PROVIDERS: TransportEnable = {
  claude: { cli: true, api: true },
  codex: { cli: true, api: true },
  opencode: { cli: true, api: false }
}

export const DEFAULT_SETTINGS: Settings = {
  defaultModel: DEFAULT_MODEL,
  defaultEffort: DEFAULT_EFFORT,
  defaultContextDirs: [],
  providers: DEFAULT_PROVIDERS,
  defaultCommands: [],
  createInstructions: '',
  reviseInstructions: '',
  editInstructions: '',
  profile: { name: '', email: '', color: PROFILE_COLORS[0] },
  backendConfig: {},
  repositories: []
}

function readLegacy(): Partial<Settings> {
  try {
    const d = JSON.parse(localStorage.getItem(LEGACY_KEY) ?? '') as Partial<{
      model: string
      effort: Effort
      contextDirs: string[]
    }>
    return {
      ...(d.model != null ? { defaultModel: d.model } : null),
      ...(d.effort != null ? { defaultEffort: d.effort } : null),
      ...(d.contextDirs != null ? { defaultContextDirs: d.contextDirs } : null)
    }
  } catch {
    return {}
  }
}

/** Deep-merge providers so a stored payload missing some transports upgrades.
 *  Migration: if the stored payload has the old `customInstructions` field but
 *  not the new per-mode fields, seed all three new fields with the old value so
 *  existing users keep their behavior.
 */
function mergeSettings(stored: Partial<Settings> & { customInstructions?: string }): Settings {
  const sp = stored.providers
  // Backward-compatible migration from the single `customInstructions` field
  // (plan 113) to the three per-mode fields introduced by plan 116.
  const legacy = stored.customInstructions ?? ''
  const hasNewFields =
    'createInstructions' in stored ||
    'reviseInstructions' in stored ||
    'editInstructions' in stored
  const fallback = hasNewFields ? '' : legacy
  return {
    defaultModel: stored.defaultModel ?? DEFAULT_MODEL,
    defaultEffort: stored.defaultEffort ?? DEFAULT_EFFORT,
    defaultContextDirs: stored.defaultContextDirs ?? [],
    providers: {
      claude: { cli: sp?.claude?.cli ?? true, api: sp?.claude?.api ?? true },
      codex: { cli: sp?.codex?.cli ?? true, api: sp?.codex?.api ?? true },
      opencode: { cli: sp?.opencode?.cli ?? true, api: sp?.opencode?.api ?? false }
    },
    defaultCommands: stored.defaultCommands ?? [],
    createInstructions: stored.createInstructions ?? fallback,
    reviseInstructions: stored.reviseInstructions ?? fallback,
    editInstructions: stored.editInstructions ?? fallback,
    profile: {
      name: stored.profile?.name ?? '',
      email: stored.profile?.email ?? '',
      color: stored.profile?.color ?? DEFAULT_SETTINGS.profile.color,
      ...(stored.profile?.avatar != null ? { avatar: stored.profile.avatar } : {})
    },
    backendConfig: stored.backendConfig ?? {},
    repositories: Array.isArray(stored.repositories) ? stored.repositories : []
  }
}

function loadSettings(): Settings {
  const fromStore = (): Partial<Settings> | null => {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY)
      return raw ? (JSON.parse(raw) as Partial<Settings>) : null
    } catch {
      return null
    }
  }
  const stored = fromStore()
  if (stored) return mergeSettings(stored)
  return { ...DEFAULT_SETTINGS, ...readLegacy() }
}

// Module-level shared store
let settingsState: Settings = loadSettings()
const listeners = new Set<() => void>()

function emit(): void {
  for (const l of listeners) l()
}

function setSettings(next: Settings): void {
  settingsState = next
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next))
  } catch {
    /* ignore quota / private-mode errors */
  }
  emit()
}

export function updateSettings(patch: Partial<Settings>): void {
  setSettings({ ...settingsState, ...patch })
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

// Sync across browser windows/tabs
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === SETTINGS_KEY) {
      settingsState = loadSettings()
      emit()
    }
  })
}

/** @internal — test helper only; reloads state from localStorage */
export function _resetSettingsStore(): void {
  settingsState = loadSettings()
  emit()
}

export function useSettings(): {
  settings: Settings
  update: (patch: Partial<Settings>) => void
} {
  const settings = useSyncExternalStore(
    subscribe,
    () => settingsState,
    () => settingsState
  )
  const update = useCallback((patch: Partial<Settings>) => updateSettings(patch), [])
  return { settings, update }
}
