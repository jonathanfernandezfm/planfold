import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BlockShell } from './BlockShell'

describe('BlockShell', () => {
  it('renders children and no button without onAsk', () => {
    render(
      <BlockShell>
        <p>hello</p>
      </BlockShell>
    )
    expect(screen.getByText('hello')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ask AI/ })).toBeNull()
  })

  it('asks AI via the popup', async () => {
    const user = userEvent.setup()
    const onAsk = vi.fn()
    render(
      <BlockShell onAsk={onAsk}>
        <p>hi</p>
      </BlockShell>
    )
    await user.click(screen.getByRole('button', { name: /Ask AI to change this section/ }))
    const input = await screen.findByPlaceholderText(/Ask AI to change this/)
    await user.type(input, 'tighten this')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(onAsk).toHaveBeenCalledWith('tighten this')
  })
})
