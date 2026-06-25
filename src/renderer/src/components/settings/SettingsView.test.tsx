import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SettingsView } from './SettingsView'
import type { PlanfoldApi } from '@shared/ipc'

beforeEach(() => {
  localStorage.clear()
  ;(window as unknown as { planfold: Partial<PlanfoldApi> }).planfold = {
    pickDirectory: vi.fn().mockResolvedValue('/repo/y')
  }
})

describe('SettingsView', () => {
  it('calls onBack when the Back button is clicked', () => {
    const onBack = vi.fn()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={onBack} />)
    fireEvent.click(screen.getByRole('button', { name: /Back to workspace/ }))
    expect(onBack).toHaveBeenCalled()
  })

  it('calls onBack on Escape', () => {
    const onBack = vi.fn()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={onBack} />)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onBack).toHaveBeenCalled()
  })

  it('shows the vault path in General and fires onChangeVault from Change…', () => {
    const onChangeVault = vi.fn()
    render(<SettingsView vaultDir="/v/plans" onChangeVault={onChangeVault} onBack={vi.fn()} />)
    expect(screen.getByText('/v/plans')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Change/ }))
    expect(onChangeVault).toHaveBeenCalled()
  })

  it('switches to Models and persists an effort change', async () => {
    const user = userEvent.setup()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Models & generation/ }))
    await user.click(screen.getByRole('button', { name: 'medium' }))
    await user.click(screen.getByRole('menuitem', { name: 'high' }))
    expect(JSON.parse(localStorage.getItem('planfold.settings') ?? '{}')).toMatchObject({
      defaultEffort: 'high'
    })
  })

  it('renders the Coming-soon panel for a stub section', async () => {
    const user = userEvent.setup()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Integrations/ }))
    expect(screen.getByText('Coming soon')).toBeInTheDocument()
  })
})
