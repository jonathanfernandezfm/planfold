import { useState } from 'react'
import type { VaultEntry } from '@shared/ipc'

interface Props {
  entries: VaultEntry[]
  selectedPath: string | null
  folders: string[]
  onSelect: (path: string) => void
  onMove: (path: string, folder: string) => void
  onRename: (path: string, title: string) => void
  onDelete: (path: string) => void
  onNewFolder: (name: string) => void
}

export function VaultTree(props: Props): JSX.Element {
  const { entries, selectedPath, folders, onSelect, onMove, onRename, onDelete, onNewFolder } = props
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [renameText, setRenameText] = useState('')
  const [newFolder, setNewFolder] = useState(false)
  const [newFolderText, setNewFolderText] = useState('')

  const root = entries.filter((e) => e.folder === '')
  const grouped = new Map<string, VaultEntry[]>()
  for (const e of entries) {
    if (!e.folder) continue
    const list = grouped.get(e.folder) ?? []
    list.push(e)
    grouped.set(e.folder, list)
  }

  const allowDrop = (ev: React.DragEvent): void => ev.preventDefault()
  const dropTo = (folder: string) => (ev: React.DragEvent): void => {
    ev.preventDefault()
    const path = ev.dataTransfer.getData('text/plain')
    if (path) onMove(path, folder)
  }

  const commitRename = (path: string): void => {
    if (renameText.trim()) onRename(path, renameText.trim())
    setRenaming(null)
  }
  const commitNewFolder = (): void => {
    if (newFolderText.trim()) onNewFolder(newFolderText.trim())
    setNewFolder(false)
    setNewFolderText('')
  }

  const renderRow = (e: VaultEntry): JSX.Element => {
    if (renaming === e.path) {
      return (
        <div key={e.path} className="trow">
          <input
            className="rename-input"
            autoFocus
            value={renameText}
            onChange={(ev) => setRenameText(ev.target.value)}
            onBlur={() => commitRename(e.path)}
            onKeyDown={(ev) => {
              if (ev.key === 'Enter') commitRename(e.path)
              if (ev.key === 'Escape') setRenaming(null)
            }}
          />
        </div>
      )
    }
    return (
      <div
        key={e.path}
        className={'trow' + (e.path === selectedPath ? ' on' : '')}
        draggable
        onDragStart={(ev) => ev.dataTransfer.setData('text/plain', e.path)}
      >
        <button type="button" className="trow-main" onClick={() => onSelect(e.path)}>
          <span className="name">{e.title}</span>
          <span className={'rstat ' + e.status}>{e.status}</span>
        </button>
        <button
          type="button"
          className="trow-more"
          aria-label={`Actions for ${e.title}`}
          onClick={() => setMenuFor(menuFor === e.path ? null : e.path)}
        >
          ⋯
        </button>
        {menuFor === e.path && (
          <div className="menu" role="menu">
            <button
              type="button"
              onClick={() => {
                setMenuFor(null)
                setRenaming(e.path)
                setRenameText(e.title)
              }}
            >
              Rename
            </button>
            <div className="menu-sub">
              <span className="menu-sub-label">Move to</span>
              <button
                type="button"
                onClick={() => {
                  setMenuFor(null)
                  onMove(e.path, '')
                }}
              >
                Root
              </button>
              {folders
                .filter((f) => f !== e.folder)
                .map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => {
                      setMenuFor(null)
                      onMove(e.path, f)
                    }}
                  >
                    {f}
                  </button>
                ))}
            </div>
            <button
              type="button"
              className="menu-danger"
              onClick={() => {
                setMenuFor(null)
                onDelete(e.path)
              }}
            >
              Delete
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <nav className="tree">
      <div className="tree-root" onDragOver={allowDrop} onDrop={dropTo('')}>
        {root.map(renderRow)}
      </div>
      {[...grouped.entries()].map(([folder, items]) => (
        <div key={folder}>
          <div className="trow folder" onDragOver={allowDrop} onDrop={dropTo(folder)}>
            <span className="name">{folder}</span>
          </div>
          <div className="children">{items.map(renderRow)}</div>
        </div>
      ))}
      {newFolder ? (
        <input
          className="rename-input"
          autoFocus
          placeholder="Folder name"
          value={newFolderText}
          onChange={(e) => setNewFolderText(e.target.value)}
          onBlur={commitNewFolder}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitNewFolder()
            if (e.key === 'Escape') setNewFolder(false)
          }}
        />
      ) : (
        <button type="button" className="newfolder" onClick={() => setNewFolder(true)}>
          + New folder
        </button>
      )}
    </nav>
  )
}
