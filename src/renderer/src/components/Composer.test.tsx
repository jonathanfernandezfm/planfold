import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Composer } from './Composer'
import type { PlanfoldApi } from '@shared/ipc'


beforeEach(() => {
  localStorage.clear()
  ;(window as unknown as { planfold: Partial<PlanfoldApi> }).planfold = {
    pickDirectory: vi.fn().mockResolvedValue('/repo/x')
  }
})

describe('Composer', () => {
  it('create mode: shows the task placeholder + Generate, submits config, clears', () => {
    const onSubmit = vi.fn()
    render(<Composer mode="create" onSubmit={onSubmit} />)
    const input = screen.getByPlaceholderText(/Describe the task/)
    fireEvent.change(input, { target: { value: '  migrate auth  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    expect(onSubmit).toHaveBeenCalledWith({
      task: 'migrate auth',
      model: 'claude-opus-4-8',
      effort: 'medium',
      contextDirs: []
    })
    expect((input as HTMLTextAreaElement).value).toBe('')
  })

  it('revise mode: shows the change placeholder + Send', () => {
    render(<Composer mode="revise" onSubmit={vi.fn()} />)
    expect(screen.getByPlaceholderText(/Ask AI to change/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument()
  })

  it('changes the model via the dropdown', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(<Composer mode="create" onSubmit={onSubmit} />)
    await user.click(screen.getByRole('button', { name: /Opus 4\.8/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Sonnet 4.6' }))
    fireEvent.change(screen.getByPlaceholderText(/Describe the task/), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    expect(onSubmit.mock.calls[0][0].model).toBe('claude-sonnet-4-6')
  })

  it('adds a context folder via the Radix popover', async () => {
    const user = userEvent.setup()
    const { container } = render(<Composer mode="create" onSubmit={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Context/ }))
    const addFolder = await screen.findByRole('button', { name: 'Add folder…' })
    // Popover content is portaled to document.body, escaping the composer subtree
    expect(container.contains(addFolder)).toBe(false)
    await user.click(addFolder)
    expect(await screen.findByText('/repo/x')).toBeInTheDocument()
  })

  it('disables submit while busy', () => {
    render(<Composer mode="revise" busy onSubmit={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Working…' })).toBeDisabled()
  })

  it('submits on Ctrl+Enter', () => {
    const onSubmit = vi.fn()
    render(<Composer mode="create" onSubmit={onSubmit} />)
    const input = screen.getByPlaceholderText(/Describe the task/)
    fireEvent.change(input, { target: { value: 'keyboard test' } })
    fireEvent.keyDown(input, { ctrlKey: true, key: 'Enter' })
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ task: 'keyboard test' }))
  })

  it('selects a Codex model from the grouped dropdown', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(<Composer mode="create" onSubmit={onSubmit} />)
    await user.click(screen.getByRole('button', { name: /Opus 4\.8/ }))
    await user.click(await screen.findByRole('menuitem', { name: /GPT-5 Codex/ }))
    fireEvent.change(screen.getByPlaceholderText(/Describe the task/), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    expect(onSubmit.mock.calls[0][0].model).toBe('gpt-5-codex')
  })
})
