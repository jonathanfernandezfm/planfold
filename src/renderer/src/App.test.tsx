import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import App from './App'
import type { PlanfoldApi, VaultEntry } from '@shared/ipc'
import type { AgentEventMessage } from '@shared/agent'

const entries: VaultEntry[] = [
  { path: '/v/p.md', relPath: 'p.md', folder: '', title: 'My Plan', status: 'todo' }
]
let emit: (message: AgentEventMessage) => void

function installApi(overrides: Partial<PlanfoldApi> = {}): PlanfoldApi {
  const api: PlanfoldApi = {
    getVault: vi.fn().mockResolvedValue('/v'),
    pickVault: vi.fn().mockResolvedValue('/v'),
    listPlans: vi.fn().mockResolvedValue(entries),
    readPlan: vi.fn().mockResolvedValue('---\nstatus: todo\n---\n\n# My Plan\n\nbody'),
    writePlan: vi.fn().mockResolvedValue(undefined),
    startGeneration: vi.fn().mockResolvedValue('run-1'),
    cancelGeneration: vi.fn().mockResolvedValue(undefined),
    onAgentEvent: (cb) => {
      emit = cb
      return () => {}
    },
    savePlan: vi.fn().mockResolvedValue('/v/x.md'),
    pickDirectory: vi.fn().mockResolvedValue(null),
    createPlan: vi.fn().mockResolvedValue('/v/migrate-auth.md'),
    movePlan: vi.fn().mockResolvedValue('/v/Portal/p.md'),
    renamePlan: vi.fn().mockResolvedValue('/v/renamed.md'),
    deletePlan: vi.fn().mockResolvedValue(undefined),
    createFolder: vi.fn().mockResolvedValue(undefined),
    listFolders: vi.fn().mockResolvedValue([]),
    renameFolder: vi.fn().mockResolvedValue(undefined),
    deleteFolder: vi.fn().mockResolvedValue(undefined),
    ...overrides
  }
  ;(window as unknown as { planfold: PlanfoldApi }).planfold = api
  return api
}

beforeEach(() => {
  localStorage.clear()
  installApi()
})

describe('App new-plan flow', () => {
  it('creates the draft at start, streams, and writes to its path on done', async () => {
    const api = installApi()
    render(<App />)

    fireEvent.click(await screen.findByRole('button', { name: /New plan/ }))
    fireEvent.change(screen.getByPlaceholderText(/Describe the task/), { target: { value: 'migrate auth' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate plan' }))

    // draft file created up front (so it shows in the tree and is movable)
    await waitFor(() => expect(api.createPlan).toHaveBeenCalledWith('migrate auth'))
    await waitFor(() => expect(api.startGeneration).toHaveBeenCalled())
    const req = (api.startGeneration as ReturnType<typeof vi.fn>).mock.calls[0][0]
    expect(req).toMatchObject({ task: 'migrate auth', model: 'claude-opus-4-8', effort: 'medium', contextDirs: ['/v'] })

    act(() => emit({ runId: 'run-1', event: { type: 'text', text: '# Migrate auth\n' } }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Migrate auth' })).toBeInTheDocument()

    act(() => emit({ runId: 'run-1', event: { type: 'done', ok: true } }))
    await waitFor(() => expect(api.writePlan).toHaveBeenCalledWith('/v/migrate-auth.md', '# Migrate auth\n'))
  })

  it('revises the current plan via the chat box', async () => {
    const api = installApi()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'My Plan todo' }))
    fireEvent.change(await screen.findByPlaceholderText(/Ask AI to change/), { target: { value: 'shorten it' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(api.startGeneration).toHaveBeenCalled())
    const req = (api.startGeneration as ReturnType<typeof vi.fn>).mock.calls[0][0]
    expect(req).toMatchObject({ task: 'shorten it', mode: 'revise' })
    expect(req.currentPlan).toContain('# My Plan')
  })
})

describe('App done-effect edge cases', () => {
  it('does NOT call writePlan when gen.raw is empty on done', async () => {
    const api = installApi()
    render(<App />)

    fireEvent.click(await screen.findByRole('button', { name: /New plan/ }))
    fireEvent.change(screen.getByPlaceholderText(/Describe the task/), { target: { value: 'empty result' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate plan' }))

    await waitFor(() => expect(api.startGeneration).toHaveBeenCalled())

    // emit done with no preceding text → gen.raw is ''
    act(() => emit({ runId: 'run-1', event: { type: 'done', ok: true } }))

    // give the effect time to settle
    await waitFor(() => expect(api.writePlan).not.toHaveBeenCalled())
  })

  it('recovers the UI (leaves stream mode) when writePlan rejects', async () => {
    const api = installApi({
      writePlan: vi.fn().mockRejectedValue(new Error('disk full'))
    })
    render(<App />)

    fireEvent.click(await screen.findByRole('button', { name: /New plan/ }))
    fireEvent.change(screen.getByPlaceholderText(/Describe the task/), { target: { value: 'fail write' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate plan' }))

    await waitFor(() => expect(api.startGeneration).toHaveBeenCalled())

    act(() => emit({ runId: 'run-1', event: { type: 'text', text: '# Plan\n' } }))
    act(() => emit({ runId: 'run-1', event: { type: 'done', ok: true } }))

    // after rejection the app should return to view mode (streaming view gone)
    await waitFor(() => expect(screen.queryByRole('button', { name: /Stop/ })).not.toBeInTheDocument())
  })
})
