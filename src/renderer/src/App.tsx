import { useCallback, useEffect, useState } from 'react'
import type { VaultEntry } from '@shared/ipc'
import { VaultTree } from './components/VaultTree'
import { PlanDocument } from './components/PlanDocument'

export default function App(): JSX.Element {
  const [vaultDir, setVaultDir] = useState<string | null>(null)
  const [entries, setEntries] = useState<VaultEntry[]>([])
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [raw, setRaw] = useState<string>('')

  const refresh = useCallback(async (): Promise<void> => {
    setEntries(await window.planfold.listPlans())
  }, [])

  useEffect(() => {
    window.planfold.getVault().then(async (dir) => {
      setVaultDir(dir)
      if (dir) await refresh()
    })
  }, [refresh])

  const pickVault = async (): Promise<void> => {
    const dir = await window.planfold.pickVault()
    if (dir) {
      setVaultDir(dir)
      await refresh()
    }
  }

  const openPlan = async (path: string): Promise<void> => {
    setSelectedPath(path)
    setRaw(await window.planfold.readPlan(path))
  }

  const onChange = async (nextRaw: string): Promise<void> => {
    if (!selectedPath) return
    setRaw(nextRaw)
    await window.planfold.writePlan(selectedPath, nextRaw)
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
        <VaultTree entries={entries} selectedPath={selectedPath} onSelect={openPlan} />
      </aside>
      <main className="stage">
        {selectedPath ? (
          <PlanDocument raw={raw} onChange={onChange} />
        ) : (
          <div className="empty">Select a plan.</div>
        )}
      </main>
    </div>
  )
}
