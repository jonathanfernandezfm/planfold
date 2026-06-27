import { useEffect, useState } from 'react'
import type { RemoteConfig } from '@shared/ipc'

export interface RemoteConfigState extends RemoteConfig {
  loading: boolean
}

const INITIAL_STATE: RemoteConfigState = {
  flags: {},
  announcement: null,
  minSupportedVersion: null,
  loading: true
}

/**
 * Fetches remote config once on mount via IPC. Returns the config plus a
 * `loading` flag. Falls back to the built-in defaults on error (the main
 * process handles all network/cache logic and never rejects).
 */
export function useRemoteConfig(): RemoteConfigState {
  const [state, setState] = useState<RemoteConfigState>(INITIAL_STATE)

  useEffect(() => {
    let cancelled = false
    window.planfold
      .getRemoteConfig()
      .then((config) => {
        if (!cancelled) {
          setState({ ...config, loading: false })
        }
      })
      .catch(() => {
        if (!cancelled) {
          setState({ flags: {}, announcement: null, minSupportedVersion: null, loading: false })
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  return state
}
