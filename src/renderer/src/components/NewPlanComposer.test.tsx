import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { NewPlanComposer } from './NewPlanComposer'

describe('NewPlanComposer', () => {
  it('disables submit until there is a task and submits trimmed text', () => {
    const onSubmit = vi.fn()
    render(<NewPlanComposer onSubmit={onSubmit} />)
    const button = screen.getByRole('button', { name: 'Generate plan' })
    expect(button).toBeDisabled()

    fireEvent.change(screen.getByPlaceholderText(/Describe the task/), {
      target: { value: '  migrate auth  ' }
    })
    expect(button).toBeEnabled()
    fireEvent.click(button)
    expect(onSubmit).toHaveBeenCalledWith('migrate auth')
  })
})
