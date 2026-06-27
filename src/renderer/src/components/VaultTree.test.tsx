import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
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
  generatingPaths: new Set<string>(),
  onSelect: noop,
  onMove: noop,
  onRename: noop,
  onDelete: noop,
  onSetStatus: noop,
  onDuplicate: noop,
  onReveal: noop,
  onExport: noop,
  onNewFolder: noop,
  onNewPlanInFolder: noop,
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

const clipboardWriteText = vi.fn().mockResolvedValue(undefined)

beforeEach(() => {
  localStorage.clear()
  clipboardWriteText.mockClear()
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: clipboardWriteText },
    configurable: true
  })
})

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

  it('clicking plan Delete opens the confirm dialog and does NOT call onDelete yet', async () => {
    const onDelete = vi.fn()
    render(<VaultTree {...base} onDelete={onDelete} />)
    fireEvent.contextMenu(screen.getByText('Loose').closest('[data-testid="plan-row"]')!)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(onDelete).not.toHaveBeenCalled()
  })

  it('confirming the plan delete dialog calls onDelete and closes the dialog', async () => {
    const onDelete = vi.fn()
    render(<VaultTree {...base} onDelete={onDelete} />)
    fireEvent.contextMenu(screen.getByText('Loose').closest('[data-testid="plan-row"]')!)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
    await screen.findByRole('dialog')
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onDelete).toHaveBeenCalledWith('/v/loose.md')
    expect(onDelete).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('cancelling the plan delete dialog does not call onDelete', async () => {
    const onDelete = vi.fn()
    render(<VaultTree {...base} onDelete={onDelete} />)
    fireEvent.contextMenu(screen.getByText('Loose').closest('[data-testid="plan-row"]')!)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
    await screen.findByRole('dialog')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onDelete).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('clicking folder Delete folder opens the confirm dialog and does NOT call onDeleteFolder yet', async () => {
    const onDeleteFolder = vi.fn()
    render(<VaultTree {...base} onDeleteFolder={onDeleteFolder} />)
    fireEvent.contextMenu(screen.getByText('Empty').closest('[data-testid="folder-group"]')!)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete folder' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(onDeleteFolder).not.toHaveBeenCalled()
  })

  it('confirming the folder delete dialog calls onDeleteFolder once', async () => {
    const onDeleteFolder = vi.fn()
    render(<VaultTree {...base} onDeleteFolder={onDeleteFolder} />)
    fireEvent.contextMenu(screen.getByText('Empty').closest('[data-testid="folder-group"]')!)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete folder' }))
    await screen.findByRole('dialog')
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onDeleteFolder).toHaveBeenCalledWith('Empty')
    expect(onDeleteFolder).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('cancelling the folder delete dialog does not call onDeleteFolder', async () => {
    const onDeleteFolder = vi.fn()
    render(<VaultTree {...base} onDeleteFolder={onDeleteFolder} />)
    fireEvent.contextMenu(screen.getByText('Empty').closest('[data-testid="folder-group"]')!)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete folder' }))
    await screen.findByRole('dialog')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onDeleteFolder).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('folder context menu has Copy path and Reveal in file manager items', () => {
    render(<VaultTree {...base} />)
    fireEvent.contextMenu(screen.getByText('Empty').closest('[data-testid="folder-group"]')!)
    expect(screen.getByRole('menuitem', { name: 'Copy path' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Reveal in file manager' })).toBeInTheDocument()
  })

  it('folder Copy path writes folder path to clipboard', async () => {
    render(<VaultTree {...base} />)
    fireEvent.contextMenu(screen.getByText('Empty').closest('[data-testid="folder-group"]')!)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Copy path' }))
    await waitFor(() => expect(clipboardWriteText).toHaveBeenCalledWith('Empty'))
  })

  it('folder Reveal in file manager calls onReveal with the folder path', () => {
    const onReveal = vi.fn()
    render(<VaultTree {...base} onReveal={onReveal} />)
    fireEvent.contextMenu(screen.getByText('Empty').closest('[data-testid="folder-group"]')!)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Reveal in file manager' }))
    expect(onReveal).toHaveBeenCalledWith('Empty')
  })

  it('moves a plan via the context menu submenu', async () => {
    const user = userEvent.setup()
    const onMove = vi.fn()
    render(<VaultTree {...base} onMove={onMove} />)
    fireEvent.contextMenu(screen.getByText('Loose').closest('[data-testid="plan-row"]')!)
    await user.hover(await screen.findByRole('menuitem', { name: 'Move to' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Portal' }))
    expect(onMove).toHaveBeenCalledWith('/v/loose.md', 'Portal')
  })

  it('sets a plan status via the status submenu', async () => {
    const user = userEvent.setup()
    const onSetStatus = vi.fn()
    render(<VaultTree {...base} onSetStatus={onSetStatus} />)
    fireEvent.contextMenu(screen.getByText('Loose').closest('[data-testid="plan-row"]')!)
    await user.hover(await screen.findByRole('menuitem', { name: 'Status' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Done' }))
    expect(onSetStatus).toHaveBeenCalledWith('/v/loose.md', 'done')
  })

  it('renders the file-action menu items in a plan row context menu', () => {
    render(<VaultTree {...base} />)
    fireEvent.contextMenu(screen.getByText('Loose').closest('[data-testid="plan-row"]')!)
    expect(screen.getByRole('menuitem', { name: 'Duplicate' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Copy path' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Reveal in file manager' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Export…' })).toBeInTheDocument()
  })

  it('duplicates a plan via the context menu', () => {
    const onDuplicate = vi.fn()
    render(<VaultTree {...base} onDuplicate={onDuplicate} />)
    fireEvent.contextMenu(screen.getByText('Loose').closest('[data-testid="plan-row"]')!)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Duplicate' }))
    expect(onDuplicate).toHaveBeenCalledWith('/v/loose.md')
  })

  it('reveals a plan in the file manager via the context menu', () => {
    const onReveal = vi.fn()
    render(<VaultTree {...base} onReveal={onReveal} />)
    fireEvent.contextMenu(screen.getByText('Loose').closest('[data-testid="plan-row"]')!)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Reveal in file manager' }))
    expect(onReveal).toHaveBeenCalledWith('/v/loose.md')
  })

  it('exports a plan via the context menu', () => {
    const onExport = vi.fn()
    render(<VaultTree {...base} onExport={onExport} />)
    fireEvent.contextMenu(screen.getByText('Loose').closest('[data-testid="plan-row"]')!)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Export…' }))
    expect(onExport).toHaveBeenCalledWith('/v/loose.md', 'Loose')
  })

  it('copies a plan path to the clipboard via the context menu', async () => {
    render(<VaultTree {...base} />)
    fireEvent.contextMenu(screen.getByText('Loose').closest('[data-testid="plan-row"]')!)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Copy path' }))
    await waitFor(() => expect(clipboardWriteText).toHaveBeenCalledWith('/v/loose.md'))
  })

  it('moves a plan via drag-and-drop onto a folder', () => {
    const onMove = vi.fn()
    render(<VaultTree {...base} onMove={onMove} />)
    const dt = dataTransfer()
    fireEvent.dragStart(screen.getByText('Loose').closest('[data-testid="plan-row"]')!, { dataTransfer: dt })
    fireEvent.drop(screen.getByText('Portal').closest('[data-testid="folder-row"]')!, { dataTransfer: dt })
    expect(onMove).toHaveBeenCalledWith('/v/loose.md', 'Portal')
  })

  it('preserves nested folder rendering, recursive counts, and nested collapse state', () => {
    render(
      <VaultTree {...base} entries={nestedEntries} folders={['Empty', 'Portal', 'Portal/API']} />
    )

    expect(screen.getByText('API')).toBeInTheDocument()
    expect(screen.getByText('Routes')).toBeInTheDocument()
    expect(
      screen.getByText('Portal').closest('[data-testid="folder-row"]')?.querySelector('[data-testid="folder-count"]')
    ).toHaveTextContent('2')

    fireEvent.click(screen.getByRole('button', { name: 'Toggle API' }))
    expect(screen.queryByText('Routes')).not.toBeInTheDocument()
    expect(localStorage.getItem('planfold.collapsedFolders')).toContain('Portal/API')
  })

  it('renders folder and file icons', () => {
    render(<VaultTree {...base} />)
    // file icon (Page) renders inside the plan row
    const planRow = screen.getByText('Loose').closest('[data-testid="plan-row"]')!
    expect(planRow.querySelector('svg')).toBeInTheDocument()
    // folder toggle carries chev + folder icon (two svgs)
    const folderToggle = screen.getByRole('button', { name: /Toggle Portal/ })
    expect(folderToggle.querySelectorAll('svg').length).toBe(2)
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

  it('calls onNewPlanInFolder with the folder path from the folder context menu', () => {
    const onNewPlanInFolder = vi.fn()
    render(<VaultTree {...base} onNewPlanInFolder={onNewPlanInFolder} />)
    fireEvent.contextMenu(screen.getByText('Empty').closest('[data-testid="folder-group"]')!)
    fireEvent.click(screen.getByRole('menuitem', { name: 'New plan in this folder' }))
    expect(onNewPlanInFolder).toHaveBeenCalledWith('Empty')
  })

  it('renames a plan inline without dropping row chrome', () => {
    const onRename = vi.fn()
    const { container } = render(<VaultTree {...base} onRename={onRename} />)
    fireEvent.contextMenu(screen.getByText('Loose').closest('[data-testid="plan-row"]')!)
    const renameItem = screen.getByRole('menuitem', { name: 'Rename' })
    const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(() => {})
    fireEvent.click(renameItem)
    focusSpy.mockRestore()
    const input = screen.getByDisplayValue('Loose')
    expect(input).toBeInTheDocument()
    expect(container.querySelector('[data-testid="plan-row"] .rstat')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Actions for Loose/ })).toBeInTheDocument()
    fireEvent.change(input, { target: { value: 'Loose Renamed' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onRename).toHaveBeenCalledWith('/v/loose.md', 'Loose Renamed')
  })

  it('keeps the rename input focused when opened via the 3-dot actions button', async () => {
    // Regression: opening the menu through the 3-dot button focuses that button,
    // so Radix returns focus to it on close, blurring the rename input and firing
    // onBlur -> commitRename, which tears the rename down ("flashes for a ms").
    const onRename = vi.fn()
    const user = userEvent.setup()
    render(<VaultTree {...base} onRename={onRename} />)
    const actions = screen.getByRole('button', { name: /Actions for Loose/ })
    const actionsFocus = vi.spyOn(actions, 'focus')
    await user.click(actions)
    actionsFocus.mockClear()
    await user.click(screen.getByRole('menuitem', { name: 'Rename' }))
    const input = await screen.findByDisplayValue('Loose')
    // The menu must NOT return focus to the 3-dot button on close: doing so blurs
    // the freshly-mounted rename input, firing onBlur -> commitRename and tearing
    // the rename down before the user can type.
    expect(actionsFocus).not.toHaveBeenCalled()
    await waitFor(() => expect(input).toHaveFocus())
    expect(screen.getByDisplayValue('Loose')).toBeInTheDocument()
    expect(onRename).not.toHaveBeenCalled()
  })

  it('renames a folder inline while keeping children mounted', () => {
    const onRenameFolder = vi.fn()
    render(
      <VaultTree
        {...base}
        entries={nestedEntries}
        folders={['Empty', 'Portal', 'Portal/API']}
        onRenameFolder={onRenameFolder}
      />
    )
    fireEvent.contextMenu(screen.getByText('Portal').closest('[data-testid="folder-group"]')!)
    const renameItem = screen.getByRole('menuitem', { name: 'Rename folder' })
    const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(() => {})
    fireEvent.click(renameItem)
    focusSpy.mockRestore()
    expect(screen.getByText('Auth')).toBeInTheDocument()
    expect(
      screen
        .getByDisplayValue('Portal')
        .closest('[data-testid="folder-row"]')
        ?.querySelector('[data-testid="folder-count"]')
    ).toHaveTextContent('2')
    const input = screen.getByDisplayValue('Portal')
    fireEvent.change(input, { target: { value: 'New Portal' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onRenameFolder).toHaveBeenCalledWith('Portal', 'New Portal')
  })

  it('cancels a plan rename with Escape', () => {
    const onRename = vi.fn()
    render(<VaultTree {...base} onRename={onRename} />)
    fireEvent.contextMenu(screen.getByText('Loose').closest('[data-testid="plan-row"]')!)
    const renameItem = screen.getByRole('menuitem', { name: 'Rename' })
    const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(() => {})
    fireEvent.click(renameItem)
    focusSpy.mockRestore()
    const input = screen.getByDisplayValue('Loose')
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(onRename).not.toHaveBeenCalled()
  })

  it('shows the working star on the generating plan row and not on others', () => {
    render(<VaultTree {...base} generatingPaths={new Set(['/v/loose.md'])} />)
    const looseRow = screen.getByText('Loose').closest('[data-testid="plan-row"]')!
    const authRow = screen.getByText('Auth').closest('[data-testid="plan-row"]')!
    expect(looseRow.querySelector('[data-testid="generating-indicator"]')).toBeInTheDocument()
    expect(looseRow.querySelector('.rstat')).toBeNull()
    expect(authRow.querySelector('[data-testid="generating-indicator"]')).toBeNull()
    expect(authRow.querySelector('.rstat')).toBeInTheDocument()
  })
})
