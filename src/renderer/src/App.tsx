import { useCallback, useEffect, useRef, useState } from 'react'
import type { VaultEntry } from '@shared/ipc'
import { VaultTree } from './components/VaultTree'
import { PlanDocument } from './components/PlanDocument'
import { NewPlanComposer } from './components/NewPlanComposer'
import { StreamingPlanView } from './components/StreamingPlanView'
import { useGeneration } from './streaming/useGeneration'

type Mode = 'view' | 'compose' | 'stream'

function titleFromRaw(raw: string, fallback: string): string {
  const match = /^#\s+(.+)$/m.exec(raw)
  return match ? match[1].trim() : fallback
}

export default function App(): JSX.Element {
  const [vaultDir, setVaultDir] = useState<string | null>(null)
  const [entries, setEntries] = useState<VaultEntry[]>([])
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [raw, setRaw] = useState<string>('')
  const [mode, setMode] = useState<Mode>('view')
  const [task, setTask] = useState<string>('')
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

  // when a streaming run finishes, save it to the vault and open it
  useEffect(() => {
    if (mode !== 'stream' || gen.status !== 'done' || savingRef.current) return
    savingRef.current = true
    const title = titleFromRaw(gen.raw, task || 'Untitled plan')
    window.planfold.savePlan(title, gen.raw).then(async (path) => {
      await refresh()
      setSelectedPath(path)
      setRaw(gen.raw)
      savingRef.current = false
      setMode('view')
    })
  }, [mode, gen.status, gen.raw, task, refresh])

  const pickVault = async (): Promise<void> => {
    const dir = await window.planfold.pickVault()
    if (dir) {
      setVaultDir(dir)
      await refresh()
    }
  }

  const openPlan = async (path: string): Promise<void> => {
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
    setSelectedPath(null)
    setMode('compose')
  }

  const submitTask = async (t: string): Promise<void> => {
    setTask(t)
    setMode('stream')
    await gen.start({ task: t, contextDir: vaultDir ?? undefined })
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
        <VaultTree entries={entries} selectedPath={selectedPath} onSelect={openPlan} />
      </aside>
      <main className="stage">
        {mode === 'compose' && <NewPlanComposer onSubmit={submitTask} />}
        {mode === 'stream' && (
          <StreamingPlanView
            raw={gen.raw}
            activities={gen.activities}
            status={gen.status}
            model="claude-opus-4-8 · local"
            onCancel={gen.cancel}
          />
        )}
        {mode === 'view' &&
          (selectedPath ? (
            <PlanDocument raw={raw} onChange={onChange} />
          ) : (
            <div className="empty">Select a plan or start a new one.</div>
          ))}
      </main>
    </div>
  )
}
