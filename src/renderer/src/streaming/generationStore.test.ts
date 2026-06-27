// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { generationStore, _resetStore } from './generationStore'
import type { AgentEventMessage, PlanfoldApi } from '@shared/ipc'

let emit: (message: AgentEventMessage) => void
let mockStartGeneration: ReturnType<typeof vi.fn>
let mockCancelGeneration: ReturnType<typeof vi.fn>

function installApi(overrides: Partial<PlanfoldApi> = {}): void {
  mockStartGeneration = vi.fn().mockResolvedValue('run-1')
  mockCancelGeneration = vi.fn().mockResolvedValue(undefined)
  const api: Partial<PlanfoldApi> = {
    startGeneration: mockStartGeneration,
    cancelGeneration: mockCancelGeneration,
    onAgentEvent: (cb) => {
      emit = cb
      return () => {}
    },
    ...overrides
  }
  ;(window as unknown as { planfold: Partial<PlanfoldApi> }).planfold = api
}

beforeEach(() => {
  _resetStore()
  installApi()
})

describe('generationStore', () => {
  it('startRun creates a drafting slot and routes events to it', async () => {
    const snapshots: string[] = []
    const unsub = generationStore.subscribe(() => {
      const slot = generationStore.getSlots().get('/v/a.md')
      if (slot) snapshots.push(`${slot.status}:${slot.raw}`)
    })

    await generationStore.startRun('/v/a.md', { task: 'plan A' })

    emit({ runId: 'run-1', event: { type: 'text', text: '# A' } })
    emit({ runId: 'run-1', event: { type: 'text', text: ' B' } })
    emit({ runId: 'run-1', event: { type: 'done', ok: true } })

    expect(generationStore.getSlots().get('/v/a.md')?.status).toBe('done')
    expect(generationStore.getSlots().get('/v/a.md')?.raw).toBe('# A B')

    unsub()
  })

  it('starting run B does NOT cancel run A (different paths)', async () => {
    mockStartGeneration
      .mockResolvedValueOnce('run-1')
      .mockResolvedValueOnce('run-2')

    // Capture which runId emits are for
    const capturedEmitters: Array<(msg: AgentEventMessage) => void> = []
    ;(window as unknown as { planfold: Partial<PlanfoldApi> }).planfold.onAgentEvent = (cb) => {
      emit = cb
      capturedEmitters.push(cb)
      return () => {}
    }
    // re-set the store so a fresh shared subscription is installed
    _resetStore()
    installApi({
      startGeneration: mockStartGeneration,
      cancelGeneration: mockCancelGeneration
    })

    await generationStore.startRun('/v/a.md', { task: 'plan A' })
    await generationStore.startRun('/v/b.md', { task: 'plan B' })

    // cancelGeneration must NOT have been called for run-1 (run A)
    expect(mockCancelGeneration).not.toHaveBeenCalledWith('run-1')

    // Both slots must exist in drafting state
    expect(generationStore.getSlots().get('/v/a.md')?.status).toBe('drafting')
    expect(generationStore.getSlots().get('/v/b.md')?.status).toBe('drafting')
  })

  it('events are routed to the correct slot by runId', async () => {
    mockStartGeneration
      .mockResolvedValueOnce('run-1')
      .mockResolvedValueOnce('run-2')

    await generationStore.startRun('/v/a.md', { task: 'plan A' })
    await generationStore.startRun('/v/b.md', { task: 'plan B' })

    emit({ runId: 'run-1', event: { type: 'text', text: 'A content' } })
    emit({ runId: 'run-2', event: { type: 'text', text: 'B content' } })
    emit({ runId: 'run-1', event: { type: 'done', ok: true } })

    const slotA = generationStore.getSlots().get('/v/a.md')
    const slotB = generationStore.getSlots().get('/v/b.md')

    expect(slotA?.raw).toBe('A content')
    expect(slotA?.status).toBe('done')
    expect(slotB?.raw).toBe('B content')
    expect(slotB?.status).toBe('drafting')
  })

  it('run A completion saves to its own path after run B has started', async () => {
    mockStartGeneration
      .mockResolvedValueOnce('run-1')
      .mockResolvedValueOnce('run-2')

    await generationStore.startRun('/v/a.md', { task: 'plan A' })
    await generationStore.startRun('/v/b.md', { task: 'plan B' })

    // Complete A while B is still in-flight
    emit({ runId: 'run-1', event: { type: 'text', text: '# Plan A Done' } })
    emit({ runId: 'run-1', event: { type: 'done', ok: true } })

    // A is done, B is still drafting
    expect(generationStore.getSlots().get('/v/a.md')?.status).toBe('done')
    expect(generationStore.getSlots().get('/v/b.md')?.status).toBe('drafting')
  })

  it('cancelRun cancels only the targeted path, leaves other runs intact', async () => {
    mockStartGeneration
      .mockResolvedValueOnce('run-1')
      .mockResolvedValueOnce('run-2')

    await generationStore.startRun('/v/a.md', { task: 'plan A' })
    await generationStore.startRun('/v/b.md', { task: 'plan B' })

    generationStore.cancelRun('/v/a.md')

    expect(mockCancelGeneration).toHaveBeenCalledWith('run-1')
    expect(mockCancelGeneration).not.toHaveBeenCalledWith('run-2')
    // A is idle (cancelled), B is still drafting
    expect(generationStore.getSlots().get('/v/a.md')?.status).toBe('idle')
    expect(generationStore.getSlots().get('/v/b.md')?.status).toBe('drafting')
  })

  it('clearSlot removes a slot after it is handled', async () => {
    await generationStore.startRun('/v/a.md', { task: 'plan A' })
    emit({ runId: 'run-1', event: { type: 'done', ok: true } })

    expect(generationStore.getSlots().has('/v/a.md')).toBe(true)
    generationStore.clearSlot('/v/a.md')
    expect(generationStore.getSlots().has('/v/a.md')).toBe(false)
  })

  it('renameSlot moves the active run to a new path', async () => {
    await generationStore.startRun('/v/a.md', { task: 'plan A' })
    expect(generationStore.getSlots().has('/v/a.md')).toBe(true)

    generationStore.renameSlot('/v/a.md', '/v/renamed.md')
    expect(generationStore.getSlots().has('/v/a.md')).toBe(false)
    expect(generationStore.getSlots().get('/v/renamed.md')?.path).toBe('/v/renamed.md')
    // Events on the old runId should still be routed to the new path
    emit({ runId: 'run-1', event: { type: 'text', text: '# Renamed' } })
    expect(generationStore.getSlots().get('/v/renamed.md')?.raw).toBe('# Renamed')
  })

  it('fast events arriving before startGeneration resolves are captured and replayed', async () => {
    let resolveStart!: (runId: string) => void
    mockStartGeneration.mockReturnValue(
      new Promise<string>((resolve) => { resolveStart = resolve })
    )

    let startPromise!: Promise<string>
    // Start the run (does NOT await yet)
    startPromise = generationStore.startRun('/v/a.md', { task: 'plan A' })

    // Event arrives before startGeneration resolves (fast backend path)
    emit({ runId: 'run-1', event: { type: 'text', text: 'fast!' } })

    // Now resolve startGeneration
    await Promise.resolve()
    resolveStart('run-1')
    await startPromise

    expect(generationStore.getSlots().get('/v/a.md')?.raw).toBe('fast!')
  })

  it('resets slot to idle and re-throws when startGeneration rejects', async () => {
    mockStartGeneration.mockRejectedValue(new Error('IPC failure'))

    await expect(
      generationStore.startRun('/v/a.md', { task: 'plan A' })
    ).rejects.toThrow('IPC failure')

    const slot = generationStore.getSlots().get('/v/a.md')
    expect(slot?.status).toBe('idle')
  })
})
