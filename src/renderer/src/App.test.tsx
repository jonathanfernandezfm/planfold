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
    readPlan: vi.fn().mockResolvedValue('---\nstatus: todo\n---\n\n# My Plan\n'),
    writePlan: vi.fn().mockResolvedValue(undefined),
    startGeneration: vi.fn().mockResolvedValue('run-1'),
    cancelGeneration: vi.fn().mockResolvedValue(undefined),
    onAgentEvent: (cb) => {
      emit = cb
      return () => {}
    },
    savePlan: vi.fn().mockResolvedValue('/v/migrate-auth.md'),
    ...overrides
  }
  ;(window as unknown as { planfold: PlanfoldApi }).planfold = api
  return api
}

beforeEach(() => {
  installApi()
})

describe('App', () => {
  it('lists plans from the vault and opens one on click', async () => {
    render(<App />)
    const planButton = await screen.findByRole('button', { name: /My Plan/ })
    fireEvent.click(planButton)
    expect(await screen.findByRole('heading', { level: 1, name: 'My Plan' })).toBeInTheDocument()
  })

  it('persists a shaping edit via writePlan', async () => {
    const api = installApi()
    const rawWithTask = '---\nstatus: todo\n---\n\n# My Plan\n\n- [ ] step one'
    ;(api.readPlan as ReturnType<typeof vi.fn>).mockResolvedValue(rawWithTask)

    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: /My Plan/ }))
    fireEvent.click(await screen.findByRole('button', { name: /step one/ }))

    await waitFor(() => expect(api.writePlan).toHaveBeenCalledTimes(1))
    const [, nextRaw] = (api.writePlan as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(nextRaw).toContain('- [/] step one')
  })
})

describe('App generation flow', () => {
  it('opens the composer, streams, and saves the plan on completion', async () => {
    const api = installApi()
    render(<App />)

    fireEvent.click(await screen.findByRole('button', { name: /New plan/ }))
    fireEvent.change(screen.getByPlaceholderText(/Describe the task/), {
      target: { value: 'migrate auth' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate plan' }))

    await waitFor(() => expect(api.startGeneration).toHaveBeenCalledWith({ task: 'migrate auth', contextDir: '/v' }))

    act_emit({ runId: 'run-1', event: { type: 'text', text: '# Migrate auth\n' } })
    expect(await screen.findByRole('heading', { level: 1, name: 'Migrate auth' })).toBeInTheDocument()

    act_emit({ runId: 'run-1', event: { type: 'done', ok: true } })
    await waitFor(() => expect(api.savePlan).toHaveBeenCalledWith('Migrate auth', '# Migrate auth\n'))
  })
})

// helper: wrap emit in React act() (function declaration is hoisted)
function act_emit(message: AgentEventMessage): void {
  act(() => emit(message))
}
