import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { VaultTree } from './VaultTree'
import type { VaultEntry } from '@shared/ipc'

const entries: VaultEntry[] = [
  { path: '/v/Portal/auth.md', relPath: 'Portal/auth.md', folder: 'Portal', title: 'Auth', status: 'doing' },
  { path: '/v/loose.md', relPath: 'loose.md', folder: '', title: 'Loose', status: 'todo' }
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
  onNewFolder: noop,
  onRenameFolder: noop,
  onDeleteFolder: noop
}
function dataTransfer(init: Record<string, string> = {}) {
  const store = { ...init }
  return { getData: (k: string) => store[k] ?? '', setData: (k: string, v: string) => { store[k] = v } }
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
    fireEvent.contextMenu(screen.getByText('Loose'))
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onDelete).toHaveBeenCalledWith('/v/loose.md')
  })

  it('deletes a folder via folder right-click', () => {
    const onDeleteFolder = vi.fn()
    render(<VaultTree {...base} onDeleteFolder={onDeleteFolder} />)
    fireEvent.contextMenu(screen.getByText('Empty'))
    fireEvent.click(screen.getByRole('button', { name: 'Delete folder' }))
    expect(onDeleteFolder).toHaveBeenCalledWith('Empty')
  })

  it('moves a plan via drag-and-drop onto a folder', () => {
    const onMove = vi.fn()
    render(<VaultTree {...base} onMove={onMove} />)
    const dt = dataTransfer()
    fireEvent.dragStart(screen.getByText('Loose').closest('.trow')!, { dataTransfer: dt })
    fireEvent.drop(screen.getByText('Portal').closest('.folder')!, { dataTransfer: dt })
    expect(onMove).toHaveBeenCalledWith('/v/loose.md', 'Portal')
  })

  it('creates a new folder', () => {
    const onNewFolder = vi.fn()
    render(<VaultTree {...base} onNewFolder={onNewFolder} />)
    fireEvent.click(screen.getByRole('button', { name: '+ New folder' }))
    const input = screen.getByPlaceholderText('Folder name')
    fireEvent.change(input, { target: { value: 'Ideas' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onNewFolder).toHaveBeenCalledWith('Ideas')
  })
})
