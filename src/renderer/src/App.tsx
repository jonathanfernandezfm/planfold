import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { VaultEntry } from '@shared/ipc'
import { parsePlan, serializePlan, withStatus } from '@shared/plan-format'
import { VaultTree } from './components/VaultTree'
import { PlanDocument } from './components/PlanDocument'
import { Composer, type ComposerConfig } from './components/Composer'
import { StreamingPlanView } from './components/StreamingPlanView'
import { WorkspaceHeader } from './components/WorkspaceHeader'
import { TitleBar } from './components/TitleBar'
import { useGeneration } from './streaming/useGeneration'
import {
  Button,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator
} from '@ui'
import {
  Plus,
  Settings,
  HelpCircle,
  ShortcutSquare,
  Book,
  ChatLines,
  ClockRotateRight,
  ArrowUpRight,
  SunLight,
  HalfMoon
} from 'iconoir-react'
import { APP_VERSION } from './version'
import { useTheme } from './theme/useTheme'
import { SettingsView } from './components/settings/SettingsView'
import { useSettings } from './settings/useSettings'
import { DEFAULT_MODEL } from './models'

function deriveTitle(task: string): string {
  const first = task.split('\n')[0].trim()
  return first ? first.slice(0, 60) : 'Untitled plan'
}
function loadRailWidth(): number {
  const v = Number(localStorage.getItem('planfold.railWidth'))
  return v >= 180 && v <= 480 ? v : 256
}

function buildScopedTask(instruction: string, focus: string): string {
  return [
    instruction,
    '',
    'Apply this change ONLY to the following excerpt from the plan. Leave the rest of the plan unchanged. Output the full updated plan.',
    '',
    '--- EXCERPT TO CHANGE ---',
    focus
  ].join('\n')
}

const IS_MAC =
  typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/i.test(navigator.platform)

