import { useEffect, useRef, useState } from 'react'
import type { Effort } from '@shared/agent'
import {
  Button,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  Popover,
  PopoverTrigger,
  PopoverContent,
  Textarea
} from '@ui'
import { NavArrowDown } from 'iconoir-react'
import { useSettings } from '../settings/useSettings'
import { MODELS, EFFORTS, modelLabel, DEFAULT_MODEL } from '../models'

export interface ComposerConfig {
  task: string
  model: string
  effort: Effort
  contextDirs: string[]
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
  const [model, setModel] = useState(DEFAULT_MODEL)
  const [effort, setEffort] = useState<Effort>('medium')
  const [contextDirs, setContextDirs] = useState<string[]>([])
  const taRef = useRef<HTMLTextAreaElement>(null)

  const { settings } = useSettings()

  useEffect(() => {
    setModel(settings.defaultModel)
    setEffort(settings.defaultEffort)
    setContextDirs(settings.defaultContextDirs)
  }, [settings.defaultModel, settings.defaultEffort, settings.defaultContextDirs])

  // auto-grow (not resizable)
  useEffect(() => {
    const ta = taRef.current
    if (!ta) return
    ta.style.height = 'auto'
    ta.style.height = `${Math.min(ta.scrollHeight, 200)}px`
  }, [task])

  const addDir = async (): Promise<void> => {
    const dir = await window.planfold.pickDirectory()
    if (dir && !contextDirs.includes(dir)) setContextDirs([...contextDirs, dir])
  }
  const removeDir = (dir: string): void => setContextDirs(contextDirs.filter((d) => d !== dir))

  const trimmed = task.trim()
  const canSubmit = trimmed !== '' && !busy
  const submit = (): void => {
    if (!canSubmit) return
    onSubmit({ task: trimmed, model, effort, contextDirs })
    setTask('')
  }

  const placeholder = mode === 'create' ? 'Describe the task to plan…' : 'Ask AI to change this plan…'
  const submitLabel = busy ? 'Working…' : mode === 'create' ? 'Generate' : 'Send'

  return (
    <div className="composer-bar">
      <div className={'composer-field' + (busy ? ' busy' : '')}>
        <Textarea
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
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm">
                  {modelLabel(model)} <NavArrowDown className="ctl-caret" width={10} height={10} aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                {MODELS.map((m) => (
                  <DropdownMenuItem
                    key={m.id}
                    active={m.id === model}
                    onSelect={() => setModel(m.id)}
                  >
                    {m.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm">
                  think: {effort} <NavArrowDown className="ctl-caret" width={10} height={10} aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                {EFFORTS.map((e) => (
                  <DropdownMenuItem key={e} active={e === effort} onSelect={() => setEffort(e)}>
                    {e}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <Popover>
              <PopoverTrigger asChild>
                <Button type="button" variant="ghost" size="sm" className="ctl">
                  + Context{contextDirs.length ? ` (${contextDirs.length})` : ''}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="popover-wide">
                {contextDirs.map((d) => (
                  <div key={d} className="popover-dir">
                    <span className="popover-dir-path">{d}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${d}`}
                      onClick={() => removeDir(d)}
                    >
                      ×
                    </Button>
                  </div>
                ))}
                <Button type="button" variant="ghost" size="sm" className="popover-add" onClick={addDir}>
                  Add folder…
                </Button>
              </PopoverContent>
            </Popover>
          </div>
          <Button type="button" className="composer-send" disabled={!canSubmit} onClick={submit}>
            {submitLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}
