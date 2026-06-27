import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { PlanfoldApi, VaultEntry } from '@shared/ipc'
import type { AgentEventMessage } from '@shared/agent'
import App from './App'
import { _resetStore } from './streaming/generationStore'
import { _resetSettingsStore, SETTINGS_KEY } from './settings/useSettings'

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
    readPlan: vi
      .fn()
      .mockImplementation((p: string) =>
        Promise.resolve(
          p === '/v/a.md' ? '---\nstatus: todo\n---\n\n# Plan A\n\nbody A' : '# Plan B'
        )
      ),
    writePlan: vi.fn().mockResolvedValue(undefined),
    startGeneration: vi.fn().mockResolvedValue('run-1'),
    cancelGeneration: vi.fn().mockResolvedValue(undefined),
    onAgentEvent: (cb) => {
      emit = cb
      return () => {}
    },
    onVaultChanged: () => () => {},
    savePlan: vi.fn().mockResolvedValue('/v/x.md'),
    pickDirectory: vi.fn().mockResolvedValue(null),
    createPlan: vi.fn().mockResolvedValue('/v/migrate-auth.md'),
    movePlan: vi.fn().mockResolvedValue('/v/p.md'),
    renamePlan: vi.fn().mockResolvedValue('/v/p.md'),
    deletePlan: vi.fn().mockResolvedValue(undefined),
    createFolder: vi.fn().mockResolvedValue(undefined),
    renameFolder: vi.fn().mockResolvedValue(undefined),
    deleteFolder: vi.fn().mockResolvedValue(undefined),
    revealInFolder: vi.fn().mockResolvedValue(undefined),
    exportPlan: vi.fn().mockResolvedValue(true),
    setWindowControlsTheme: vi.fn().mockResolvedValue(undefined),
    setApiKey: vi.fn().mockResolvedValue(undefined),
    hasApiKey: vi.fn().mockResolvedValue(false),
    deleteApiKey: vi.fn().mockResolvedValue(undefined),
    backendStatus: vi.fn().mockResolvedValue([]),
    listCommands: vi.fn().mockResolvedValue([]),
    listOpenCodeModels: vi.fn().mockResolvedValue([]),
    discoverModels: vi.fn().mockResolvedValue({ claude: [], codex: [] }),
    listBranches: vi.fn().mockResolvedValue([]),
    getRemoteConfig: vi.fn().mockResolvedValue({ flags: {}, announcement: null, minSupportedVersion: null }),
    requestAuthCode: vi.fn().mockResolvedValue({ ok: true }),
    verifyAuthCode: vi.fn().mockResolvedValue({ ok: false }),
    getAuthUser: vi.fn().mockResolvedValue(null),
    authLogout: vi.fn().mockResolvedValue(undefined),
    authStatus: vi.fn().mockResolvedValue({ signedIn: false, email: null }),
    getChangelog: vi.fn().mockResolvedValue([]),
    submitFeedback: vi.fn().mockResolvedValue({ ok: true, id: 'mock-id' }),
    pickAvatar: vi.fn().mockResolvedValue(null),
    ...overrides
  }
  ;(window as unknown as { planfold: PlanfoldApi }).planfold = api
  return api
}

beforeEach(() => {
  localStorage.clear()
  _resetStore()
  _resetSettingsStore()
  installApi()
})

