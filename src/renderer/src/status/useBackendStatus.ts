import { useCallback, useSyncExternalStore } from 'react'
import type { BackendStatus } from '@shared/agent'
import type { StatusMap } from '../models'

let statusesState: StatusMap = {}
let loadingState = false
const listeners = new Set<() => void>()
const emit = (): void => listeners.forEach((l) => l())

let inFlight: Promise<StatusMap> | null = null

export function refreshBackendStatuses(): Promise<StatusMap> {
  if (inFlight) return inFlight
  loadingState = true
  emit()
  inFlight = window.planfold
    .backendStatus()
    .then((list: BackendStatus[]) => {
      statusesState = Object.fromEntries(list.map((s) => [s.id, s]))
      return statusesState
    })
    .catch(() => {
      statusesState = {}
      return statusesState
    })
    .finally(() => {
      loadingState = false
      inFlight = null
      emit()
    })
  return inFlight
}

export function useBackendStatus(): {
  statuses: StatusMap
  loading: boolean
  refresh: () => Promise<StatusMap>
} {
  const statuses = useSyncExternalStore(subscribe, () => statusesState, () => statusesState)
  const loading = useSyncExternalStore(subscribe, () => loadingState, () => loadingState)
  const refresh = useCallback(() => refreshBackendStatuses(), [])
  return { statuses, loading, refresh }
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

/** @internal — test helper. */
export function _resetBackendStatus(): void {
  statusesState = {}
  loadingState = false
  inFlight = null
  emit()
}
