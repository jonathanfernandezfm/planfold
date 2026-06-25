// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { useGeneration } from './useGeneration'
import type { AgentEventMessage, PlanfoldApi } from '@shared/ipc'

let emit: (message: AgentEventMessage) => void

beforeEach(() => {
  const api: Partial<PlanfoldApi> = {
    startGeneration: vi.fn().mockResolvedValue('run-1'),
    cancelGeneration: vi.fn().mockResolvedValue(undefined),
    onAgentEvent: (cb) => {
      emit = cb
      return () => {}
    }
  }
  ;(window as unknown as { planfold: Partial<PlanfoldApi> }).planfold = api
})

describe('useGeneration', () => {
  it('accumulates text and activities and ends on done', async () => {
    const { result } = renderHook(() => useGeneration())

    await act(async () => {
      await result.current.start({ task: 'plan it' })
    })
    expect(result.current.status).toBe('drafting')

    act(() => {
      emit({ runId: 'run-1', event: { type: 'text', text: '# A' } })
      emit({ runId: 'run-1', event: { type: 'text', text: ' B' } })
      emit({ runId: 'run-1', event: { type: 'activity', activity: { tool: 'Read', kind: 'read', detail: 'a.ts' } } })
    })
    act(() => emit({ runId: 'run-1', event: { type: 'thinking', text: 'hmm ' } }))
    act(() => emit({ runId: 'run-1', event: { type: 'thinking', text: 'ok' } }))
    expect(result.current.thinking).toBe('hmm ok')
    expect(result.current.raw).toBe('# A B')
    expect(result.current.activities).toHaveLength(1)

    act(() => emit({ runId: 'run-1', event: { type: 'done', ok: true } }))
    await waitFor(() => expect(result.current.status).toBe('done'))
  })
})
