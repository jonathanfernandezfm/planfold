import { useCallback, useState } from 'react'
import type { Effort } from '@shared/agent'
import { DEFAULT_MODEL, DEFAULT_EFFORT } from '../models'

export interface Settings {
  defaultModel: string
  defaultEffort: Effort
  defaultContextDirs: string[]
}

export const SETTINGS_KEY = 'planfold.settings'
const LEGACY_KEY = 'planfold.genDefaults'

export const DEFAULT_SETTINGS: Settings = {
  defaultModel: DEFAULT_MODEL,
  defaultEffort: DEFAULT_EFFORT,
  defaultContextDirs: []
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

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (raw) return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) }
  } catch {
    /* fall through to legacy */
  }
  return { ...DEFAULT_SETTINGS, ...readLegacy() }
}

export function useSettings(): {
  settings: Settings
  update: (patch: Partial<Settings>) => void
} {
  const [settings, setSettings] = useState<Settings>(loadSettings)

  const update = useCallback((patch: Partial<Settings>): void => {
    setSettings((prev) => {
      const next = { ...prev, ...patch }
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(next))
      } catch {
        /* ignore quota / private-mode errors */
      }
      return next
    })
  }, [])

  return { settings, update }
}
