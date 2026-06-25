import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Checkbox } from './Checkbox'

describe('Checkbox', () => {
  it('forwards checked changes', async () => {
    const user = userEvent.setup()
    const onCheckedChange = vi.fn()
    render(<Checkbox aria-label="Complete" checked={false} onCheckedChange={onCheckedChange} />)
    await user.click(screen.getByRole('checkbox', { name: 'Complete' }))
    expect(onCheckedChange).toHaveBeenCalledWith(true)
  })

  it('supports the indeterminate state', () => {
    render(<Checkbox aria-label="Doing" checked="indeterminate" />)
    expect(screen.getByRole('checkbox', { name: 'Doing' })).toHaveAttribute(
      'data-state',
      'indeterminate'
    )
  })
})
