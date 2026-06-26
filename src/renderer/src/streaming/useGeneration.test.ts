// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { useGeneration } from './useGeneration'
import type { AgentEventMessage, PlanfoldApi } from '@shared/ipc'

let emit: (message: AgentEventMessage) => void
let mockStartGeneration: ReturnType<typeof vi.fn>
let mockOnAgentEvent: ReturnType<typeof vi.fn>

beforeEach(() => {
  mockStartGeneration = vi.fn().mockResolvedValue('run-1')
  mockOnAgentEvent = vi.fn().mockImplementation((cb) => {
    emit = cb
    return vi.fn()
  })
  const api: Partial<PlanfoldApi> = {
    startGeneration: mockStartGeneration,
    cancelGeneration: vi.fn().mockResolvedValue(undefined),
    onAgentEvent: mockOnAgentEvent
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
      emit({
        runId: 'run-1',
        event: { type: 'activity', activity: { tool: 'Read', kind: 'read', detail: 'a.ts' } }
      })
    })
    act(() => emit({ runId: 'run-1', event: { type: 'thinking', text: 'hmm ' } }))
    act(() => emit({ runId: 'run-1', event: { type: 'thinking', text: 'ok' } }))
    expect(result.current.thinking).toBe('hmm ok')
    expect(result.current.raw).toBe('# A B')
    expect(result.current.activities).toHaveLength(1)

    act(() => emit({ runId: 'run-1', event: { type: 'done', ok: true } }))
    await waitFor(() => expect(result.current.status).toBe('done'))
  })

  it('resets status to idle and disposes the subscription when startGeneration rejects', async () => {
    const disposer = vi.fn()
    mockOnAgentEvent.mockImplementation((cb) => {
      emit = cb
      return disposer
    })
    mockStartGeneration.mockRejectedValue(new Error('IPC failure'))

    const { result } = renderHook(() => useGeneration())

    await act(async () => {
      await expect(result.current.start({ task: 'plan it' })).rejects.toThrow('IPC failure')
    })

    expect(result.current.status).toBe('idle')
    // The subscription is registered before startGeneration (to avoid losing
    // fast events), so it must be torn down again when the start rejects.
    expect(mockOnAgentEvent).toHaveBeenCalledOnce()
    expect(disposer).toHaveBeenCalledOnce()
  })

  it('still receives a terminal event emitted before startGeneration resolves', async () => {
    // A backend can fail on the next tick (e.g. CLI binary missing → close -4058),
    // emitting its `error` event before startGeneration resolves. The listener is
    // wired up first, so this event must not be dropped.
    let resolveStart!: (runId: string) => void
    mockStartGeneration.mockReturnValue(
      new Promise<string>((resolve) => {
        resolveStart = resolve
      })
    )

    const { result } = renderHook(() => useGeneration())

    let startPromise!: Promise<void>
    act(() => {
      startPromise = result.current.start({ task: 'plan it' })
    })
    act(() => {
      emit({ runId: 'run-1', event: { type: 'error', message: 'Exit -4058' } })
    })
    await act(async () => {
      resolveStart('run-1')
      await startPromise
    })

    await waitFor(() => expect(result.current.status).toBe('error'))
  })

  it('disposes the prior subscription when start is called a second time', async () => {
    const firstDisposer = vi.fn()
    mockOnAgentEvent
      .mockImplementationOnce((cb) => {
        emit = cb
        return firstDisposer
      })
      .mockImplementationOnce((cb) => {
        emit = cb
        return vi.fn()
      })

    const { result } = renderHook(() => useGeneration())

    await act(async () => {
      await result.current.start({ task: 'first' })
    })

    expect(firstDisposer).not.toHaveBeenCalled()

    await act(async () => {
      await result.current.start({ task: 'second' })
    })

    expect(firstDisposer).toHaveBeenCalledOnce()
  })

  it('disposes the active subscription when the hook unmounts', async () => {
    const disposer = vi.fn()
    mockOnAgentEvent.mockImplementationOnce((cb) => {
      emit = cb
      return disposer
    })

    const { result, unmount } = renderHook(() => useGeneration())

    await act(async () => {
      await result.current.start({ task: 'plan it' })
    })

    expect(disposer).not.toHaveBeenCalled()

    unmount()

    expect(disposer).toHaveBeenCalledOnce()
  })
})
