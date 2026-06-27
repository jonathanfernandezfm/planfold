import { memo, useEffect, useMemo, useRef, useState } from 'react'
import type { VaultEntry } from '@shared/ipc'
import {
  Button,
  Collapsible,
  CollapsibleContent,
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubPanel,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  TextField,
  cn,
  type TextFieldProps
} from '@ui'
import { Folder, Page, NavArrowRight, MoreHoriz, Plus, Check, Spark, Copy, PasteClipboard, Download, EditPencil, Trash, FolderPlus, PagePlus, ArrowRight, Label } from 'iconoir-react'

interface Props {
  entries: VaultEntry[]
  folders: string[]
  selectedPath: string | null
  /** Set of paths currently being drafted/edited. Drives the working star on each active row. */
  generatingPaths: ReadonlySet<string>
  onSelect: (path: string) => void
  onMove: (path: string, folder: string) => void
  onRename: (path: string, title: string) => void
  onDelete: (path: string) => void
  onSetStatus: (path: string, status: string) => void
  onDuplicate: (path: string) => void
  onReveal: (path: string) => void
  onExport: (path: string, title: string) => void
  onNewFolder: (name: string) => void
  onNewPlanInFolder: (folder: string) => void
  onRenameFolder: (folder: string, newName: string) => void
  onDeleteFolder: (folder: string) => void
}

interface FolderNode {
  name: string
  path: string
  children: FolderNode[]
  entries: VaultEntry[]
}

type Menu =
  | { kind: 'plan'; path: string; title: string; folder: string }
  | { kind: 'folder'; folder: string }

const COLLAPSE_KEY = 'planfold.collapsedFolders'
const STATUS_OPTIONS = [
  { value: 'todo', label: 'To do' },
  { value: 'doing', label: 'Doing' },
  { value: 'done', label: 'Done' }
] as const

function loadCollapsed(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(COLLAPSE_KEY) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

function buildFolderTree(
  folders: string[],
  entries: VaultEntry[]
): { roots: FolderNode[]; rootEntries: VaultEntry[] } {
  const nodeMap = new Map<string, FolderNode>()
  for (const folder of folders) {
    const parts = folder.split('/')
    nodeMap.set(folder, { name: parts[parts.length - 1], path: folder, children: [], entries: [] })
  }
  for (const entry of entries) {
    if (!entry.folder) continue
    nodeMap.get(entry.folder)?.entries.push(entry)
  }
  const roots: FolderNode[] = []
  for (const [path, node] of nodeMap) {
    const parts = path.split('/')
    if (parts.length === 1) {
      roots.push(node)
    } else {
      const parentPath = parts.slice(0, -1).join('/')
      const parent = nodeMap.get(parentPath)
      if (parent) parent.children.push(node)
      else roots.push(node)
    }
  }
  const sortNodes = (nodes: FolderNode[]): void => {
    nodes.sort((a, b) => a.name.localeCompare(b.name))
    nodes.forEach((n) => sortNodes(n.children))
  }
  sortNodes(roots)
  return { roots, rootEntries: entries.filter((e) => !e.folder) }
}

function AutoFocusInput(props: TextFieldProps): JSX.Element {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const raf = requestAnimationFrame(() => {
      el.focus()
      el.select()
    })
    return () => cancelAnimationFrame(raf)
  }, [])
  return <TextField ref={ref} {...props} />
}

