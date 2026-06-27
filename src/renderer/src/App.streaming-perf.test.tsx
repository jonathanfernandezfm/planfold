import { describe, it, expect, vi, beforeEach } from 'vitest'
import { memo, type ComponentProps } from 'react'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import type { PlanfoldApi, VaultEntry } from '@shared/ipc'
import type { AgentEventMessage } from '@shared/agent'
import { _resetStore } from './streaming/generationStore'

// Instrument the REAL VaultTree: a memoized wrapper that increments a counter
// each time it actually renders. Because both this wrapper and the real
// VaultTree are memoized on the same props, the counter increments exactly when
// the rail re-renders (a prop changed) and stays put when it bails out.
const rail = vi.hoisted(() => ({ renders: 0 }))

vi.mock('./components/VaultTree', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./components/VaultTree')>()
  return {
    VaultTree: memo(function CountingVaultTree(props: ComponentProps<typeof actual.VaultTree>) {
      rail.renders++
      return <actual.VaultTree {...props} />
    })
  }
})

import App from './App'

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
  rail.renders = 0
  installApi()
})

describe('App streaming render cost', () => {
  it('the vault rail skips re-render on every streaming token', async () => {
    const api = installApi()
    render(<App />)
    // start a fresh generation (create path): type a task and click Generate
    fireEvent.change(await screen.findByPlaceholderText(/Describe the task/), {
      target: { value: 'migrate auth' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    await waitFor(() => expect(api.createPlan).toHaveBeenCalledWith('migrate auth'))
    await waitFor(() => expect(api.startGeneration).toHaveBeenCalled())

    // settle: the rail has rendered for mount + selection/stream setup
    const before = rail.renders
    expect(before).toBeGreaterThan(0)

    // drive N streaming tokens; App re-renders each time, but the rail must skip
    for (let i = 0; i < 5; i++) {
      act(() => {
        emit({ runId: 'run-1', event: { type: 'text', text: `token-${i} ` } })
      })
    }

    // no additional rail renders across all tokens
    expect(rail.renders).toBe(before)
  })
})
