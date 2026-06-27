import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SingleSelect } from './SingleSelect'

const OPTIONS = [
  { value: 'a', label: 'Apple' },
  { value: 'b', label: 'Banana' }
]

describe('SingleSelect', () => {
  it('shows the selected label, opens, and fires onValueChange', async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(
      <SingleSelect options={OPTIONS} value="a" onValueChange={onValueChange} ariaLabel="fruit" />
    )
    expect(screen.getByRole('button', { name: /apple/i })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /apple/i }))
    expect(await screen.findByRole('menu')).toBeInTheDocument()
    await user.click(screen.getByRole('menuitem', { name: /banana/i }))
    expect(onValueChange).toHaveBeenCalledWith('b')
  })

  it('applies contentClassName to the dropdown content element', async () => {
    const user = userEvent.setup()
    render(
      <SingleSelect
        options={OPTIONS}
        value="a"
        onValueChange={vi.fn()}
        ariaLabel="fruit"
        contentClassName="max-h-[280px] overflow-y-auto"
      />
    )
    await user.click(screen.getByRole('button', { name: /apple/i }))
    const menu = await screen.findByRole('menu')
    expect(menu.className).toContain('max-h-[280px]')
    expect(menu.className).toContain('overflow-y-auto')
  })
})
