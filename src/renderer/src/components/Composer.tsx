import { useEffect, useRef, useState } from 'react'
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

type Popover = null | 'model' | 'effort' | 'context'

function modelLabel(id: string): string {
  return MODELS.find((m) => m.id === id)?.label ?? id
}
function loadDefaults(): { model: string; effort: Effort; contextDirs: string[] } {
  try {
    const d = JSON.parse(localStorage.getItem(DEFAULTS_KEY) ?? '') as Partial<ComposerConfig>
    return { model: d.model ?? 'claude-opus-4-8', effort: d.effort ?? 'medium', contextDirs: d.contextDirs ?? [] }
  } catch {
    return { model: 'claude-opus-4-8', effort: 'medium', contextDirs: [] }
  }
}

export function Composer({
  mode,
  busy,
  onSubmit
}: {
  mode: 'create' | 'revise'
  busy?: boolean
  onSubmit: (config: ComposerConfig) => void
}): JSX.Element {
  const [task, setTask] = useState('')
  const [model, setModel] = useState('claude-opus-4-8')
  const [effort, setEffort] = useState<Effort>('medium')
  const [contextDirs, setContextDirs] = useState<string[]>([])
  const [popover, setPopover] = useState<Popover>(null)
  const fieldRef = useRef<HTMLDivElement>(null)
  const taRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const d = loadDefaults()
    setModel(d.model)
    setEffort(d.effort)
    setContextDirs(d.contextDirs)
  }, [])

  // auto-grow (not resizable)
  useEffect(() => {
    const ta = taRef.current
    if (!ta) return
    ta.style.height = 'auto'
    ta.style.height = `${Math.min(ta.scrollHeight, 200)}px`
  }, [task])

  // close popovers on outside click
  useEffect(() => {
    if (!popover) return
    const onDown = (e: MouseEvent): void => {
      if (fieldRef.current && !fieldRef.current.contains(e.target as Node)) setPopover(null)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [popover])

  const addDir = async (): Promise<void> => {
    const dir = await window.planfold.pickDirectory()
    if (dir && !contextDirs.includes(dir)) setContextDirs([...contextDirs, dir])
  }
  const removeDir = (dir: string): void => setContextDirs(contextDirs.filter((d) => d !== dir))

  const trimmed = task.trim()
  const canSubmit = trimmed !== '' && !busy
  const submit = (): void => {
    if (!canSubmit) return
    localStorage.setItem(DEFAULTS_KEY, JSON.stringify({ model, effort, contextDirs }))
    onSubmit({ task: trimmed, model, effort, contextDirs })
    setTask('')
    setPopover(null)
  }

  const placeholder = mode === 'create' ? 'Describe the task to plan…' : 'Ask AI to change this plan…'
  const submitLabel = busy ? 'Working…' : mode === 'create' ? 'Generate' : 'Send'

  return (
    <div className="composer-bar">
      <div className={'composer-field' + (busy ? ' busy' : '')} ref={fieldRef}>
        <textarea
          ref={taRef}
          className="composer-text"
          rows={1}
          placeholder={placeholder}
          value={task}
          disabled={busy}
          onChange={(e) => setTask(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') submit()
          }}
        />
        <div className="composer-tools">
          <div className="composer-controls">
            <div className="ctl-wrap">
              <button
                type="button"
                className="ctl"
                aria-haspopup="menu"
                aria-expanded={popover === 'model'}
                onClick={() => setPopover(popover === 'model' ? null : 'model')}
              >
                {modelLabel(model)} <span className="ctl-caret">▾</span>
              </button>
              {popover === 'model' && (
                <div className="popover" role="menu">
                  {MODELS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={m.id === model ? 'on' : ''}
                      onClick={() => {
                        setModel(m.id)
                        setPopover(null)
                      }}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="ctl-wrap">
              <button
                type="button"
                className="ctl"
                aria-haspopup="menu"
                aria-expanded={popover === 'effort'}
                onClick={() => setPopover(popover === 'effort' ? null : 'effort')}
              >
                think: {effort} <span className="ctl-caret">▾</span>
              </button>
              {popover === 'effort' && (
                <div className="popover" role="menu">
                  {EFFORTS.map((e) => (
                    <button
                      key={e}
                      type="button"
                      className={e === effort ? 'on' : ''}
                      onClick={() => {
                        setEffort(e)
                        setPopover(null)
                      }}
                    >
                      {e}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="ctl-wrap">
              <button
                type="button"
                className="ctl"
                aria-haspopup="menu"
                aria-expanded={popover === 'context'}
                onClick={() => setPopover(popover === 'context' ? null : 'context')}
              >
                + Context{contextDirs.length ? ` (${contextDirs.length})` : ''}
              </button>
              {popover === 'context' && (
                <div className="popover popover-wide" role="menu">
                  {contextDirs.map((d) => (
                    <div key={d} className="popover-dir">
                      <span className="popover-dir-path">{d}</span>
                      <button type="button" aria-label={`Remove ${d}`} onClick={() => removeDir(d)}>
                        ×
                      </button>
                    </div>
                  ))}
                  <button type="button" className="popover-add" onClick={addDir}>
                    Add folder…
                  </button>
                </div>
              )}
            </div>
          </div>
          <button type="button" className="composer-send" disabled={!canSubmit} onClick={submit}>
            {submitLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
