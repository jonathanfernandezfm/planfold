import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem
} from './DropdownMenu'

function Example({ onPick }: { onPick: () => void }): JSX.Element {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger>Open menu</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem active>Opus</DropdownMenuItem>
        <DropdownMenuItem onSelect={onPick}>Sonnet</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

describe('DropdownMenu', () => {
  it('is closed until the trigger is clicked', () => {
    render(<Example onPick={vi.fn()} />)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('opens on trigger click and fires the item onSelect', async () => {
    const user = userEvent.setup()
    const onPick = vi.fn()
    render(<Example onPick={onPick} />)
    await user.click(screen.getByRole('button', { name: 'Open menu' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Sonnet' }))
    expect(onPick).toHaveBeenCalledOnce()
  })

  it('marks the active item with the accent style', async () => {
    const user = userEvent.setup()
    render(<Example onPick={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: 'Open menu' }))
    expect((await screen.findByRole('menuitem', { name: 'Opus' })).className).toContain(
      'text-accent'
    )
  })
})
