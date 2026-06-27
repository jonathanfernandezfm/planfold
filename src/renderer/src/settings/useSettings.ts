import { useCallback, useSyncExternalStore } from 'react'
import type { Effort } from '@shared/agent'
import { DEFAULT_MODEL, DEFAULT_EFFORT, type TransportEnable } from '../models'

export interface Settings {
  defaultModel: string
  defaultEffort: Effort
  defaultContextDirs: string[]
  providers: TransportEnable
  defaultCommands: string[]
  customInstructions: string
}

export const SETTINGS_KEY = 'planfold.settings'
const LEGACY_KEY = 'planfold.genDefaults'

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
  customInstructions: ''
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

/** Deep-merge providers so a stored payload missing some transports upgrades. */
function mergeSettings(stored: Partial<Settings>): Settings {
  const sp = stored.providers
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
    customInstructions: stored.customInstructions ?? ''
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
