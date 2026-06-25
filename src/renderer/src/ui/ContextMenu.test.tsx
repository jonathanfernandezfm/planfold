import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSub,
  ContextMenuSubTrigger,
  ContextMenuSubPanel
} from './ContextMenu'

describe('ContextMenu', () => {
  it('opens on right-click and fires the item onSelect', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(
      <ContextMenu>
        <ContextMenuTrigger>
          <span>target</span>
        </ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem onSelect={onSelect}>Rename</ContextMenuItem>
          <ContextMenuItem danger>Delete</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    )
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    fireEvent.contextMenu(screen.getByText('target'))
    await user.click(await screen.findByRole('menuitem', { name: 'Rename' }))
    expect(onSelect).toHaveBeenCalledOnce()
  })

  it('marks danger items with the danger color', async () => {
    render(
      <ContextMenu>
        <ContextMenuTrigger>
          <span>target</span>
        </ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem danger>Delete</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    )
    fireEvent.contextMenu(screen.getByText('target'))
    expect((await screen.findByRole('menuitem', { name: 'Delete' })).className).toContain(
      'text-[var(--danger-text)]'
    )
  })

  it('exports submenu primitives', () => {
    expect(ContextMenuSub).toBeDefined()
    expect(ContextMenuSubTrigger).toBeDefined()
    expect(ContextMenuSubPanel).toBeDefined()
  })
})
