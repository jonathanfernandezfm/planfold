import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { NewPlanComposer } from './NewPlanComposer'
import type { PlanfoldApi } from '@shared/ipc'

beforeEach(() => {
  localStorage.clear()
  ;(window as unknown as { planfold: Partial<PlanfoldApi> }).planfold = {
    pickDirectory: vi.fn().mockResolvedValue('/repo/x')
  }
})

describe('NewPlanComposer', () => {
  it('disables submit until there is a task, then submits config with defaults', () => {
    const onSubmit = vi.fn()
    render(<NewPlanComposer onSubmit={onSubmit} />)
    const go = screen.getByRole('button', { name: 'Generate plan' })
    expect(go).toBeDisabled()
    fireEvent.change(screen.getByPlaceholderText(/Describe the task/), { target: { value: '  migrate auth  ' } })
    expect(go).toBeEnabled()
    fireEvent.click(go)
    expect(onSubmit).toHaveBeenCalledWith({
      task: 'migrate auth',
      model: 'claude-opus-4-8',
      effort: 'medium',
      contextDirs: []
    })
  })

  it('adds a context folder via the directory picker', async () => {
    const onSubmit = vi.fn()
    render(<NewPlanComposer onSubmit={onSubmit} />)
    fireEvent.click(screen.getByRole('button', { name: '+ Add folder' }))
    expect(await screen.findByText('/repo/x')).toBeInTheDocument()
  })
})
