import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import App from './App'
import type { PlanfoldApi, VaultEntry } from '@shared/ipc'

const entries: VaultEntry[] = [
  { path: '/v/p.md', relPath: 'p.md', folder: '', title: 'My Plan', status: 'todo' }
]
const raw = '---\nstatus: todo\n---\n\n# My Plan\n\nbody text'

function installApi(overrides: Partial<PlanfoldApi> = {}): PlanfoldApi {
  const api: PlanfoldApi = {
    getVault: vi.fn().mockResolvedValue('/v'),
    pickVault: vi.fn().mockResolvedValue('/v'),
    listPlans: vi.fn().mockResolvedValue(entries),
    readPlan: vi.fn().mockResolvedValue(raw),
    writePlan: vi.fn().mockResolvedValue(undefined),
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
