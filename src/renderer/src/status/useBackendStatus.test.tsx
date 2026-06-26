import { describe, it, expect, beforeEach, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { useBackendStatus, _resetBackendStatus, refreshBackendStatuses } from './useBackendStatus'
import type { BackendStatus } from '@shared/agent'
import type { PlanfoldApi } from '@shared/ipc'

const STATUSES: BackendStatus[] = [
  { id: 'claude-cli', ready: true, detail: 'Installed' },
  { id: 'anthropic-api', ready: false, detail: 'No API key' }
]

beforeEach(() => {
  _resetBackendStatus()
  ;(window as unknown as { planfold: Partial<PlanfoldApi> }).planfold = {
    backendStatus: vi.fn().mockResolvedValue(STATUSES)
  }
})

describe('useBackendStatus', () => {
  it('refresh() loads statuses keyed by backend id', async () => {
    const { result } = renderHook(() => useBackendStatus())
    await result.current.refresh()
    await waitFor(() => expect(result.current.statuses['claude-cli']?.ready).toBe(true))
    expect(result.current.statuses['anthropic-api']?.ready).toBe(false)
  })
  it('exposes loading while a refresh is in flight', async () => {
    let resolveStatus!: (v: BackendStatus[]) => void
    const deferred = new Promise<BackendStatus[]>((res) => { resolveStatus = res })
    ;(window as unknown as { planfold: Partial<PlanfoldApi> }).planfold = {
      backendStatus: vi.fn().mockReturnValue(deferred)
    }
    _resetBackendStatus()
    const { result } = renderHook(() => useBackendStatus())
    const p = result.current.refresh()
    await waitFor(() => expect(result.current.loading).toBe(true))
    resolveStatus(STATUSES)
    await p
    await waitFor(() => expect(result.current.loading).toBe(false))
  })
})