export default function App(): JSX.Element {
  const [vaultDir, setVaultDir] = useState<string | null>(null)
  const [entries, setEntries] = useState<VaultEntry[]>([])
  const [folders, setFolders] = useState<string[]>([])
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [raw, setRaw] = useState('')
  const [generatingPath, setGeneratingPath] = useState<string | null>(null)
  const [reviseFallback, setReviseFallback] = useState('')
  const [streamModel, setStreamModel] = useState(DEFAULT_MODEL)
  const [railWidth, setRailWidth] = useState<number>(loadRailWidth)
  const [view, setView] = useState<'workspace' | 'settings'>('workspace')
  const { settings } = useSettings()
  const savingRef = useRef(false)
  const selectedPathRef = useRef<string | null>(selectedPath)
  useEffect(() => {
    selectedPathRef.current = selectedPath
  }, [selectedPath])
  const gen = useGeneration()
  const { cancel: genCancel } = gen
  const { theme, setTheme } = useTheme()

  useEffect(() => {
    window.planfold.setWindowControlsTheme(theme)
  }, [theme])

  const refresh = useCallback(async (): Promise<void> => {
    const [plans, fldrs] = await Promise.all([
      window.planfold.listPlans(),
      window.planfold.listFolders()
    ])
    setEntries(plans)
    setFolders(fldrs)
  }, [])

  const writeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingWritesRef = useRef<Map<string, string>>(new Map())
  const flushWrites = useCallback(async (): Promise<void> => {
    const pending = pendingWritesRef.current
    if (pending.size === 0) return
    const writes = [...pending.entries()]
    pendingWritesRef.current = new Map()
    await Promise.all(writes.map(([path, content]) => window.planfold.writePlan(path, content)))
    await refresh()
  }, [refresh])
  const scheduleWrite = useCallback(
    (path: string, content: string): void => {
      pendingWritesRef.current.set(path, content)
      if (writeTimerRef.current) clearTimeout(writeTimerRef.current)
      writeTimerRef.current = setTimeout(() => {
        writeTimerRef.current = null
        void flushWrites()
      }, 400)
    },
    [flushWrites]
  )
  // flush on unmount so navigating away / closing the window never loses the last edit
  useEffect(() => {
    return () => {
      if (writeTimerRef.current) {
        clearTimeout(writeTimerRef.current)
        writeTimerRef.current = null
        void flushWrites()
      }
    }
  }, [flushWrites])

  useEffect(() => {
    window.planfold.getVault().then(async (dir) => {
      setVaultDir(dir)
      if (dir) await refresh()
    })
  }, [refresh])

  // persist a finished generation to its owning path
  useEffect(() => {
    if (gen.status !== 'done' || !generatingPath || savingRef.current) return
    const target = generatingPath
    if (!gen.raw.trim()) {
      setGeneratingPath(null)
      setReviseFallback('')
      return
    }
    savingRef.current = true
    window.planfold
      .writePlan(target, gen.raw)
      .then(async () => {
        await refresh()
        if (selectedPathRef.current === target) setRaw(gen.raw)
        setGeneratingPath(null)
        setReviseFallback('')
        savingRef.current = false
      })
      .catch((err: unknown) => {
        // eslint-disable-next-line no-console
        console.error('[planfold] writePlan failed', err)
        setGeneratingPath(null)
        setReviseFallback('')
        savingRef.current = false
      })
  }, [gen.status, gen.raw, generatingPath, refresh])

  const selectedEntry = useMemo(
    () => (selectedPath ? (entries.find((e) => e.path === selectedPath) ?? null) : null),
    [entries, selectedPath]
  )

  const pickVault = async (): Promise<void> => {
    const dir = await window.planfold.pickVault()
    if (dir) {
      setVaultDir(dir)
      await refresh()
    }
  }

  const openPlan = useCallback(async (path: string): Promise<void> => {
    // background generation keeps running; we just change what is shown
    setSelectedPath(path)
    setRaw(await window.planfold.readPlan(path))
  }, [])
  const newPlan = (): void => setSelectedPath(null)

  const onChange = useCallback(
    (nextRaw: string): void => {
      const path = selectedPathRef.current
      if (!path) return
      setRaw(nextRaw)
      scheduleWrite(path, nextRaw)
    },
    [scheduleWrite]
  )

  const submitComposer = async (config: ComposerConfig): Promise<void> => {
    const contextDirs = config.contextDirs.length ? config.contextDirs : vaultDir ? [vaultDir] : []
    setStreamModel(config.model)
    if (selectedPath) {
      setReviseFallback(raw)
      setGeneratingPath(selectedPath)
      try {
        await gen.start({
          task: config.task,
          mode: 'revise',
          currentPlan: raw,
          model: config.model,
          effort: config.effort,
          contextDirs
        })
      } catch {
        setGeneratingPath(null)
        setReviseFallback('')
      }
    } else {
      const path = await window.planfold.createPlan(deriveTitle(config.task))
      await refresh()
      setSelectedPath(path)
      setReviseFallback('')
      setGeneratingPath(path)
      try {
        await gen.start({
          task: config.task,
          model: config.model,
          effort: config.effort,
          contextDirs
        })
      } catch {
        setGeneratingPath(null)
      }
    }
  }

  const stopGeneration = useCallback((): void => {
    genCancel()
    setGeneratingPath(null)
    setReviseFallback('')
  }, [genCancel])

  const askAi = async (instruction: string, focus: string): Promise<void> => {
    if (!selectedPath) return
    if (generatingPath !== null) return
    const trimmed = instruction.trim()
    if (!trimmed) return
    const contextDirs = settings.defaultContextDirs.length
      ? settings.defaultContextDirs
      : vaultDir
        ? [vaultDir]
        : []
    setStreamModel(settings.defaultModel)
    setReviseFallback(raw)
    setGeneratingPath(selectedPath)
    try {
      await gen.start({
        task: buildScopedTask(trimmed, focus),
        mode: 'revise',
        currentPlan: raw,
        model: settings.defaultModel,
        effort: settings.defaultEffort,
        contextDirs
      })
    } catch {
      setGeneratingPath(null)
      setReviseFallback('')
    }
  }

  const syncPaths = useCallback(
    (oldP: string, newP: string): void => {
      if (selectedPath === oldP) setSelectedPath(newP)
      if (generatingPath === oldP) setGeneratingPath(newP)
    },
    [selectedPath, generatingPath]
  )
  const onMove = useCallback(
    async (path: string, folder: string): Promise<void> => {
      const np = await window.planfold.movePlan(path, folder)
      await refresh()
      syncPaths(path, np)
    },
    [refresh, syncPaths]
  )
  const onRename = useCallback(
    async (path: string, title: string): Promise<void> => {
      const np = await window.planfold.renamePlan(path, title)
      await refresh()
      syncPaths(path, np)
      if (selectedPath === path) setRaw(await window.planfold.readPlan(np))
    },
    [refresh, syncPaths, selectedPath]
  )
  const onDelete = useCallback(
    async (path: string): Promise<void> => {
      if (generatingPath === path) stopGeneration()
      await window.planfold.deletePlan(path)
      await refresh()
      if (selectedPath === path) {
        setSelectedPath(null)
        setRaw('')
      }
    },
    [stopGeneration, refresh, selectedPath, generatingPath]
  )
  const onSetStatus = useCallback(
    async (path: string, status: string): Promise<void> => {
      const current = await window.planfold.readPlan(path)
      const next = serializePlan(withStatus(parsePlan(current), status))
      if (selectedPathRef.current === path) setRaw(next)
      scheduleWrite(path, next)
    },
    [scheduleWrite]
  )
  const onNewFolder = useCallback(
    async (name: string): Promise<void> => {
      await window.planfold.createFolder(name)
      await refresh()
    },
    [refresh]
  )
  const onRenameFolder = useCallback(
    async (folder: string, newName: string): Promise<void> => {
      await window.planfold.renameFolder(folder, newName)
      await refresh()
    },
    [refresh]
  )
  const onDeleteFolder = useCallback(
    async (folder: string): Promise<void> => {
      await window.planfold.deleteFolder(folder)
      await refresh()
    },
    [refresh]
  )

  const startResize = (e: React.MouseEvent): void => {
    e.preventDefault()
    const onMoveDoc = (ev: MouseEvent): void =>
      setRailWidth(Math.min(480, Math.max(180, ev.clientX)))
    const onUp = (): void => {
      document.removeEventListener('mousemove', onMoveDoc)
      document.removeEventListener('mouseup', onUp)
      setRailWidth((w) => {
        localStorage.setItem('planfold.railWidth', String(w))
        return w
      })
    }
    document.addEventListener('mousemove', onMoveDoc)
    document.addEventListener('mouseup', onUp)
  }

  if (!vaultDir) {
    return (
      <div className="shell">
        <TitleBar />
        <div className="empty">
          <Button variant="ghost" onClick={pickVault}>
            Choose a vault folder…
          </Button>
        </div>
      </div>
    )
  }

  const isStreaming = selectedPath !== null && selectedPath === generatingPath
  const composerMode: 'create' | 'revise' = selectedPath ? 'revise' : 'create'

  if (view === 'settings') {
    return (
      <div className="shell">
        <TitleBar />
        <SettingsView
          vaultDir={vaultDir}
          onChangeVault={pickVault}
          onBack={() => setView('workspace')}
        />
      </div>
    )
  }

  return (
    <div className={'shell' + (IS_MAC ? '' : ' inline-controls')}>
      {IS_MAC && <TitleBar />}
      <div className="app">
      <aside className="rail" style={{ width: railWidth }}>
        <div className="rail-body">
          <div className="brand">
            <span className="dot" /> Planfold
            <button
              className="theme-toggle"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label="Toggle theme"
              type="button"
            >
              {theme === 'dark' ? (
                <HalfMoon width={16} height={16} aria-hidden />
              ) : (
                <SunLight width={16} height={16} aria-hidden />
              )}
            </button>
          </div>
          <Button
            type="button"
            variant="ghost"
            className="newplan"
            aria-label="New plan"
            onClick={newPlan}
          >
            <Plus width={14} height={14} aria-hidden />
            New plan
          </Button>
          <VaultTree
            entries={entries}
            folders={folders}
            selectedPath={selectedPath}
            onSelect={openPlan}
            onMove={onMove}
            onRename={onRename}
            onDelete={onDelete}
            onSetStatus={onSetStatus}
            onNewFolder={onNewFolder}
            onRenameFolder={onRenameFolder}
            onDeleteFolder={onDeleteFolder}
          />
        </div>
        <div className="rail-footer">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="rail-foot-btn"
            aria-label="Settings"
            title="Settings"
            onClick={() => setView('settings')}
          >
            <Settings width={16} height={16} aria-hidden />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="rail-foot-btn"
                aria-label="Help"
                title="Help"
              >
                <HelpCircle width={16} height={16} aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" sideOffset={6}>
              <DropdownMenuItem className="flex items-center gap-2">
                <ShortcutSquare width={14} height={14} aria-hidden />
                Keyboard shortcuts
              </DropdownMenuItem>
              <DropdownMenuItem className="flex items-center gap-2">
                <Book width={14} height={14} aria-hidden />
                Documentation
                <ArrowUpRight width={14} height={14} aria-hidden />
              </DropdownMenuItem>
              <DropdownMenuItem className="flex items-center gap-2">
                <ClockRotateRight width={14} height={14} aria-hidden />
                Changelog
                <ArrowUpRight width={14} height={14} aria-hidden />
              </DropdownMenuItem>
              <DropdownMenuItem className="flex items-center gap-2">
                <ChatLines width={14} height={14} aria-hidden />
                Feedback
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <div className="px-2.5 pt-1 text-[11px] text-[var(--ink-soft)]">
                Planfold v{APP_VERSION}
              </div>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>
      <div
        className="rail-resizer"
        role="separator"
        aria-orientation="vertical"
        onMouseDown={startResize}
      />
      <main className="stage">
        {selectedEntry ? (
          <WorkspaceHeader entry={selectedEntry} raw={raw} onSetStatus={onSetStatus} />
        ) : (
          <div className="topbar topbar-empty" />
        )}
        <div className="stage-scroll">
          {isStreaming ? (
            <StreamingPlanView
              raw={gen.raw}
              fallback={reviseFallback}
              activities={gen.activities}
              thinking={gen.thinking}
              status={gen.status}
              model={`${streamModel} · local`}
              onCancel={stopGeneration}
            />
          ) : selectedPath ? (
            <PlanDocument raw={raw} onChange={onChange} onAskAi={askAi} />
          ) : (
            <div className="welcome">Describe a task below to start a new plan.</div>
          )}
        </div>
        <Composer mode={composerMode} busy={generatingPath !== null} onSubmit={submitComposer} />
      </main>
      </div>
    </div>
  )
}
