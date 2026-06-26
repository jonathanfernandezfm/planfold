import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QuickOpen } from './QuickOpen'
import type { VaultEntry } from '@shared/ipc'

function makeEntry(title: string, folder = ''): VaultEntry {
  return { path: `/vault/${title}.md`, relPath: `${title}.md`, title, folder, status: '' }
}

const entries: VaultEntry[] = [
  makeEntry('Alpha Plan', 'archive'),
  makeEntry('Beta Feature', ''),
  makeEntry('Gamma Task', 'work'),
  makeEntry('Delta Notes', '')
]

describe('QuickOpen', () => {
  it('renders nothing when closed', () => {
    render(
      <QuickOpen
        open={false}
        onOpenChange={vi.fn()}
        entries={entries}
        onSelect={vi.fn()}
      />
    )
    expect(screen.queryByPlaceholderText('Search plans…')).not.toBeInTheDocument()
  })

  it('shows the search input and all entries when opened with empty query', async () => {
    render(
      <QuickOpen
        open
        onOpenChange={vi.fn()}
        entries={entries}
        onSelect={vi.fn()}
      />
    )
    expect(screen.getByPlaceholderText('Search plans…')).toBeInTheDocument()
    expect(screen.getByText('Alpha Plan')).toBeInTheDocument()
    expect(screen.getByText('Beta Feature')).toBeInTheDocument()
    expect(screen.getByText('Gamma Task')).toBeInTheDocument()
    expect(screen.getByText('Delta Notes')).toBeInTheDocument()
  })

  it('filters results when typing a query', async () => {
    const user = userEvent.setup()
    render(
      <QuickOpen
        open
        onOpenChange={vi.fn()}
        entries={entries}
        onSelect={vi.fn()}
      />
    )
    await user.type(screen.getByPlaceholderText('Search plans…'), 'alpha')
    expect(screen.getByText('Alpha Plan')).toBeInTheDocument()
    expect(screen.queryByText('Beta Feature')).not.toBeInTheDocument()
    expect(screen.queryByText('Gamma Task')).not.toBeInTheDocument()
    expect(screen.queryByText('Delta Notes')).not.toBeInTheDocument()
  })

  it('shows "No matching plans." when query matches nothing', async () => {
    const user = userEvent.setup()
    render(
      <QuickOpen
        open
        onOpenChange={vi.fn()}
        entries={entries}
        onSelect={vi.fn()}
      />
    )
    await user.type(screen.getByPlaceholderText('Search plans…'), 'zzznomatch')
    expect(screen.getByText('No matching plans.')).toBeInTheDocument()
  })

  it('shows folder label for entries that have a folder', async () => {
    render(
      <QuickOpen
        open
        onOpenChange={vi.fn()}
        entries={[makeEntry('Alpha Plan', 'archive')]}
        onSelect={vi.fn()}
      />
    )
    expect(screen.getByText('archive')).toBeInTheDocument()
  })

  it('calls onSelect and onOpenChange(false) when Enter is pressed on highlighted item', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    const onOpenChange = vi.fn()
    render(
      <QuickOpen
        open
        onOpenChange={onOpenChange}
        entries={entries}
        onSelect={onSelect}
      />
    )
    const input = screen.getByPlaceholderText('Search plans…')
    await user.type(input, 'alpha')
    await user.keyboard('{Enter}')
    expect(onSelect).toHaveBeenCalledWith('/vault/Alpha Plan.md')
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('moves highlight down with ArrowDown then selects the newly highlighted entry', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    const onOpenChange = vi.fn()
    render(
      <QuickOpen
        open
        onOpenChange={onOpenChange}
        entries={entries}
        onSelect={onSelect}
      />
    )
    const input = screen.getByPlaceholderText('Search plans…')
    // Empty query => all entries in original order; highlight starts at index 0.
    await user.click(input)
    await user.keyboard('{ArrowDown}')
    await user.keyboard('{Enter}')
    // ArrowDown moved highlight from "Alpha Plan" (0) to "Beta Feature" (1).
    expect(onSelect).toHaveBeenCalledWith('/vault/Beta Feature.md')
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('calls onOpenChange(false) when clicking a result row', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    const onOpenChange = vi.fn()
    render(
      <QuickOpen
        open
        onOpenChange={onOpenChange}
        entries={[makeEntry('Alpha Plan', '')]}
        onSelect={onSelect}
      />
    )
    await user.click(screen.getByText('Alpha Plan'))
    expect(onSelect).toHaveBeenCalledWith('/vault/Alpha Plan.md')
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})
