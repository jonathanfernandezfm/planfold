import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { VaultEntry } from '@shared/ipc'
import type { Effort } from '@shared/agent'
import { parsePlan, serializePlan, withStatus, resolveEdit } from '@shared/plan-format'
import { VaultTree } from './components/VaultTree'
import { PlanDocument } from './components/PlanDocument'
import { Composer, type ComposerConfig, type ComposerHandle } from './components/Composer'
import { StreamingPlanView } from './components/StreamingPlanView'
import { RunStatusBar } from './components/RunStatusBar'
import { InlineActivity } from './components/InlineActivity'
import { WorkspaceHeader } from './components/WorkspaceHeader'
import { TitleBar } from './components/TitleBar'
import { generationStore } from './streaming/generationStore'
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
import { SettingsView, type SectionId } from './components/settings/SettingsView'
import { Avatar } from './components/Avatar'
import { useSettings, type RepoRef } from './settings/useSettings'
import { pickBackendId } from './models'
import { useBackendStatus } from './status/useBackendStatus'
import { useKeyboardShortcuts } from './shortcuts/useKeyboardShortcuts'
import { KeyboardShortcutsDialog } from './components/KeyboardShortcutsDialog'
import { ChangelogDialog } from './components/ChangelogDialog'
import { FeedbackDialog } from './components/FeedbackDialog'
import { QuickOpen } from './components/QuickOpen'
import { cn } from './ui/lib/cn'
import { useRemoteConfig } from './config/useRemoteConfig'
import { NotificationsButton } from './config/NotificationsButton'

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

function applyReposMeta(raw: string, repos: RepoRef[]): string {
  try {
    const doc = parsePlan(raw)
    if (repos.length) {
      doc.meta.repos = repos.map((r) => (r.branch ? `${r.alias}@${r.branch}` : r.alias)).join(', ')
    } else {
      delete doc.meta.repos
    }
    return serializePlan(doc)
  } catch {
    return raw
  }
}

function hasReposMeta(raw: string): boolean {
  try {
    return parsePlan(raw).meta.repos != null
  } catch {
    return false
  }
}

const IS_MAC =
  typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/i.test(navigator.platform)

