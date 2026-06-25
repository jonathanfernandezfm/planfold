import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Popover, PopoverTrigger, PopoverContent } from './Popover'

describe('Popover', () => {
  it('opens content from its trigger', async () => {
    const user = userEvent.setup()
    render(
      <Popover>
        <PopoverTrigger>Context</PopoverTrigger>
        <PopoverContent>Folders</PopoverContent>
      </Popover>
    )
    expect(screen.queryByText('Folders')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Context' }))
    expect(await screen.findByText('Folders')).toBeInTheDocument()
  })
})
