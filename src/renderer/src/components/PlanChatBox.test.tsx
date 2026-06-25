import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { PlanChatBox } from './PlanChatBox'

describe('PlanChatBox', () => {
  it('submits the trimmed instruction and clears the input', () => {
    const onSubmit = vi.fn()
    render(<PlanChatBox onSubmit={onSubmit} />)
    const input = screen.getByPlaceholderText(/Ask AI to change/)
    fireEvent.change(input, { target: { value: '  make step 3 detailed  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(onSubmit).toHaveBeenCalledWith('make step 3 detailed')
    expect((input as HTMLTextAreaElement).value).toBe('')
  })

  it('submits on Cmd/Ctrl+Enter', () => {
    const onSubmit = vi.fn()
    render(<PlanChatBox onSubmit={onSubmit} />)
    const input = screen.getByPlaceholderText(/Ask AI to change/)
    fireEvent.change(input, { target: { value: 'shorten it' } })
    fireEvent.keyDown(input, { key: 'Enter', ctrlKey: true })
    expect(onSubmit).toHaveBeenCalledWith('shorten it')
  })
})
