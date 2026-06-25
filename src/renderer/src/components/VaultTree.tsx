import { useEffect, useState } from 'react'
import type { VaultEntry } from '@shared/ipc'

interface Props {
  entries: VaultEntry[]
  folders: string[]
  selectedPath: string | null
  onSelect: (path: string) => void
  onMove: (path: string, folder: string) => void
  onRename: (path: string, title: string) => void
  onDelete: (path: string) => void
  onNewFolder: (name: string) => void
  onRenameFolder: (folder: string, newName: string) => void
  onDeleteFolder: (folder: string) => void
}

type Menu = { kind: 'plan'; path: string; title: string; folder: string } | { kind: 'folder'; folder: string }
const COLLAPSE_KEY = 'planfold.collapsedFolders'

function loadCollapsed(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(COLLAPSE_KEY) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

export function VaultTree(props: Props): JSX.Element {
  const { entries, folders, selectedPath, onSelect, onMove, onRename, onDelete, onNewFolder, onRenameFolder, onDeleteFolder } = props
  const [menu, setMenu] = useState<{ x: number; y: number; target: Menu } | null>(null)
  const [renaming, setRenaming] = useState<Menu | null>(null)
  const [renameText, setRenameText] = useState('')
  const [newFolder, setNewFolder] = useState(false)
  const [newFolderText, setNewFolderText] = useState('')
  const [collapsed, setCollapsed] = useState<Set<string>>(loadCollapsed)

  useEffect(() => {
    localStorage.setItem(COLLAPSE_KEY, JSON.stringify([...collapsed]))
  }, [collapsed])

  useEffect(() => {
    if (!menu) return
    const close = (): void => setMenu(null)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [menu])

  const root = entries.filter((e) => e.folder === '')
  const byFolder = new Map<string, VaultEntry[]>()
  for (const e of entries) {
    if (!e.folder) continue
    const list = byFolder.get(e.folder) ?? []
    list.push(e)
    byFolder.set(e.folder, list)
  }

  const toggle = (folder: string): void =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(folder)) next.delete(folder)
      else next.add(folder)
      return next
    })

  const openMenu = (e: React.MouseEvent, target: Menu): void => {
    e.preventDefault()
    e.stopPropagation()
    setMenu({ x: e.clientX, y: e.clientY, target })
  }
  const allowDrop = (ev: React.DragEvent): void => ev.preventDefault()
  const dropTo = (folder: string) => (ev: React.DragEvent): void => {
    ev.preventDefault()
    const path = ev.dataTransfer.getData('text/plain')
    if (path) onMove(path, folder)
  }

  const commitRename = (): void => {
    if (renaming && renameText.trim()) {
      if (renaming.kind === 'plan') onRename(renaming.path, renameText.trim())
      else onRenameFolder(renaming.folder, renameText.trim())
    }
    setRenaming(null)
  }
  const startRename = (target: Menu): void => {
    setMenu(null)
    setRenaming(target)
    setRenameText(target.kind === 'plan' ? target.title : target.folder)
  }
  const commitNewFolder = (): void => {
    if (newFolderText.trim()) onNewFolder(newFolderText.trim())
    setNewFolder(false)
    setNewFolderText('')
  }

  const renderRow = (e: VaultEntry): JSX.Element => {
    if (renaming?.kind === 'plan' && renaming.path === e.path) {
      return (
        <div key={e.path} className="trow">
          <input
            className="rename-input"
            autoFocus
            value={renameText}
            onChange={(ev) => setRenameText(ev.target.value)}
            onBlur={commitRename}
            onKeyDown={(ev) => {
              if (ev.key === 'Enter') commitRename()
              if (ev.key === 'Escape') setRenaming(null)
            }}
          />
        </div>
      )
    }
    const target: Menu = { kind: 'plan', path: e.path, title: e.title, folder: e.folder }
    return (
      <div
        key={e.path}
        className={'trow' + (e.path === selectedPath ? ' on' : '')}
        draggable
        onDragStart={(ev) => ev.dataTransfer.setData('text/plain', e.path)}
        onContextMenu={(ev) => openMenu(ev, target)}
      >
        <button type="button" className="trow-main" onClick={() => onSelect(e.path)}>
          <span className="name">{e.title}</span>
          <span className={'rstat ' + e.status}>{e.status}</span>
        </button>
        <button type="button" className="trow-more" aria-label={`Actions for ${e.title}`} onClick={(ev) => openMenu(ev, target)}>
          ⋯
        </button>
      </div>
    )
  }

  return (
    <nav className="tree">
      <div className="tree-root" onDragOver={allowDrop} onDrop={dropTo('')}>
        {root.map(renderRow)}
      </div>

      {folders.map((folder) => {
        const items = byFolder.get(folder) ?? []
        const isCollapsed = collapsed.has(folder)
        if (renaming?.kind === 'folder' && renaming.folder === folder) {
          return (
            <input
              key={folder}
              className="rename-input folder-rename"
              autoFocus
              value={renameText}
              onChange={(ev) => setRenameText(ev.target.value)}
              onBlur={commitRename}
              onKeyDown={(ev) => {
                if (ev.key === 'Enter') commitRename()
                if (ev.key === 'Escape') setRenaming(null)
              }}
            />
          )
        }
        return (
          <div key={folder} className="folder-group">
            <div
              className="trow folder"
              onDragOver={allowDrop}
              onDrop={dropTo(folder)}
              onContextMenu={(ev) => openMenu(ev, { kind: 'folder', folder })}
            >
              <button type="button" className="folder-toggle" aria-label={`Toggle ${folder}`} onClick={() => toggle(folder)}>
                <span className={'chev' + (isCollapsed ? ' closed' : '')}>▾</span>
                <span className="name">{folder}</span>
              </button>
              <span className="folder-count">{items.length || ''}</span>
            </div>
            {!isCollapsed && <div className="children">{items.map(renderRow)}</div>}
          </div>
        )
      })}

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

      {menu && (
        <div className="ctxmenu" style={{ left: menu.x, top: menu.y }} role="menu" onMouseDown={(e) => e.stopPropagation()}>
          {menu.target.kind === 'plan' ? (
            <>
              <button type="button" onClick={() => startRename(menu.target)}>
                Rename
              </button>
              <div className="menu-sub">
                <span className="menu-sub-label">Move to</span>
                <button type="button" onClick={() => { onMove((menu.target as { path: string }).path, ''); setMenu(null) }}>
                  Root
                </button>
                {folders
                  .filter((f) => f !== (menu.target as { folder: string }).folder)
                  .map((f) => (
                    <button key={f} type="button" onClick={() => { onMove((menu.target as { path: string }).path, f); setMenu(null) }}>
                      {f}
                    </button>
                  ))}
              </div>
              <button type="button" className="menu-danger" onClick={() => { onDelete((menu.target as { path: string }).path); setMenu(null) }}>
                Delete
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => startRename(menu.target)}>
                Rename folder
              </button>
              <button type="button" className="menu-danger" onClick={() => { onDeleteFolder((menu.target as { folder: string }).folder); setMenu(null) }}>
                Delete folder
              </button>
            </>
          )}
        </div>
      )}
    </nav>
  )
}
