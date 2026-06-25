import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { PlanfoldApi, VaultEntry } from '@shared/ipc'
import type { AgentEventMessage } from '@shared/agent'
import App from './App'

vi.mock('./components/VaultTree', () => ({
  VaultTree({
    entries,
    selectedPath,
    onSelect
  }: {
    entries: VaultEntry[]
    selectedPath: string | null
    onSelect: (path: string) => void
  }) {
    return (
      <div data-testid="vault-tree">
        {entries.map((entry) => (
          <button
            key={entry.path}
            type="button"
            aria-current={entry.path === selectedPath ? 'page' : undefined}
            onClick={() => onSelect(entry.path)}
          >
            {entry.title} {entry.status}
          </button>
        ))}
      </div>
    )
  }
}))

const entries: VaultEntry[] = [
  { path: '/v/a.md', relPath: 'a.md', folder: '', title: 'Plan A', status: 'todo' },
  { path: '/v/b.md', relPath: 'b.md', folder: '', title: 'Plan B', status: 'todo' }
]
let emit: (message: AgentEventMessage) => void

function installApi(overrides: Partial<PlanfoldApi> = {}): PlanfoldApi {
  const api: PlanfoldApi = {
    getVault: vi.fn().mockResolvedValue('/v'),
    pickVault: vi.fn().mockResolvedValue('/v'),
    listPlans: vi.fn().mockResolvedValue(entries),
    listFolders: vi.fn().mockResolvedValue([]),
    readPlan: vi.fn().mockImplementation((p: string) =>
      Promise.resolve(p === '/v/a.md' ? '---\nstatus: todo\n---\n\n# Plan A\n\nbody A' : '# Plan B')
    ),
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
    movePlan: vi.fn().mockResolvedValue('/v/p.md'),
    renamePlan: vi.fn().mockResolvedValue('/v/p.md'),
    deletePlan: vi.fn().mockResolvedValue(undefined),
    createFolder: vi.fn().mockResolvedValue(undefined),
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

describe('App', () => {
  it('creates a plan at start, streams, and saves to the created path', async () => {
    const api = installApi()
    render(<App />)
    fireEvent.change(await screen.findByPlaceholderText(/Describe the task/), { target: { value: 'migrate auth' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    await waitFor(() => expect(api.createPlan).toHaveBeenCalledWith('migrate auth'))
    act(() => emit({ runId: 'run-1', event: { type: 'text', text: '# Migrate auth\n' } }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Migrate auth' })).toBeInTheDocument()
    act(() => emit({ runId: 'run-1', event: { type: 'done', ok: true } }))
    await waitFor(() => expect(api.writePlan).toHaveBeenCalledWith('/v/migrate-auth.md', '# Migrate auth\n'))
  })

  it('revises without blanking — keeps the current plan visible', async () => {
    const api = installApi()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Plan A todo' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Plan A' })).toBeInTheDocument()
    fireEvent.change(screen.getByPlaceholderText(/Ask AI to change/), { target: { value: 'shorten it' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(api.startGeneration).toHaveBeenCalled())
    const req = (api.startGeneration as ReturnType<typeof vi.fn>).mock.calls[0][0]
    expect(req).toMatchObject({ mode: 'revise', task: 'shorten it' })
    // no content streamed yet → existing plan still on screen (no blank)
    expect(screen.getByRole('heading', { level: 1, name: 'Plan A' })).toBeInTheDocument()
  })

  it('navigating to another plan during generation does not cancel it', async () => {
    const api = installApi()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Plan A todo' }))
    fireEvent.change(await screen.findByPlaceholderText(/Ask AI to change/), { target: { value: 'tweak' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(api.startGeneration).toHaveBeenCalled())
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Plan B todo' }))
    })
    expect(api.cancelGeneration).not.toHaveBeenCalled()
  })

  it('opens the Help menu showing the Changelog item and webpage indicators', async () => {
    const user = userEvent.setup()
    render(<App />)
    // Wait until the vault has loaded and the rail (incl. footer) is rendered.
    await screen.findByRole('button', { name: 'Plan A todo' })
    await user.click(screen.getByRole('button', { name: 'Help' }))
    const docs = await screen.findByRole('menuitem', { name: 'Documentation' })
    const changelog = screen.getByRole('menuitem', { name: 'Changelog' })
    const shortcuts = screen.getByRole('menuitem', { name: 'Keyboard shortcuts' })
    expect(screen.getByRole('menuitem', { name: 'Feedback' })).toBeInTheDocument()
    expect(screen.getByText(/Planfold v/)).toBeInTheDocument()
    // Documentation and Changelog each have a leading icon + a trailing webpage indicator (2 svgs).
    expect(docs.querySelectorAll('svg').length).toBe(2)
    expect(changelog.querySelectorAll('svg').length).toBe(2)
    // Keyboard shortcuts has only its leading icon (no webpage indicator).
    expect(shortcuts.querySelectorAll('svg').length).toBe(1)
  })

  it('opens the Settings page from the rail and returns via Back', async () => {
    render(<App />)
    await screen.findByPlaceholderText(/Describe the task/)
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(await screen.findByRole('button', { name: /Back to workspace/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Back to workspace/ }))
    await screen.findByPlaceholderText(/Describe the task/)
  })
})
