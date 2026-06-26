import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ModelSelect } from './ModelSelect'

beforeEach(() => localStorage.clear())

describe('ModelSelect', () => {
  it('groups models under provider headers with icons', async () => {
    const user = userEvent.setup()
    render(<ModelSelect value="claude-opus-4-8" onValueChange={vi.fn()} ariaLabel="Model" />)
    await user.click(screen.getByRole('button', { name: /Opus 4\.8/ }))
    expect(await screen.findByText('Claude')).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /Sonnet 4\.6/ })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /GPT-5 Codex/ })).toBeInTheDocument()
  })
  it('flags an unusable provider in its header', async () => {
    const user = userEvent.setup()
    render(
      <ModelSelect
        value="claude-opus-4-8"
        onValueChange={vi.fn()}
        ariaLabel="Model"
        unusableProviders={new Set(['codex'])}
      />
    )
    await user.click(screen.getByRole('button', { name: /Opus 4\.8/ }))
    expect(await screen.findByText(/not configured/)).toBeInTheDocument()
  })
  it('reports the selected model on change', async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(<ModelSelect value="claude-opus-4-8" onValueChange={onValueChange} ariaLabel="Model" />)
    await user.click(screen.getByRole('button', { name: /Opus 4\.8/ }))
    await user.click(await screen.findByRole('menuitem', { name: /GPT-5 Codex/ }))
    expect(onValueChange).toHaveBeenCalledWith('gpt-5-codex')
  })
})
