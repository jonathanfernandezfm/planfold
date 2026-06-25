import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { VaultTree } from './VaultTree'
import type { VaultEntry } from '@shared/ipc'

const entries: VaultEntry[] = [
  { path: '/v/Portal/auth.md', relPath: 'Portal/auth.md', folder: 'Portal', title: 'Auth', status: 'doing' },
  { path: '/v/loose.md', relPath: 'loose.md', folder: '', title: 'Loose', status: 'todo' }
]
const noop = (): void => {}
const baseProps = {
  entries,
  selectedPath: null,
  folders: ['Portal'],
  onSelect: noop,
  onMove: noop,
  onRename: noop,
  onDelete: noop,
  onNewFolder: noop
}

function dataTransfer(initial: Record<string, string> = {}) {
  const store = { ...initial }
  return {
    getData: (k: string) => store[k] ?? '',
    setData: (k: string, v: string) => {
      store[k] = v
    }
  }
}

describe('VaultTree', () => {
  it('does not render a (root) label and shows root entries directly', () => {
    render(<VaultTree {...baseProps} />)
    expect(screen.queryByText('(root)')).toBeNull()
    expect(screen.getByText('Loose')).toBeInTheDocument()
    expect(screen.getByText('Portal')).toBeInTheDocument()
  })

  it('moves a plan via the actions menu', () => {
    const onMove = vi.fn()
    render(<VaultTree {...baseProps} onMove={onMove} />)
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Loose' }))
    fireEvent.click(screen.getByRole('button', { name: 'Portal' }))
    expect(onMove).toHaveBeenCalledWith('/v/loose.md', 'Portal')
  })

  it('deletes a plan via the actions menu', () => {
    const onDelete = vi.fn()
    render(<VaultTree {...baseProps} onDelete={onDelete} />)
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Loose' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onDelete).toHaveBeenCalledWith('/v/loose.md')
  })

  it('moves a plan via drag-and-drop onto a folder header', () => {
    const onMove = vi.fn()
    render(<VaultTree {...baseProps} onMove={onMove} />)
    const dt = dataTransfer()
    fireEvent.dragStart(screen.getByText('Loose').closest('.trow')!, { dataTransfer: dt })
    fireEvent.drop(screen.getByText('Portal').closest('.folder')!, { dataTransfer: dt })
    expect(onMove).toHaveBeenCalledWith('/v/loose.md', 'Portal')
  })

  it('creates a new folder', () => {
    const onNewFolder = vi.fn()
    render(<VaultTree {...baseProps} onNewFolder={onNewFolder} />)
    fireEvent.click(screen.getByRole('button', { name: '+ New folder' }))
    const input = screen.getByPlaceholderText('Folder name')
    fireEvent.change(input, { target: { value: 'Ideas' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onNewFolder).toHaveBeenCalledWith('Ideas')
  })
})