describe('App', () => {
  it('creates a plan at start, streams, and saves to the created path', async () => {
    const api = installApi()
    render(<App />)
    fireEvent.change(await screen.findByPlaceholderText(/Describe the task/), {
      target: { value: 'migrate auth' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    await waitFor(() => expect(api.createPlan).toHaveBeenCalledWith('migrate auth'))
    act(() => emit({ runId: 'run-1', event: { type: 'text', text: '# Migrate auth\n' } }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Migrate auth' })
    ).toBeInTheDocument()
    act(() => emit({ runId: 'run-1', event: { type: 'done', ok: true } }))
    await waitFor(() =>
      expect(api.writePlan).toHaveBeenCalledWith('/v/migrate-auth.md', '# Migrate auth\n')
    )
  })

  it('stores selected repositories in frontmatter when creating a plan', async () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        repositories: [{ id: 'api', path: '/repo/api', alias: 'api', branch: 'main' }]
      })
    )
    _resetSettingsStore()
    const user = userEvent.setup()
    const api = installApi()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: /Repositories/ }))
    await user.click(await screen.findByRole('menuitem', { name: /api/ }))
    fireEvent.change(screen.getByPlaceholderText(/Describe the task/), {
      target: { value: 'migrate auth' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))

    await waitFor(() => expect(api.startGeneration).toHaveBeenCalled())
    const req = (api.startGeneration as ReturnType<typeof vi.fn>).mock.calls[0][0]
    expect(req.contextDirs).toEqual(['/repo/api'])

    await act(async () => {
      emit({ runId: 'run-1', event: { type: 'text', text: '# Migrate auth\n' } })
      emit({ runId: 'run-1', event: { type: 'done', ok: true } })
    })

    await waitFor(() =>
      expect(api.writePlan).toHaveBeenCalledWith(
        '/v/migrate-auth.md',
        '---\nstatus: todo\nrepos: api@main\n---\n\n# Migrate auth\n'
      )
    )
  })

  it('updates repository frontmatter when revising a plan through the composer', async () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        repositories: [{ id: 'web', path: '/repo/web', alias: 'web', branch: 'staging' }]
      })
    )
    _resetSettingsStore()
    const user = userEvent.setup()
    const api = installApi()
    render(<App />)

    fireEvent.click(await screen.findByRole('button', { name: 'Plan A todo' }))
    await screen.findByRole('heading', { level: 1, name: 'Plan A' })
    await user.click(screen.getByRole('button', { name: /Repositories/ }))
    await user.click(await screen.findByRole('menuitem', { name: /web/ }))
    fireEvent.change(screen.getByPlaceholderText(/Ask AI to change/), {
      target: { value: 'tweak the body' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))

    await waitFor(() => expect(api.startGeneration).toHaveBeenCalled())
    const req = (api.startGeneration as ReturnType<typeof vi.fn>).mock.calls[0][0]
    expect(req.contextDirs).toEqual(['/repo/web'])

    const editBlock = ['<<<<<<< SEARCH', 'body A', '=======', 'body B', '>>>>>>> REPLACE'].join(
      '\n'
    )
    await act(async () => {
      emit({ runId: 'run-1', event: { type: 'text', text: editBlock } })
      emit({ runId: 'run-1', event: { type: 'done', ok: true } })
    })

    await waitFor(() =>
      expect(api.writePlan).toHaveBeenCalledWith(
        '/v/a.md',
        '---\nstatus: todo\nrepos: web@staging\n---\n\n# Plan A\n\nbody B\n'
      )
    )
  })

  it('does not reuse stale repo metadata after a failed revise is retried with repos cleared', async () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        repositories: [{ id: 'api', path: '/repo/api', alias: 'api', branch: 'main' }]
      })
    )
    _resetSettingsStore()
    const user = userEvent.setup()
    const api = installApi({
      startGeneration: vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce('run-1')
    })
    render(<App />)

    fireEvent.click(await screen.findByRole('button', { name: 'Plan A todo' }))
    await screen.findByRole('heading', { level: 1, name: 'Plan A' })
    await user.click(screen.getByRole('button', { name: /Repositories/ }))
    await user.click(await screen.findByRole('menuitem', { name: /api/ }))
    fireEvent.change(screen.getByPlaceholderText(/Ask AI to change/), {
      target: { value: 'first try' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(api.startGeneration).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByPlaceholderText(/Ask AI to change/)).not.toBeDisabled())

    await user.click(screen.getByRole('button', { name: 'Remove api' }))
    fireEvent.change(screen.getByPlaceholderText(/Ask AI to change/), {
      target: { value: 'retry without repo' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(api.startGeneration).toHaveBeenCalledTimes(2))

    const editBlock = [
      '<<<<<<< SEARCH',
      'body A',
      '=======',
      'body retry',
      '>>>>>>> REPLACE'
    ].join('\n')
    await act(async () => {
      emit({ runId: 'run-1', event: { type: 'text', text: editBlock } })
      emit({ runId: 'run-1', event: { type: 'done', ok: true } })
    })

    await waitFor(() =>
      expect(api.writePlan).toHaveBeenCalledWith(
        '/v/a.md',
        '---\nstatus: todo\n---\n\n# Plan A\n\nbody retry'
      )
    )
    expect((api.writePlan as ReturnType<typeof vi.fn>).mock.calls[0][1]).not.toContain(
      'repos: api@main'
    )
  })

  it('revises without blanking — keeps the current plan visible', async () => {
    const api = installApi()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Plan A todo' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Plan A' })).toBeInTheDocument()
    fireEvent.change(screen.getByPlaceholderText(/Ask AI to change/), {
      target: { value: 'shorten it' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(api.startGeneration).toHaveBeenCalled())
    const req = (api.startGeneration as ReturnType<typeof vi.fn>).mock.calls[0][0]
    expect(req).toMatchObject({ mode: 'edit', task: 'shorten it' })
    // no content streamed yet → existing plan still on screen (no blank)
    expect(screen.getByRole('heading', { level: 1, name: 'Plan A' })).toBeInTheDocument()
  })

  it('composer revise starts an edit run and splices a SEARCH/REPLACE block on done', async () => {
    const api = installApi()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Plan A todo' }))
    await screen.findByRole('heading', { level: 1, name: 'Plan A' })
    fireEvent.change(screen.getByPlaceholderText(/Ask AI to change/), {
      target: { value: 'tweak the body' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(api.startGeneration).toHaveBeenCalled())
    const req = (api.startGeneration as ReturnType<typeof vi.fn>).mock.calls[0][0]
    expect(req).toMatchObject({ mode: 'edit', task: 'tweak the body', editScope: 'document' })

    const editBlock = ['<<<<<<< SEARCH', 'body A', '=======', 'body B', '>>>>>>> REPLACE'].join(
      '\n'
    )
    await act(async () => {
      emit({ runId: 'run-1', event: { type: 'text', text: editBlock } })
      emit({ runId: 'run-1', event: { type: 'done', ok: true } })
    })
    await waitFor(() =>
      expect(api.writePlan).toHaveBeenCalledWith(
        '/v/a.md',
        '---\nstatus: todo\n---\n\n# Plan A\n\nbody B'
      )
    )
    expect((api.writePlan as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1)
  })

  it('falls back to a full revise run when the edit SEARCH is not found', async () => {
    const api = installApi()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Plan A todo' }))
    await screen.findByRole('heading', { level: 1, name: 'Plan A' })
    fireEvent.change(screen.getByPlaceholderText(/Ask AI to change/), {
      target: { value: 'tweak' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(api.startGeneration).toHaveBeenCalled())

    const badBlock = [
      '<<<<<<< SEARCH',
      'text that is not present',
      '=======',
      'whatever',
      '>>>>>>> REPLACE'
    ].join('\n')
    await act(async () => {
      emit({ runId: 'run-1', event: { type: 'text', text: badBlock } })
      emit({ runId: 'run-1', event: { type: 'done', ok: true } })
    })
    // A second run is started, this time a full revise with the original plan
    await waitFor(() =>
      expect((api.startGeneration as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(2)
    )
    const fallback = (api.startGeneration as ReturnType<typeof vi.fn>).mock.calls[1][0]
    expect(fallback).toMatchObject({ mode: 'revise' })
    expect(fallback.currentPlan).toBe('---\nstatus: todo\n---\n\n# Plan A\n\nbody A')
    // The unparseable edit output must NOT have been written
    expect(api.writePlan).not.toHaveBeenCalled()
  })

  it('navigating to another plan during generation does not cancel it, and saves to the originating path', async () => {
    const api = installApi()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Plan A todo' }))
    fireEvent.change(await screen.findByPlaceholderText(/Ask AI to change/), {
      target: { value: 'tweak' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(api.startGeneration).toHaveBeenCalled())
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Plan B todo' }))
    })
    expect(api.cancelGeneration).not.toHaveBeenCalled()
    // drive the generation to completion after navigating away
    const editBlock = ['<<<<<<< SEARCH', 'body A', '=======', 'body C', '>>>>>>> REPLACE'].join(
      '\n'
    )
    await act(async () => {
      emit({ runId: 'run-1', event: { type: 'text', text: editBlock } })
      emit({ runId: 'run-1', event: { type: 'done', ok: true } })
    })
    // the save must target plan A's path, not plan B's
    await waitFor(() =>
      expect(api.writePlan).toHaveBeenCalledWith(
        '/v/a.md',
        '---\nstatus: todo\n---\n\n# Plan A\n\nbody C'
      )
    )
  })

  it('does not block the composer on another plan while one is generating', async () => {
    const api = installApi()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Plan A todo' }))
    fireEvent.change(await screen.findByPlaceholderText(/Ask AI to change/), {
      target: { value: 'tweak' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(api.startGeneration).toHaveBeenCalled())

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Plan B todo' }))
    })

    expect(screen.getByPlaceholderText(/Ask AI to change/)).not.toBeDisabled()
  })

  it('done-save does not clobber the navigated-to plan (cross-plan corruption regression)', async () => {
    // The bug: writePlan(A) resolves, then the .then checks a stale `selectedPath`
    // (still A) and calls setRaw(A's content) even though the user has navigated to B.
    // We need writePlan to be async so navigation can happen between the call and the resolve.
    let resolveWritePlan!: () => void
    const writePlanPromise = new Promise<void>((res) => {
      resolveWritePlan = res
    })
    const api = installApi({
      writePlan: vi.fn().mockReturnValue(writePlanPromise)
    })
    render(<App />)
    // open plan A and start a revision
    fireEvent.click(await screen.findByRole('button', { name: 'Plan A todo' }))
    await screen.findByRole('heading', { level: 1, name: 'Plan A' })
    fireEvent.change(await screen.findByPlaceholderText(/Ask AI to change/), {
      target: { value: 'revise A' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(api.startGeneration).toHaveBeenCalled())
    // drive the generation to done — this triggers writePlan(A, ...) which is now pending
    const editBlock = [
      '<<<<<<< SEARCH',
      '# Plan A',
      '=======',
      '# A output',
      '>>>>>>> REPLACE'
    ].join('\n')
    await act(async () => {
      emit({ runId: 'run-1', event: { type: 'text', text: editBlock } })
      emit({ runId: 'run-1', event: { type: 'done', ok: true } })
    })
    await waitFor(() =>
      expect(api.writePlan).toHaveBeenCalledWith(
        '/v/a.md',
        '---\nstatus: todo\n---\n\n# A output\n\nbody A'
      )
    )
    // while writePlan(A) is still pending, user navigates to plan B
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Plan B todo' }))
    })
    // plan B's content is now displayed
    expect(screen.queryByRole('heading', { level: 1, name: 'A output' })).toBeNull()
    // now resolve writePlan(A) — the .then fires
    await act(async () => {
      resolveWritePlan()
    })
    // after the save resolves, the editor must still show plan B's content, not A's output
    expect(screen.queryByRole('heading', { level: 1, name: 'A output' })).toBeNull()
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
    // Documentation has a leading icon + a trailing webpage indicator (2 svgs).
    expect(docs.querySelectorAll('svg').length).toBe(2)
    // Changelog now opens an in-app dialog (plan 164) — no webpage indicator, just the leading icon.
    expect(changelog.querySelectorAll('svg').length).toBe(1)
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

  it('clears generatingPath when startGeneration rejects, returning to editable state', async () => {
    const api = installApi({
      startGeneration: vi.fn().mockRejectedValue(new Error('boom'))
    })
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Plan A todo' }))
    await screen.findByRole('heading', { level: 1, name: 'Plan A' })

    // Submit a revision — startGeneration will reject
    fireEvent.change(screen.getByPlaceholderText(/Ask AI to change/), {
      target: { value: 'make it shorter' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))

    await waitFor(() => expect(api.startGeneration).toHaveBeenCalled())

    // After rejection, the Composer should not be busy and the plan view
    // should be visible again (not stuck in streaming / "Drafting…" state).
    await waitFor(() => expect(screen.getByPlaceholderText(/Ask AI to change/)).not.toBeDisabled())

    // The plan content is still visible (not a blank streaming view)
    expect(screen.getByRole('heading', { level: 1, name: 'Plan A' })).toBeInTheDocument()
  })

  it('clears generatingPath when the agent emits an error, returning to editable state', async () => {
    installApi()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Plan A todo' }))
    await screen.findByRole('heading', { level: 1, name: 'Plan A' })

    fireEvent.change(screen.getByPlaceholderText(/Ask AI to change/), {
      target: { value: 'make it shorter' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(emit).toBeTruthy())

    // Backend fails mid-run (e.g. CLI binary missing → exit -4058).
    act(() => emit({ runId: 'run-1', event: { type: 'error', message: 'Exit -4058' } }))

    // Workspace must recover instead of staying stuck in "Generating…".
    await waitFor(() => expect(screen.getByPlaceholderText(/Ask AI to change/)).not.toBeDisabled())
    expect(screen.getByRole('heading', { level: 1, name: 'Plan A' })).toBeInTheDocument()
  })

  it('syncs window control theme on mount', async () => {
    const api = installApi()
    render(<App />)
    await screen.findByPlaceholderText(/Describe the task/)
    expect(api.setWindowControlsTheme).toHaveBeenCalled()
  })

  it('opens the Keyboard shortcuts dialog from the Help menu', async () => {
    const user = userEvent.setup()
    render(<App />)
    await screen.findByRole('button', { name: 'Plan A todo' })
    await user.click(screen.getByRole('button', { name: 'Help' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Keyboard shortcuts' }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toBeInTheDocument()
    expect(screen.getByText('Focus the composer')).toBeInTheDocument()
  })

  it('opens the Keyboard shortcuts dialog via Ctrl+/', async () => {
    render(<App />)
    await screen.findByPlaceholderText(/Describe the task/)
    fireEvent.keyDown(window, { key: '/', ctrlKey: true })
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText('Toggle light / dark theme')).toBeInTheDocument()
  })

  // ---- Parallel generation tests ----

  it('starting generation of plan B does NOT cancel in-flight generation of plan A', async () => {
    // Two successive startGeneration calls return different runIds.
    const api = installApi({
      startGeneration: vi.fn().mockResolvedValueOnce('run-1').mockResolvedValueOnce('run-2')
    })
    render(<App />)

    // Start plan A generation (use the revise composer for an existing plan).
    fireEvent.click(await screen.findByRole('button', { name: 'Plan A todo' }))
    fireEvent.change(await screen.findByPlaceholderText(/Ask AI to change/), {
      target: { value: 'tweak A' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(api.startGeneration).toHaveBeenCalledTimes(1))

    // Navigate to Plan B and start its generation — must NOT cancel run-1.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Plan B todo' }))
    })
    fireEvent.change(await screen.findByPlaceholderText(/Ask AI to change/), {
      target: { value: 'tweak B' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(api.startGeneration).toHaveBeenCalledTimes(2))

    // cancelGeneration must NOT have been called for run-1.
    expect(api.cancelGeneration).not.toHaveBeenCalledWith('run-1')
  })

  // ---- Dialog mutual-exclusion tests ----

  it('opening Quick Open closes the Keyboard Shortcuts dialog', async () => {
    render(<App />)
    await screen.findByRole('button', { name: 'Plan A todo' })

    // Open the Keyboard Shortcuts dialog via its keyboard shortcut (Ctrl+/)
    fireEvent.keyDown(window, { key: '/', ctrlKey: true })
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText('Toggle light / dark theme')).toBeInTheDocument()

    // Now trigger Quick Open (Ctrl+K) — should close shortcuts dialog
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })

    // Keyboard Shortcuts dialog text should be gone; Quick Open search input visible
    await waitFor(() =>
      expect(screen.queryByText('Toggle light / dark theme')).not.toBeInTheDocument()
    )
    expect(await screen.findByPlaceholderText('Search plans…')).toBeInTheDocument()
  })

  it('opening Keyboard Shortcuts dialog closes Quick Open', async () => {
    render(<App />)
    await screen.findByRole('button', { name: 'Plan A todo' })

    // Open Quick Open via its keyboard shortcut (Ctrl+K)
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    expect(await screen.findByPlaceholderText('Search plans…')).toBeInTheDocument()

    // Now trigger Keyboard Shortcuts (Ctrl+/) — should close Quick Open
    fireEvent.keyDown(window, { key: '/', ctrlKey: true })

    // Quick Open search input should be gone; shortcuts dialog text visible
    await waitFor(() =>
      expect(screen.queryByPlaceholderText('Search plans…')).not.toBeInTheDocument()
    )
    expect(await screen.findByText('Toggle light / dark theme')).toBeInTheDocument()
  })

  it('plan A completes and saves to plan A path even after plan B generation starts', async () => {
    const api = installApi({
      startGeneration: vi.fn().mockResolvedValueOnce('run-1').mockResolvedValueOnce('run-2')
    })
    render(<App />)

    // Start plan A edit.
    fireEvent.click(await screen.findByRole('button', { name: 'Plan A todo' }))
    await screen.findByRole('heading', { level: 1, name: 'Plan A' })
    fireEvent.change(await screen.findByPlaceholderText(/Ask AI to change/), {
      target: { value: 'tweak A' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(api.startGeneration).toHaveBeenCalledTimes(1))

    // Navigate to Plan B and start its generation.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Plan B todo' }))
    })
    fireEvent.change(await screen.findByPlaceholderText(/Ask AI to change/), {
      target: { value: 'tweak B' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(api.startGeneration).toHaveBeenCalledTimes(2))

    // Drive plan A to completion with a SEARCH/REPLACE edit.
    const editBlockA = [
      '<<<<<<< SEARCH',
      'body A',
      '=======',
      'body A revised',
      '>>>>>>> REPLACE'
    ].join('\n')
    await act(async () => {
      emit({ runId: 'run-1', event: { type: 'text', text: editBlockA } })
      emit({ runId: 'run-1', event: { type: 'done', ok: true } })
    })

    // writePlan must have been called for plan A's path, not plan B's.
    await waitFor(() =>
      expect(api.writePlan).toHaveBeenCalledWith(
        '/v/a.md',
        '---\nstatus: todo\n---\n\n# Plan A\n\nbody A revised'
      )
    )
    // Plan B's path must NOT have been written.
    const calls = (api.writePlan as ReturnType<typeof vi.fn>).mock.calls
    expect(calls.every(([path]) => path === '/v/a.md')).toBe(true)
  })
})
