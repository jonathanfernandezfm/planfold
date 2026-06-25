import { useEffect, useState } from 'react'
import type { Effort } from '@shared/agent'

export interface ComposerConfig {
  task: string
  model: string
  effort: Effort
  contextDirs: string[]
}

const MODELS = [
  { id: 'claude-opus-4-8', label: 'Opus 4.8' },
  { id: 'claude-sonnet-4-6', label: 'Sonnet 4.6' },
  { id: 'claude-haiku-4-5-20251001', label: 'Haiku 4.5' }
]
const EFFORTS: Effort[] = ['low', 'medium', 'high', 'xhigh', 'max']
const DEFAULTS_KEY = 'planfold.genDefaults'

interface Defaults {
  model: string
  effort: Effort
  contextDirs: string[]
}
function loadDefaults(): Defaults {
  try {
    const d = JSON.parse(localStorage.getItem(DEFAULTS_KEY) ?? '') as Partial<Defaults>
    return {
      model: d.model ?? 'claude-opus-4-8',
      effort: d.effort ?? 'medium',
      contextDirs: d.contextDirs ?? []
    }
  } catch {
    return { model: 'claude-opus-4-8', effort: 'medium', contextDirs: [] }
  }
}

export function NewPlanComposer({ onSubmit }: { onSubmit: (config: ComposerConfig) => void }): JSX.Element {
  const [task, setTask] = useState('')
  const [model, setModel] = useState('claude-opus-4-8')
  const [effort, setEffort] = useState<Effort>('medium')
  const [contextDirs, setContextDirs] = useState<string[]>([])

  useEffect(() => {
    const d = loadDefaults()
    setModel(d.model)
    setEffort(d.effort)
    setContextDirs(d.contextDirs)
  }, [])

  const addDir = async (): Promise<void> => {
    const dir = await window.planfold.pickDirectory()
    if (dir && !contextDirs.includes(dir)) setContextDirs([...contextDirs, dir])
  }
  const removeDir = (dir: string): void => setContextDirs(contextDirs.filter((d) => d !== dir))

  const trimmed = task.trim()
  const submit = (): void => {
    localStorage.setItem(DEFAULTS_KEY, JSON.stringify({ model, effort, contextDirs }))
    onSubmit({ task: trimmed, model, effort, contextDirs })
  }

  return (
    <div className="composer">
      <h2 className="composer-title">New plan</h2>
      <textarea
        className="composer-input"
        placeholder="Describe the task to plan…"
        value={task}
        onChange={(e) => setTask(e.target.value)}
      />
      <div className="composer-row">
        <label className="field">
          <span className="field-label">Model</span>
          <select value={model} onChange={(e) => setModel(e.target.value)}>
            {MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Thinking</span>
          <select value={effort} onChange={(e) => setEffort(e.target.value as Effort)}>
            {EFFORTS.map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="composer-dirs">
        <div className="field-label">Context folders</div>
        {contextDirs.map((d) => (
          <div key={d} className="dir-chip">
            <span className="dir-path">{d}</span>
            <button type="button" aria-label={`Remove ${d}`} onClick={() => removeDir(d)}>
              ×
            </button>
          </div>
        ))}
        <button type="button" className="dir-add" onClick={addDir}>
          + Add folder
        </button>
      </div>
      <button type="button" className="composer-go" disabled={trimmed === ''} onClick={submit}>
        Generate plan
      </button>
    </div>
  )
}