export const VaultTree = memo(function VaultTree(props: Props): JSX.Element {
  const {
    entries,
    folders,
    selectedPath,
    generatingPaths,
    onSelect,
    onMove,
    onRename,
    onDelete,
    onSetStatus,
    onDuplicate,
    onReveal,
    onExport,
    onNewFolder,
    onNewPlanInFolder,
    onRenameFolder,
    onDeleteFolder
  } = props
  const [renaming, setRenaming] = useState<Menu | null>(null)
  const [renameText, setRenameText] = useState('')
  const [newFolder, setNewFolder] = useState(false)
  const [newFolderText, setNewFolderText] = useState('')
  const [newSubfolder, setNewSubfolder] = useState<string | null>(null)
  const [newSubfolderText, setNewSubfolderText] = useState('')
  const [collapsed, setCollapsed] = useState<Set<string>>(loadCollapsed)
  const [copiedPath, setCopiedPath] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<{ kind: 'plan' | 'folder'; path: string; title: string } | null>(null)

  useEffect(() => {
    localStorage.setItem(COLLAPSE_KEY, JSON.stringify([...collapsed]))
  }, [collapsed])

  const { tree, counts } = useMemo(() => {
    const { roots, rootEntries } = buildFolderTree(folders, entries)
    const folderCounts = new Map<string, number>()
    const walk = (n: FolderNode): number => {
      const total = n.entries.length + n.children.reduce((s, c) => s + walk(c), 0)
      folderCounts.set(n.path, total)
      return total
    }
    roots.forEach(walk)
    return { tree: { roots, rootEntries }, counts: folderCounts }
  }, [folders, entries])

  const toggle = (folder: string): void =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(folder)) next.delete(folder)
      else next.add(folder)
      return next
    })

  const allowDrop = (ev: React.DragEvent): void => ev.preventDefault()
  const dropTo =
    (folder: string) =>
    (ev: React.DragEvent): void => {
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
    setRenaming(target)
    const text =
      target.kind === 'plan' ? target.title : (target.folder.split('/').pop() ?? target.folder)
    setRenameText(text)
  }
  const commitNewFolder = (): void => {
    if (newFolderText.trim()) onNewFolder(newFolderText.trim())
    setNewFolder(false)
    setNewFolderText('')
  }
  const commitNewSubfolder = (): void => {
    if (newSubfolder && newSubfolderText.trim())
      onNewFolder(`${newSubfolder}/${newSubfolderText.trim()}`)
    setNewSubfolder(null)
    setNewSubfolderText('')
  }

  const copyPath = async (path: string): Promise<void> => {
    await navigator.clipboard.writeText(path)
    setCopiedPath(path)
    window.setTimeout(() => setCopiedPath(null), 1200)
  }

  const renderRow = (e: VaultEntry): JSX.Element => {
    const target: Menu = { kind: 'plan', path: e.path, title: e.title, folder: e.folder }
    const renamingThis = renaming?.kind === 'plan' && renaming.path === e.path
    let moveHandled = false
    const movePlan = (folder: string): void => {
      if (moveHandled) return
      moveHandled = true
      onMove(e.path, folder)
      window.setTimeout(() => {
        moveHandled = false
      }, 0)
    }
    let statusHandled = false
    const setStatusAction = (status: string): void => {
      if (statusHandled) return
      statusHandled = true
      onSetStatus(e.path, status)
      window.setTimeout(() => {
        statusHandled = false
      }, 0)
    }
    return (
      <ContextMenu key={e.path}>
        <ContextMenuTrigger asChild>
          <div
            data-testid="plan-row"
            role={renamingThis ? undefined : 'button'}
            tabIndex={renamingThis ? undefined : 0}
            onClick={renamingThis ? undefined : () => onSelect(e.path)}
            onKeyDown={
              renamingThis
                ? undefined
                : (ev) => {
                    if (ev.key === 'Enter' || ev.key === ' ') onSelect(e.path)
                  }
            }
            className={cn(
              'group relative flex w-full items-center gap-[7px] rounded-lg border-none bg-transparent px-2 py-1.5 text-left font-ui text-[13px] text-ink transition-colors duration-100 hover:bg-hover',
              renamingThis ? 'cursor-default' : 'cursor-pointer',
              e.path === selectedPath && 'bg-accent-soft'
            )}
            draggable={!renamingThis}
            onDragStart={(ev) => {
              if (!renamingThis) ev.dataTransfer.setData('text/plain', e.path)
            }}
            onContextMenu={(ev) => ev.stopPropagation()}
          >
            {renamingThis ? (
              <div className="flex min-w-0 flex-1 items-center gap-[7px]">
                <Page
                  className="shrink-0 text-ink-soft opacity-85 group-hover:opacity-100"
                  width={15}
                  height={15}
                  aria-hidden
                />
                <AutoFocusInput
                  className="w-auto min-w-0 flex-1 rounded-[5px] border border-transparent bg-transparent px-1 py-0 font-ui text-[13px] text-ink focus:border-accent focus:bg-card focus-visible:rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  value={renameText}
                  onChange={(ev) => setRenameText(ev.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(ev) => {
                    if (ev.key === 'Enter') commitRename()
                    if (ev.key === 'Escape') setRenaming(null)
                  }}
                />
              </div>
            ) : (
              <div className="flex min-w-0 flex-1 items-center gap-[7px]">
                <Page
                  className="shrink-0 text-ink-soft opacity-85 group-hover:opacity-100"
                  width={15}
                  height={15}
                  aria-hidden
                />
                <span
                  className={cn('flex-1 truncate', e.path === selectedPath && 'font-medium text-accent')}
                >
                  {e.title}
                </span>
              </div>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-auto w-auto rounded-md border-none bg-transparent px-1 py-0 text-ink-soft opacity-0 transition-opacity duration-100 hover:bg-transparent hover:text-ink group-hover:opacity-100"
              aria-label={`Actions for ${e.title}`}
              onClick={(ev) => {
                ev.stopPropagation()
                ev.preventDefault()
                ev.currentTarget.dispatchEvent(
                  new MouseEvent('contextmenu', {
                    bubbles: true,
                    cancelable: true,
                    clientX: ev.clientX,
                    clientY: ev.clientY
                  })
                )
              }}
            >
              <MoreHoriz width={16} height={16} aria-hidden />
            </Button>
            {generatingPaths.has(e.path) ? (
              <span
                data-testid="generating-indicator"
                className="inline-flex shrink-0 items-center pr-0.5 text-accent animate-spark-twinkle"
                role="status"
                aria-label="Working"
                title="Working…"
              >
                <Spark width={14} height={14} aria-hidden />
              </span>
            ) : (
              <span className={'rstat ' + e.status} aria-label={e.status} />
            )}
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent onCloseAutoFocus={(ev) => ev.preventDefault()}>
          <ContextMenuItem onSelect={() => startRename(target)}>
            <span className="flex items-center gap-2">
              <EditPencil width={14} height={14} aria-hidden />
              Rename
            </span>
          </ContextMenuItem>
          <ContextMenuSub>
            <ContextMenuSubTrigger>
              <span className="flex items-center gap-2">
                <ArrowRight width={14} height={14} aria-hidden />
                Move to
              </span>
            </ContextMenuSubTrigger>
            <ContextMenuSubPanel>
              <ContextMenuItem onClick={() => movePlan('')} onSelect={() => movePlan('')}>
                Root
              </ContextMenuItem>
              {folders
                .filter((f) => f !== e.folder)
                .map((f) => (
                  <ContextMenuItem key={f} onClick={() => movePlan(f)} onSelect={() => movePlan(f)}>
                    {f}
                  </ContextMenuItem>
                ))}
            </ContextMenuSubPanel>
          </ContextMenuSub>
          <ContextMenuSub>
            <ContextMenuSubTrigger>
              <span className="flex items-center gap-2">
                <Label width={14} height={14} aria-hidden />
                Status
              </span>
            </ContextMenuSubTrigger>
            <ContextMenuSubPanel>
              {STATUS_OPTIONS.map((s) => (
                <ContextMenuItem
                  key={s.value}
                  onClick={() => setStatusAction(s.value)}
                  onSelect={() => setStatusAction(s.value)}
                >
                  <span className="flex items-center gap-2">
                    <span className={'rstat ' + s.value} aria-hidden />
                    {s.label}
                    {e.status === s.value && (
                      <Check width={12} height={12} aria-hidden className="opacity-60" />
                    )}
                  </span>
                </ContextMenuItem>
              ))}
            </ContextMenuSubPanel>
          </ContextMenuSub>
          <ContextMenuSeparator />
          <ContextMenuItem onSelect={() => onDuplicate(e.path)}>
            <span className="flex items-center gap-2">
              <Copy width={14} height={14} aria-hidden />
              Duplicate
            </span>
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => void copyPath(e.path)}>
            <span className="flex items-center gap-2">
              <PasteClipboard width={14} height={14} aria-hidden />
              {copiedPath === e.path ? 'Copied' : 'Copy path'}
            </span>
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => onReveal(e.path)}>
            <span className="flex items-center gap-2">
              <Folder width={14} height={14} aria-hidden />
              Reveal in file manager
            </span>
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => onExport(e.path, e.title)}>
            <span className="flex items-center gap-2">
              <Download width={14} height={14} aria-hidden />
              Export…
            </span>
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem danger onSelect={() => setPendingDelete({ kind: 'plan', path: e.path, title: e.title })}>
            <span className="flex items-center gap-2">
              <Trash width={14} height={14} aria-hidden />
              Delete
            </span>
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    )
  }

  const renderFolder = (node: FolderNode): JSX.Element => {
    const isCollapsed = collapsed.has(node.path)
    const hasContent = node.entries.length > 0 || node.children.length > 0
    const folderMenuTarget: Menu = { kind: 'folder', folder: node.path }
    const renamingThis = renaming?.kind === 'folder' && renaming.folder === node.path
    let folderActionHandled = false
    const runFolderAction = (action: () => void): void => {
      if (folderActionHandled) return
      folderActionHandled = true
      action()
      window.setTimeout(() => {
        folderActionHandled = false
      }, 0)
    }
    const startNewSubfolder = (): void => {
      setCollapsed((prev) => {
        const next = new Set(prev)
        next.delete(node.path)
        return next
      })
      setNewSubfolder(node.path)
    }

    return (
      <ContextMenu key={node.path}>
        <ContextMenuTrigger asChild>
          <div data-testid="folder-group" onContextMenu={(ev) => ev.stopPropagation()}>
            <Collapsible open={!isCollapsed} onOpenChange={() => toggle(node.path)}>
              <div
                data-testid="folder-row"
                role={renamingThis ? undefined : 'button'}
                tabIndex={renamingThis ? undefined : 0}
                aria-label={renamingThis ? undefined : `Toggle ${node.name}`}
                className={cn(
                  'group relative flex w-full items-center gap-[7px] rounded-lg border-none bg-transparent px-2 py-1.5 text-left font-ui text-[13px] font-semibold text-ink transition-colors duration-100 hover:bg-hover',
                  renamingThis ? 'cursor-default' : 'cursor-pointer'
                )}
                onClick={() => !renamingThis && toggle(node.path)}
                onKeyDown={(ev) => {
                  if (!renamingThis && (ev.key === 'Enter' || ev.key === ' ')) toggle(node.path)
                }}
                onDragOver={allowDrop}
                onDrop={dropTo(node.path)}
              >
                {renamingThis ? (
                  <div className="flex min-w-0 flex-1 items-center gap-[7px]">
                    <span
                      className={cn(
                        'inline-flex h-[14px] w-[14px] shrink-0 items-center justify-center text-ink-soft transition-transform duration-150',
                        isCollapsed ? 'rotate-0' : 'rotate-90'
                      )}
                    >
                      <NavArrowRight width={14} height={14} aria-hidden />
                    </span>
                    <Folder
                      className="shrink-0 text-accent opacity-90 group-hover:opacity-100"
                      width={15}
                      height={15}
                      aria-hidden
                    />
                    <AutoFocusInput
                      className="w-auto min-w-0 flex-1 rounded-[5px] border border-transparent bg-transparent px-1 py-0 font-ui text-[13px] text-ink focus:border-accent focus:bg-card"
                      value={renameText}
                      onChange={(ev) => setRenameText(ev.target.value)}
                      onBlur={commitRename}
                      onKeyDown={(ev) => {
                        if (ev.key === 'Enter') commitRename()
                        if (ev.key === 'Escape') setRenaming(null)
                      }}
                    />
                  </div>
                ) : (
                  <div className="flex min-w-0 flex-1 items-center gap-[7px]">
                    <span
                      className={cn(
                        'inline-flex h-[14px] w-[14px] shrink-0 items-center justify-center text-ink-soft transition-transform duration-150',
                        isCollapsed ? 'rotate-0' : 'rotate-90'
                      )}
                    >
                      <NavArrowRight width={14} height={14} aria-hidden />
                    </span>
                    <Folder
                      className="shrink-0 text-accent opacity-90 group-hover:opacity-100"
                      width={15}
                      height={15}
                      aria-hidden
                    />
                    <span className="flex-1 truncate">{node.name}</span>
                  </div>
                )}
                <span
                  data-testid="folder-count"
                  className="pr-1 font-light font-mono text-[10px] text-ink-soft"
                >
                  {(counts.get(node.path) ?? 0) || ''}
                </span>
              </div>
              {(hasContent || newSubfolder === node.path) && (
                <CollapsibleContent className="children relative ml-[15px] mt-0 overflow-hidden border-l border-line pl-[9px] data-[state=closed]:animate-tree-collapse data-[state=open]:animate-tree-expand">
                  {node.entries.map(renderRow)}
                  {node.children.map(renderFolder)}
                  {newSubfolder === node.path && (
                    <AutoFocusInput
                      className="focus-visible:rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      placeholder="Subfolder name"
                      value={newSubfolderText}
                      onChange={(e) => setNewSubfolderText(e.target.value)}
                      onBlur={commitNewSubfolder}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitNewSubfolder()
                        if (e.key === 'Escape') {
                          setNewSubfolder(null)
                          setNewSubfolderText('')
                        }
                      }}
                    />
                  )}
                </CollapsibleContent>
              )}
            </Collapsible>
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent onCloseAutoFocus={(ev) => ev.preventDefault()}>
          <ContextMenuItem
            onClick={() => runFolderAction(() => onNewPlanInFolder(node.path))}
            onSelect={() => runFolderAction(() => onNewPlanInFolder(node.path))}
          >
            <span className="flex items-center gap-2">
              <PagePlus width={14} height={14} aria-hidden />
              New plan in this folder
            </span>
          </ContextMenuItem>
          <ContextMenuItem
            onClick={() => runFolderAction(() => startRename(folderMenuTarget))}
            onSelect={() => runFolderAction(() => startRename(folderMenuTarget))}
          >
            <span className="flex items-center gap-2">
              <EditPencil width={14} height={14} aria-hidden />
              Rename folder
            </span>
          </ContextMenuItem>
          <ContextMenuItem
            onClick={() => runFolderAction(startNewSubfolder)}
            onSelect={() => runFolderAction(startNewSubfolder)}
          >
            <span className="flex items-center gap-2">
              <FolderPlus width={14} height={14} aria-hidden />
              New subfolder
            </span>
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem
            onClick={() => runFolderAction(() => void copyPath(node.path))}
            onSelect={() => runFolderAction(() => void copyPath(node.path))}
          >
            <span className="flex items-center gap-2">
              <PasteClipboard width={14} height={14} aria-hidden />
              {copiedPath === node.path ? 'Copied' : 'Copy path'}
            </span>
          </ContextMenuItem>
          <ContextMenuItem
            onClick={() => runFolderAction(() => onReveal(node.path))}
            onSelect={() => runFolderAction(() => onReveal(node.path))}
          >
            <span className="flex items-center gap-2">
              <Folder width={14} height={14} aria-hidden />
              Reveal in file manager
            </span>
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem
            danger
            onClick={() => runFolderAction(() => setPendingDelete({ kind: 'folder', path: node.path, title: node.name }))}
            onSelect={() => runFolderAction(() => setPendingDelete({ kind: 'folder', path: node.path, title: node.name }))}
          >
            <span className="flex items-center gap-2">
              <Trash width={14} height={14} aria-hidden />
              Delete folder
            </span>
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    )
  }

  const confirmDelete = (): void => {
    if (!pendingDelete) return
    if (pendingDelete.kind === 'plan') onDelete(pendingDelete.path)
    else onDeleteFolder(pendingDelete.path)
    setPendingDelete(null)
  }

  return (
    <nav className="flex flex-col gap-px py-2">
      <Dialog open={pendingDelete !== null} onOpenChange={(open) => { if (!open) setPendingDelete(null) }}>
        <DialogContent>
          <DialogTitle>
            {pendingDelete?.kind === 'folder' ? `Delete folder "${pendingDelete.title}"?` : `Delete "${pendingDelete?.title}"?`}
          </DialogTitle>
          <DialogDescription>
            {pendingDelete?.kind === 'folder'
              ? 'This will permanently delete the folder and all plans inside it. This cannot be undone.'
              : 'This will permanently delete the plan. This cannot be undone.'}
          </DialogDescription>
          <div className="mt-4 flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              className="rounded-lg border border-line bg-transparent px-3 py-1.5 font-ui text-[13px] text-ink hover:bg-hover"
              onClick={() => setPendingDelete(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              className="rounded-lg bg-red-600 px-3 py-1.5 font-ui text-[13px] text-white hover:bg-red-700"
              onClick={confirmDelete}
            >
              Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <div className="min-h-[6px]" onDragOver={allowDrop} onDrop={dropTo('')}>
        {tree.rootEntries.map(renderRow)}
      </div>

      {tree.roots.map(renderFolder)}

      {newFolder ? (
        <AutoFocusInput
          className="mb-0 ml-2 mr-2 mt-2.5 max-w-[calc(100%-16px)] text-xs focus-visible:rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          size={14}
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
        <Button
          type="button"
          variant="ghost"
          className="mx-2 mt-2.5 flex items-center gap-1.5 rounded-[7px] border-none bg-transparent px-2 py-[5px] text-left font-ui text-xs text-ink-soft hover:bg-hover hover:text-ink focus-visible:rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          aria-label="New folder"
          onClick={() => setNewFolder(true)}
        >
          <Plus width={14} height={14} aria-hidden />
          New folder
        </Button>
      )}
    </nav>
  )
})
