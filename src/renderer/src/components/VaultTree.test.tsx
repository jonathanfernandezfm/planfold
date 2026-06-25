import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { VaultTree } from './VaultTree'
import type { VaultEntry } from '@shared/ipc'

const entries: VaultEntry[] = [
  {
    path: '/v/Portal/auth.md',
    relPath: 'Portal/auth.md',
    folder: 'Portal',
    title: 'Auth',
    status: 'doing'
  },
  { path: '/v/loose.md', relPath: 'loose.md', folder: '', title: 'Loose', status: 'todo' }
]
const nestedEntries: VaultEntry[] = [
  ...entries,
  {
    path: '/v/Portal/API/routes.md',
    relPath: 'Portal/API/routes.md',
    folder: 'Portal/API',
    title: 'Routes',
    status: 'done'
  }
]
const noop = (): void => {}
const base = {
  entries,
  folders: ['Empty', 'Portal'],
  selectedPath: null,
  onSelect: noop,
  onMove: noop,
  onRename: noop,
  onDelete: noop,
  onSetStatus: noop,
  onNewFolder: noop,
  onRenameFolder: noop,
  onDeleteFolder: noop
}
function dataTransfer(init: Record<string, string> = {}) {
  const store = { ...init }
  return {
    getData: (k: string) => store[k] ?? '',
    setData: (k: string, v: string) => {
      store[k] = v
    }
  }
}

beforeEach(() => localStorage.clear())

describe('VaultTree', () => {
  it('renders empty folders too and no (root) label', () => {
    render(<VaultTree {...base} />)
    expect(screen.getByText('Empty')).toBeInTheDocument() // empty folder still shown
    expect(screen.queryByText('(root)')).toBeNull()
    expect(screen.getByText('Loose')).toBeInTheDocument()
  })

  it('collapses and expands a folder', () => {
    render(<VaultTree {...base} />)
    expect(screen.getByText('Auth')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Toggle Portal' }))
    expect(screen.queryByText('Auth')).toBeNull()
  })

  it('opens a context menu on right-click and deletes', () => {
    const onDelete = vi.fn()
    render(<VaultTree {...base} onDelete={onDelete} />)
    fireEvent.contextMenu(screen.getByText('Loose').closest('.trow')!)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
    expect(onDelete).toHaveBeenCalledWith('/v/loose.md')
  })

  it('deletes a folder via folder right-click', () => {
    const onDeleteFolder = vi.fn()
    render(<VaultTree {...base} onDeleteFolder={onDeleteFolder} />)
    fireEvent.contextMenu(screen.getByText('Empty').closest('.folder-group')!)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete folder' }))
    expect(onDeleteFolder).toHaveBeenCalledWith('Empty')
  })

  it('moves a plan via the context menu submenu', async () => {
    const user = userEvent.setup()
    const onMove = vi.fn()
    render(<VaultTree {...base} onMove={onMove} />)
    fireEvent.contextMenu(screen.getByText('Loose').closest('.trow')!)
    await user.hover(await screen.findByRole('menuitem', { name: 'Move to' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Portal' }))
    expect(onMove).toHaveBeenCalledWith('/v/loose.md', 'Portal')
  })

  it('sets a plan status via the status submenu', async () => {
    const user = userEvent.setup()
    const onSetStatus = vi.fn()
    render(<VaultTree {...base} onSetStatus={onSetStatus} />)
    fireEvent.contextMenu(screen.getByText('Loose').closest('.trow')!)
    await user.hover(await screen.findByRole('menuitem', { name: 'Status' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Done' }))
    expect(onSetStatus).toHaveBeenCalledWith('/v/loose.md', 'done')
  })

  it('moves a plan via drag-and-drop onto a folder', () => {
    const onMove = vi.fn()
    render(<VaultTree {...base} onMove={onMove} />)
    const dt = dataTransfer()
    fireEvent.dragStart(screen.getByText('Loose').closest('.trow')!, { dataTransfer: dt })
    fireEvent.drop(screen.getByText('Portal').closest('.folder')!, { dataTransfer: dt })
    expect(onMove).toHaveBeenCalledWith('/v/loose.md', 'Portal')
  })

  it('preserves nested folder rendering, recursive counts, and nested collapse state', () => {
    render(
      <VaultTree {...base} entries={nestedEntries} folders={['Empty', 'Portal', 'Portal/API']} />
    )

    expect(screen.getByText('API')).toBeInTheDocument()
    expect(screen.getByText('Routes')).toBeInTheDocument()
    expect(
      screen.getByText('Portal').closest('.folder')?.querySelector('.folder-count')
    ).toHaveTextContent('2')

    fireEvent.click(screen.getByRole('button', { name: 'Toggle API' }))
    expect(screen.queryByText('Routes')).not.toBeInTheDocument()
    expect(localStorage.getItem('planfold.collapsedFolders')).toContain('Portal/API')
  })

  it('renders folder and file icons', () => {
    const { container } = render(<VaultTree {...base} />)
    // file icon on a plan row, folder icon on a folder row
    expect(container.querySelector('.trow-main .row-icon')).toBeInTheDocument()
    expect(container.querySelector('.folder-toggle .folder-icon')).toBeInTheDocument()
  })

  it('creates a new folder', () => {
    const onNewFolder = vi.fn()
    render(<VaultTree {...base} onNewFolder={onNewFolder} />)
    fireEvent.click(screen.getByRole('button', { name: 'New folder' }))
    const input = screen.getByPlaceholderText('Folder name')
    fireEvent.change(input, { target: { value: 'Ideas' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onNewFolder).toHaveBeenCalledWith('Ideas')
  })
})
