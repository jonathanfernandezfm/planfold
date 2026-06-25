import { useCallback, useEffect, useRef, useState } from 'react'
import type { VaultEntry } from '@shared/ipc'
import type { Effort } from '@shared/agent'
import { VaultTree } from './components/VaultTree'
import { PlanDocument } from './components/PlanDocument'
import { NewPlanComposer, type ComposerConfig } from './components/NewPlanComposer'
import { StreamingPlanView } from './components/StreamingPlanView'
import { PlanChatBox } from './components/PlanChatBox'
import { useGeneration } from './streaming/useGeneration'

type Mode = 'view' | 'compose' | 'stream'
const DEFAULTS_KEY = 'planfold.genDefaults'

function deriveTitle(task: string): string {
  const first = task.split('\n')[0].trim()
  return first ? first.slice(0, 60) : 'Untitled plan'
}
function loadGenDefaults(): { model?: string; effort?: Effort; contextDirs?: string[] } {
  try {
    return JSON.parse(localStorage.getItem(DEFAULTS_KEY) ?? '{}')
  } catch {
    return {}
  }
}

export default function App(): JSX.Element {
  const [vaultDir, setVaultDir] = useState<string | null>(null)
  const [entries, setEntries] = useState<VaultEntry[]>([])
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [raw, setRaw] = useState('')
  const [mode, setMode] = useState<Mode>('view')
  const [streamModel, setStreamModel] = useState('claude-opus-4-8')
  const streamTargetRef = useRef<string | null>(null)
  const savingRef = useRef(false)
  const gen = useGeneration()

  const refresh = useCallback(async (): Promise<void> => {
    setEntries(await window.planfold.listPlans())
  }, [])

  useEffect(() => {
    window.planfold.getVault().then(async (dir) => {
      setVaultDir(dir)
      if (dir) await refresh()
    })
  }, [refresh])

  // persist a finished stream to its target file, then open it
  useEffect(() => {
    if (mode !== 'stream' || gen.status !== 'done' || savingRef.current) return
    const target = streamTargetRef.current
    if (!target) return
    // MINOR #3: don't overwrite the stub with empty output
    if (!gen.raw.trim()) {
      setMode('view')
      return
    }
    savingRef.current = true
    window.planfold.writePlan(target, gen.raw).then(async () => {
      await refresh()
      setSelectedPath(target)
      setRaw(gen.raw)
      savingRef.current = false
      setMode('view')
    }).catch((err: unknown) => {
      // IMPORTANT #2: handle write rejection — reset state so UI is not wedged
      console.error('[planfold] writePlan failed', err)
      savingRef.current = false
      setMode('view')
    })
  }, [mode, gen.status, gen.raw, refresh])

  const folders = [...new Set(entries.map((e) => e.folder).filter(Boolean))].sort()

  const pickVault = async (): Promise<void> => {
    const dir = await window.planfold.pickVault()
    if (dir) {
      setVaultDir(dir)
      await refresh()
    }
  }

  const openPlan = async (path: string): Promise<void> => {
    // CRITICAL #1: cancel active generation before navigating away
    if (mode === 'stream') {
      gen.cancel()
      streamTargetRef.current = null
    }
    setMode('view')
    setSelectedPath(path)
    setRaw(await window.planfold.readPlan(path))
  }

  const onChange = async (nextRaw: string): Promise<void> => {
    if (!selectedPath) return
    setRaw(nextRaw)
    await window.planfold.writePlan(selectedPath, nextRaw)
    await refresh()
  }

  const startCompose = (): void => {
    // CRITICAL #1: cancel active generation before navigating away
    if (mode === 'stream') {
      gen.cancel()
      streamTargetRef.current = null
    }
    setSelectedPath(null)
    setMode('compose')
  }

  const submitTask = async (config: ComposerConfig): Promise<void> => {
    const path = await window.planfold.createPlan(deriveTitle(config.task))
    await refresh()
    setSelectedPath(path)
    streamTargetRef.current = path
    setStreamModel(config.model)
    setMode('stream')
    const contextDirs = config.contextDirs.length ? config.contextDirs : vaultDir ? [vaultDir] : []
    await gen.start({ task: config.task, model: config.model, effort: config.effort, contextDirs })
  }

  const reviseCurrent = async (instruction: string): Promise<void> => {
    if (!selectedPath) return
    const d = loadGenDefaults()
    streamTargetRef.current = selectedPath
    setStreamModel(d.model ?? 'claude-opus-4-8')
    setMode('stream')
    const contextDirs = d.contextDirs && d.contextDirs.length ? d.contextDirs : vaultDir ? [vaultDir] : []
    await gen.start({ task: instruction, mode: 'revise', currentPlan: raw, model: d.model, effort: d.effort, contextDirs })
  }

  const onMove = async (path: string, folder: string): Promise<void> => {
    const np = await window.planfold.movePlan(path, folder)
    await refresh()
    if (selectedPath === path) setSelectedPath(np)
    // CRITICAL #1: keep stream target in sync so done-effect writes to new location
    if (streamTargetRef.current === path) streamTargetRef.current = np
  }
  const onRename = async (path: string, title: string): Promise<void> => {
    const np = await window.planfold.renamePlan(path, title)
    await refresh()
    if (selectedPath === path) {
      setSelectedPath(np)
      setRaw(await window.planfold.readPlan(np))
    }
    // CRITICAL #1: keep stream target in sync so done-effect writes to new location
    if (streamTargetRef.current === path) streamTargetRef.current = np
  }
  const onDelete = async (path: string): Promise<void> => {
    // CRITICAL #1: if the streaming draft is deleted, cancel the generation
    if (streamTargetRef.current === path && mode === 'stream') {
      gen.cancel()
      streamTargetRef.current = null
    }
    await window.planfold.deletePlan(path)
    await refresh()
    if (selectedPath === path) {
      setSelectedPath(null)
      setRaw('')
    }
  }
  const onNewFolder = async (name: string): Promise<void> => {
    await window.planfold.createFolder(name)
    await refresh()
  }

  if (!vaultDir) {
    return (
      <div className="empty">
        <button onClick={pickVault}>Choose a vault folder…</button>
      </div>
    )
  }

  return (
    <div className="app">
      <aside className="rail">
        <div className="brand">
          <span className="dot" /> Planfold
        </div>
        <button type="button" className="newplan" onClick={startCompose}>
          + New plan
        </button>
        <VaultTree
          entries={entries}
          selectedPath={selectedPath}
          folders={folders}
          onSelect={openPlan}
          onMove={onMove}
          onRename={onRename}
          onDelete={onDelete}
          onNewFolder={onNewFolder}
        />
      </aside>
      <main className="stage">
        {mode === 'compose' && <NewPlanComposer onSubmit={submitTask} />}
        {mode === 'stream' && (
          <StreamingPlanView
            raw={gen.raw}
            activities={gen.activities}
            thinking={gen.thinking}
            status={gen.status}
            model={`${streamModel} · local`}
            onCancel={gen.cancel}
          />
        )}
        {mode === 'view' &&
          (selectedPath ? (
            <>
              <PlanDocument raw={raw} onChange={onChange} />
              <PlanChatBox onSubmit={reviseCurrent} />
            </>
          ) : (
            <div className="empty">Select a plan or start a new one.</div>
          ))}
      </main>
    </div>
  )
}