export default function App(): JSX.Element {
  const [vaultDir, setVaultDir] = useState<string | null>(null)
  const [entries, setEntries] = useState<VaultEntry[]>([])
  const [folders, setFolders] = useState<string[]>([])
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [raw, setRaw] = useState('')
  /** Per-path fallback content shown while an edit/revise run is in flight. */
  const [reviseFallbacks, setReviseFallbacks] = useState<Map<string, string>>(new Map())
  /** Per-path generation mode (create/revise/edit), for display in RunStatusBar. */
  const [genModes, setGenModes] = useState<Map<string, 'create' | 'revise' | 'edit'>>(new Map())
  const [lastGeneratedPath, setLastGeneratedPath] = useState<string | null>(null)
  /** Per-path stream model label (shown in RunStatusBar). */
  const [streamModels, setStreamModels] = useState<Map<string, string>>(new Map())
  const [railWidth, setRailWidth] = useState<number>(loadRailWidth)
  const [view, setView] = useState<'workspace' | 'settings'>('workspace')
  const [settingsSection, setSettingsSection] = useState<SectionId>('general')
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [quickOpen, setQuickOpen] = useState(false)
  const [changelogOpen, setChangelogOpen] = useState(false)
  const [feedbackOpen, setFeedbackOpen] = useState(false)

  /** Open exactly one exclusive modal dialog, closing all others in the set. */
  type ModalName = 'quick' | 'shortcuts' | 'changelog'
  const openModal = useCallback((name: ModalName) => {
    setShortcutsOpen(name === 'shortcuts')
    setQuickOpen(name === 'quick')
    setChangelogOpen(name === 'changelog')
  }, [])

  const composerRef = useRef<ComposerHandle>(null)
  const { settings } = useSettings()
  /** Paths currently being saved (prevents double-saves per path). */
  const savingPathsRef = useRef(new Set<string>())
  /** Per-path pending-edit state for the edit→SEARCH/REPLACE→fallback-revise flow. */
  const pendingEditsRef = useRef<Map<string, {
    base: string
    instruction: string
    focus?: string
    scope: 'document' | 'section' | 'selection'
    model: string
    effort: Effort
    contextDirs: string[]
    backendId?: string
  }>>(new Map())
  const selectedPathRef = useRef<string | null>(selectedPath)
  useEffect(() => {
    selectedPathRef.current = selectedPath
  }, [selectedPath])
  // Multi-run generation store (concurrent runs keyed by plan path).
  const slots = useSyncExternalStore(
    generationStore.subscribe,
    generationStore.getSlots,
    generationStore.getSlots
  )
  // Stable ref for the slots Map so callbacks don't need `slots` as a dependency
  // (avoids VaultTree re-rendering on every streaming token via changed callback refs).
  const slotsRef = useRef(slots)
  useEffect(() => {
    slotsRef.current = slots
  })
  // Repositories attached to in-flight runs, recorded into the plan's
  // frontmatter on save. Keyed by plan path; cleared after write.
  const attachedReposRef = useRef<Map<string, RepoRef[]>>(new Map())
  const { theme, setTheme } = useTheme()
  const { statuses, refresh: refreshStatuses } = useBackendStatus()
  const { announcement } = useRemoteConfig()

  useEffect(() => {
    void refreshStatuses()
  }, [refreshStatuses])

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

  // Auto-refresh when the vault directory changes externally (files added/removed/renamed)
  useEffect(() => {
    const off = window.planfold.onVaultChanged(() => {
      void refresh()
    })
    return off
  }, [refresh])

  // persist a finished generation to its owning path
  useEffect(() => {
    for (const [slotPath, slot] of slots) {
      if (slot.status !== 'done') continue
      if (savingPathsRef.current.has(slotPath)) continue

      const pe = pendingEditsRef.current.get(slotPath)
      if (pe) {
        pendingEditsRef.current.delete(slotPath)
        const outcome = resolveEdit(pe.base, slot.raw)
        if (outcome.ok) {
          const attached = attachedReposRef.current.get(slotPath)
          const toWrite = attached ? applyReposMeta(outcome.result, attached) : outcome.result
          if (attached) attachedReposRef.current.delete(slotPath)
          savingPathsRef.current.add(slotPath)
          window.planfold
            .writePlan(slotPath, toWrite)
            .then(async () => {
              await refresh()
              if (selectedPathRef.current === slotPath) setRaw(toWrite)
              setReviseFallbacks((m) => { const n = new Map(m); n.delete(slotPath); return n })
              generationStore.clearSlot(slotPath)
              savingPathsRef.current.delete(slotPath)
            })
            .catch(() => {
              setReviseFallbacks((m) => { const n = new Map(m); n.delete(slotPath); return n })
              generationStore.clearSlot(slotPath)
              savingPathsRef.current.delete(slotPath)
            })
        } else {
          // Edit anchors not found: fall back to a full revise run.
          setGenModes((m) => { const n = new Map(m); n.set(slotPath, 'revise'); return n })
          const task = pe.focus ? buildScopedTask(pe.instruction, pe.focus) : pe.instruction
          void generationStore
            .startRun(slotPath, {
              task,
              mode: 'revise',
              currentPlan: pe.base,
              model: pe.model,
              effort: pe.effort,
              contextDirs: pe.contextDirs,
              backendId: pe.backendId,
              customInstructions: settings.reviseInstructions,
              ...backendRunOpts(pe.backendId)
            })
            .catch(() => {
              attachedReposRef.current.delete(slotPath)
              setReviseFallbacks((m) => { const n = new Map(m); n.delete(slotPath); return n })
              generationStore.clearSlot(slotPath)
            })
        }
        continue
      }

      const raw = slot.raw
      if (!raw.trim()) {
        generationStore.clearSlot(slotPath)
        setReviseFallbacks((m) => { const n = new Map(m); n.delete(slotPath); return n })
        continue
      }

      let toWrite = raw
      const attached = attachedReposRef.current.get(slotPath)
      if (attached) {
        toWrite = applyReposMeta(raw, attached)
        attachedReposRef.current.delete(slotPath)
      }

      savingPathsRef.current.add(slotPath)
      window.planfold
        .writePlan(slotPath, toWrite)
        .then(async () => {
          await refresh()
          if (selectedPathRef.current === slotPath) setRaw(toWrite)
          setReviseFallbacks((m) => { const n = new Map(m); n.delete(slotPath); return n })
          setLastGeneratedPath(slotPath)
          generationStore.clearSlot(slotPath)
          savingPathsRef.current.delete(slotPath)
        })
        .catch((err: unknown) => {
           
          console.error('[planfold] writePlan failed', err)
          setReviseFallbacks((m) => { const n = new Map(m); n.delete(slotPath); return n })
          generationStore.clearSlot(slotPath)
          savingPathsRef.current.delete(slotPath)
        })
    }
  }, [slots, refresh])

  // Recover the workspace when a generation fails. Without this the UI stays in
  // its "Generating…" state (Composer disabled, streaming view shown) because the
  // persist effect above only reacts to 'done'. Clear the flags so editing resumes.
  useEffect(() => {
    for (const [slotPath, slot] of slots) {
      if (slot.status !== 'error') continue
      pendingEditsRef.current.delete(slotPath)
      attachedReposRef.current.delete(slotPath)
      savingPathsRef.current.delete(slotPath)
      setReviseFallbacks((m) => { const n = new Map(m); n.delete(slotPath); return n })
      generationStore.clearSlot(slotPath)
    }
  }, [slots])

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

  const backendFor = (model: string): string =>
    pickBackendId(model, settings.providers, statuses)

  const backendRunOpts = (
    backendId: string | undefined
  ): { extraArgs?: string[]; timeoutMs?: number } => {
    if (!backendId) return {}
    const cfg = settings.backendConfig[backendId]
    if (!cfg) return {}
    const parts = (cfg.extraArgs ?? '').split(/\s+/).filter(Boolean)
    const sec = typeof cfg.timeoutSec === 'number' && cfg.timeoutSec > 0 ? cfg.timeoutSec : undefined
    return {
      ...(parts.length ? { extraArgs: parts } : {}),
      ...(sec ? { timeoutMs: sec * 1000 } : {})
    }
  }

  const startEdit = async (
    path: string,
    instruction: string,
    scope: 'document' | 'section' | 'selection',
    focus: string | undefined,
    model: string,
    effort: Effort,
    contextDirs: string[],
    base: string
  ): Promise<void> => {
    pendingEditsRef.current.set(path, {
      base,
      instruction,
      focus,
      scope,
      model,
      effort,
      contextDirs,
      backendId: backendFor(model)
    })
    setStreamModels((m) => { const n = new Map(m); n.set(path, model); return n })
    setReviseFallbacks((m) => { const n = new Map(m); n.set(path, base); return n })
    setGenModes((m) => { const n = new Map(m); n.set(path, 'edit'); return n })
    setLastGeneratedPath(path)
    try {
      await generationStore.startRun(path, {
        task: instruction,
        mode: 'edit',
        currentPlan: base,
        editScope: scope,
        focus,
        model,
        effort,
        contextDirs,
        backendId: backendFor(model),
        customInstructions: settings.editInstructions,
        ...backendRunOpts(backendFor(model))
      })
    } catch {
      attachedReposRef.current.delete(path)
      pendingEditsRef.current.delete(path)
      setReviseFallbacks((m) => { const n = new Map(m); n.delete(path); return n })
    }
  }

  const submitComposer = async (config: ComposerConfig): Promise<void> => {
    const repoPaths = config.repos.map((r) => r.path).filter(Boolean)
    const contextDirs = repoPaths.length ? repoPaths : vaultDir ? [vaultDir] : []
    if (selectedPath) {
      if (config.repos.length || hasReposMeta(raw)) {
        attachedReposRef.current.set(selectedPath, config.repos)
      } else {
        attachedReposRef.current.delete(selectedPath)
      }
      await startEdit(
        selectedPath,
        config.task,
        'document',
        undefined,
        config.model,
        config.effort,
        contextDirs,
        raw
      )
    } else {
      const path = await window.planfold.createPlan(deriveTitle(config.task))
      if (config.repos.length) attachedReposRef.current.set(path, config.repos)
      await refresh()
      setSelectedPath(path)
      setStreamModels((m) => { const n = new Map(m); n.set(path, config.model); return n })
      setGenModes((m) => { const n = new Map(m); n.set(path, 'create'); return n })
      setLastGeneratedPath(path)
      try {
        await generationStore.startRun(path, {
          task: config.task,
          model: config.model,
          effort: config.effort,
          contextDirs,
          commands: settings.defaultCommands,
          backendId: backendFor(config.model),
          customInstructions: settings.createInstructions,
          ...backendRunOpts(backendFor(config.model))
        })
      } catch {
        generationStore.clearSlot(path)
        attachedReposRef.current.delete(path)
      }
    }
  }

  const stopGeneration = useCallback((path: string): void => {
    generationStore.cancelRun(path)
    attachedReposRef.current.delete(path)
    setReviseFallbacks((m) => { const n = new Map(m); n.delete(path); return n })
  }, [])

  const askAi = async (
    instruction: string,
    focus: string,
    scope: 'section' | 'selection'
  ): Promise<void> => {
    if (!selectedPath) return
    const currentSlot = slots.get(selectedPath)
    if (currentSlot?.status === 'drafting') return
    const trimmed = instruction.trim()
    if (!trimmed) return
    const contextDirs = settings.defaultContextDirs.length
      ? settings.defaultContextDirs
      : vaultDir
        ? [vaultDir]
        : []
    await startEdit(selectedPath, trimmed, scope, focus, settings.defaultModel, settings.defaultEffort, contextDirs, raw)
  }

  const syncPaths = useCallback(
    (oldP: string, newP: string): void => {
      if (selectedPath === oldP) setSelectedPath(newP)
      generationStore.renameSlot(oldP, newP)
      setReviseFallbacks((m) => {
        if (!m.has(oldP)) return m
        const n = new Map(m)
        n.set(newP, n.get(oldP)!)
        n.delete(oldP)
        return n
      })
      setGenModes((m) => {
        if (!m.has(oldP)) return m
        const n = new Map(m)
        n.set(newP, n.get(oldP)!)
        n.delete(oldP)
        return n
      })
      setStreamModels((m) => {
        if (!m.has(oldP)) return m
        const n = new Map(m)
        n.set(newP, n.get(oldP)!)
        n.delete(oldP)
        return n
      })
    },
    [selectedPath]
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
      if (slotsRef.current.get(path)?.status === 'drafting') stopGeneration(path)
      await window.planfold.deletePlan(path)
      await refresh()
      if (selectedPathRef.current === path) {
        setSelectedPath(null)
        setRaw('')
      }
    },
    [stopGeneration, refresh]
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
  const onNewPlanInFolder = useCallback(
    async (folder: string): Promise<void> => {
      const path = await window.planfold.createPlan('Untitled plan', folder)
      await refresh()
      await openPlan(path)
    },
    [refresh, openPlan]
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
  const onDuplicate = useCallback(
    async (path: string): Promise<void> => {
      const source = entries.find((e) => e.path === path)
      const title = source?.title ?? 'Plan'
      const rawContent = await window.planfold.readPlan(path)
      const np = await window.planfold.savePlan(`${title} copy`, rawContent)
      await refresh()
      await openPlan(np)
    },
    [entries, refresh, openPlan]
  )
  const onReveal = useCallback(
    async (path: string): Promise<void> => {
      await window.planfold.revealInFolder(path)
    },
    []
  )
  const onExport = useCallback(
    async (path: string, title: string): Promise<void> => {
      const rawContent = await window.planfold.readPlan(path)
      await window.planfold.exportPlan(title, rawContent)
    },
    []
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

  useKeyboardShortcuts({
    'new-plan': newPlan,
    'focus-composer': () => composerRef.current?.focus(),
    'open-settings': () => setView('settings'),
    'quick-open': () => openModal('quick'),
    'show-shortcuts': () => openModal('shortcuts'),
    'toggle-theme': () => setTheme(theme === 'dark' ? 'light' : 'dark')
  })

  // Slot for the currently-viewed plan (drives streaming view + per-view composer busy flag).
  const currentSlot = selectedPath ? (slots.get(selectedPath) ?? null) : null
  const isStreaming = currentSlot?.status === 'drafting'
  const composerMode: 'create' | 'revise' = selectedPath ? 'revise' : 'create'

  // Seed the composer from the open plan's meta.repos, matched against configured repos by alias.
  const composerInitialRepos = useMemo<RepoRef[]>(() => {
    if (!selectedPath) return []
    let value: unknown
    try {
      value = parsePlan(raw).meta.repos
    } catch {
      return []
    }
    const entries: string[] = Array.isArray(value)
      ? value.filter((x): x is string => typeof x === 'string' && x.length > 0)
      : typeof value === 'string' && value.trim()
        ? value.split(',').map((s) => s.trim()).filter(Boolean)
        : []
    return entries.map((entry) => {
      const at = entry.lastIndexOf('@')
      const alias = at > 0 ? entry.slice(0, at) : entry
      const branch = at > 0 ? entry.slice(at + 1) : null
      const match = settings.repositories.find((repo) => repo.alias === alias)
      return match
        ? { ...match, branch: branch ?? match.branch }
        : { id: `stored:${alias}`, path: '', alias, branch }
    })
  }, [selectedPath, raw, settings.repositories])

  // Set of all paths actively generating (drives VaultTree spinner on each row).
  // Stabilized: only creates a new Set reference when membership changes, so VaultTree
  // (a memo'd component) does not re-render on every streaming token.
  const generatingPathsRef = useRef<ReadonlySet<string>>(new Set())
  const generatingPaths = useMemo(() => {
    const prev = generatingPathsRef.current
    const next = new Set<string>()
    for (const [path, slot] of slots) {
      if (slot.status === 'drafting') next.add(path)
    }
    // Reuse the previous reference if the set contents are identical.
    if (prev.size === next.size && [...next].every((p) => prev.has(p))) {
      return prev
    }
    generatingPathsRef.current = next
    return next
  }, [slots])

  if (!vaultDir) {
    return (
      <div className="flex h-screen flex-col overflow-hidden">
        <TitleBar />
        <div className="flex min-h-0 flex-1 items-center justify-center text-ink-soft">
          <Button variant="ghost" onClick={pickVault}>
            Choose a vault folder…
          </Button>
        </div>
      </div>
    )
  }

  if (view === 'settings') {
    return (
      <div
        className={cn('flex h-screen flex-col overflow-hidden', !IS_MAC && 'inline-controls')}
      >
        {IS_MAC && <TitleBar />}
        <SettingsView
          vaultDir={vaultDir}
          onChangeVault={pickVault}
          onBack={() => { setView('workspace'); setSettingsSection('general') }}
          initialSection={settingsSection}
        />
      </div>
    )
  }

  return (
    <div className={cn('flex h-screen flex-col overflow-hidden', !IS_MAC && 'inline-controls')}>
      {IS_MAC && <TitleBar />}
      <div className="flex min-h-0 flex-1 overflow-hidden">
      <aside
        className="flex shrink-0 flex-col overflow-hidden border-r border-line bg-rail px-2.5 py-3.5"
        style={{ width: railWidth }}
      >
        <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
          <div className="brand mx-1.5 mb-3.5 mt-1 flex items-center gap-2 text-[13.5px] font-semibold">
            <span className="block h-[9px] w-[9px] rounded-[3px] bg-accent" /> Planfold
            <button
              className="theme-toggle ml-auto inline-flex cursor-pointer items-center border-none bg-transparent py-0.5 text-ink-soft hover:text-ink"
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
            className="mx-1.5 mt-2 flex w-[calc(100%-12px)] items-center gap-2 rounded-[9px] border border-dashed border-line bg-transparent px-2.5 py-2 font-ui text-[12.5px] font-medium text-ink-soft transition-colors hover:border-ink-soft hover:bg-hover hover:text-ink"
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
            generatingPaths={generatingPaths}
            onSelect={openPlan}
            onMove={onMove}
            onRename={onRename}
            onDelete={onDelete}
            onSetStatus={onSetStatus}
            onDuplicate={onDuplicate}
            onReveal={onReveal}
            onExport={onExport}
            onNewFolder={onNewFolder}
            onNewPlanInFolder={onNewPlanInFolder}
            onRenameFolder={onRenameFolder}
            onDeleteFolder={onDeleteFolder}
          />
        </div>
        <div className="mt-1.5 flex shrink-0 items-center gap-1 border-t border-line px-1 pb-0.5 pt-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-[30px] w-[30px] rounded-lg text-ink-soft hover:bg-hover hover:text-ink"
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
                className="h-[30px] w-[30px] rounded-lg text-ink-soft hover:bg-hover hover:text-ink data-[state=open]:bg-hover data-[state=open]:text-ink"
                aria-label="Help"
                title="Help"
              >
                <HelpCircle width={16} height={16} aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" sideOffset={6}>
              <DropdownMenuItem
                className="flex items-center gap-2"
                onSelect={() => openModal('shortcuts')}
              >
                <ShortcutSquare width={14} height={14} aria-hidden />
                Keyboard shortcuts
              </DropdownMenuItem>
              <DropdownMenuItem className="flex items-center gap-2">
                <Book width={14} height={14} aria-hidden />
                Documentation
                <ArrowUpRight width={14} height={14} aria-hidden />
              </DropdownMenuItem>
              <DropdownMenuItem
                className="flex items-center gap-2"
                onSelect={() => openModal('changelog')}
              >
                <ClockRotateRight width={14} height={14} aria-hidden />
                Changelog
              </DropdownMenuItem>
              <DropdownMenuItem
                className="flex items-center gap-2"
                onSelect={() => setFeedbackOpen(true)}
              >
                <ChatLines width={14} height={14} aria-hidden />
                Feedback
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <div className="px-2.5 pt-1 text-[11px] text-ink-soft">
                Planfold v{APP_VERSION}
              </div>
            </DropdownMenuContent>
          </DropdownMenu>
          <NotificationsButton announcement={announcement} />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-[30px] w-[30px] rounded-full p-0 ring-0 hover:bg-hover ml-auto"
            aria-label="Account"
            title="Account"
            onClick={() => { setSettingsSection('account'); setView('settings') }}
          >
            <Avatar
              name={settings.profile.name}
              color={settings.profile.color}
              sizeClass="h-[30px] w-[30px] text-[11px]"
              image={settings.profile.avatar}
            />
          </Button>
        </div>
      </aside>
      <div
        className="group relative w-1 shrink-0 cursor-col-resize"
        role="separator"
        aria-orientation="vertical"
        onMouseDown={startResize}
      >
        <span className="pointer-events-none absolute bottom-0 left-[3px] top-0 w-px bg-line transition-colors duration-100 group-hover:bg-accent" />
      </div>
      <main className="flex min-w-0 flex-1 flex-col">
        {selectedEntry ? (
          <WorkspaceHeader entry={selectedEntry} raw={raw} onSetStatus={onSetStatus} />
        ) : (
          <div className="topbar flex w-full flex-none flex-nowrap items-center gap-2 overflow-hidden border-b border-line bg-paper px-5 py-2 text-[12.5px]" />
        )}
        <div className="flex flex-1 flex-col items-center overflow-auto [scrollbar-gutter:stable_both-edges]">
          {isStreaming && currentSlot ? (
            <StreamingPlanView
              raw={genModes.get(selectedPath!) === 'edit' ? '' : currentSlot.raw}
              fallback={reviseFallbacks.get(selectedPath!) ?? ''}
              activities={currentSlot.activities}
              thinking={currentSlot.thinking}
              status={currentSlot.status}
            />
          ) : selectedPath ? (
            <div className="w-full max-w-[720px]">
              <PlanDocument raw={raw} onChange={onChange} onAskAi={askAi} />
              {currentSlot?.status === 'done' &&
                selectedPath === lastGeneratedPath &&
                (currentSlot.activities.length > 0 || currentSlot.thinking !== '') && (
                  <div className="px-7 pb-7 pt-1">
                    <InlineActivity
                      activities={currentSlot.activities}
                      thinking={currentSlot.thinking}
                      active={false}
                    />
                  </div>
                )}
            </div>
          ) : (
            <div className="m-auto text-sm text-ink-soft">Describe a task below to start a new plan.</div>
          )}
        </div>
        {isStreaming && currentSlot && selectedPath && (
          <RunStatusBar
            status={currentSlot.status}
            mode={genModes.get(selectedPath) ?? 'create'}
            model={`${streamModels.get(selectedPath) ?? ''} · local`}
            onCancel={() => stopGeneration(selectedPath)}
          />
        )}
        <Composer
          ref={composerRef}
          mode={composerMode}
          busy={isStreaming}
          onSubmit={submitComposer}
          initialRepos={composerInitialRepos}
          planKey={selectedPath}
          onOpenRepoSettings={() => { setSettingsSection('repositories'); setView('settings') }}
        />
      </main>
      <KeyboardShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      <ChangelogDialog open={changelogOpen} onOpenChange={setChangelogOpen} />
      <FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} />
      <QuickOpen
        open={quickOpen}
        onOpenChange={setQuickOpen}
        entries={entries}
        onSelect={(p) => { void openPlan(p); setView('workspace') }}
      />
      </div>
    </div>
  )
}
