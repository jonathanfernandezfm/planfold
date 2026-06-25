import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AskAiPopover } from './AskAiPopover'

const open = (user: ReturnType<typeof userEvent.setup>): Promise<void> =>
  user.click(screen.getByRole('button', { name: /open/i }))

describe('AskAiPopover', () => {
  it('opens the popup with the placeholder when the trigger is clicked', async () => {
    const user = userEvent.setup()
    render(<AskAiPopover onAsk={vi.fn()} trigger={<button type="button">open</button>} />)
    await open(user)
    expect(await screen.findByPlaceholderText(/Ask AI to change this/)).toBeInTheDocument()
  })

  it('submits a typed instruction via Send', async () => {
    const user = userEvent.setup()
    const onAsk = vi.fn()
    render(<AskAiPopover onAsk={onAsk} trigger={<button type="button">open</button>} />)
    await open(user)
    const input = await screen.findByPlaceholderText(/Ask AI to change this/)
    await user.type(input, '  shorten this  ')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(onAsk).toHaveBeenCalledWith('shorten this')
  })

  it('submits a preset chip immediately', async () => {
    const user = userEvent.setup()
    const onAsk = vi.fn()
    render(<AskAiPopover onAsk={onAsk} trigger={<button type="button">open</button>} />)
    await open(user)
    await user.click(await screen.findByRole('button', { name: 'Make it more concise' }))
    expect(onAsk).toHaveBeenCalledWith('Make it more concise')
  })

  it('disables Send (and does not call onAsk) when the input is empty', async () => {
    const user = userEvent.setup()
    const onAsk = vi.fn()
    render(<AskAiPopover onAsk={onAsk} trigger={<button type="button">open</button>} />)
    await open(user)
    const send = await screen.findByRole('button', { name: 'Send' })
    expect(send).toBeDisabled()
    expect(onAsk).not.toHaveBeenCalled()
  })
})
