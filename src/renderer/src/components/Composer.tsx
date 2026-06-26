import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { Effort } from '@shared/agent'
import { Button, SingleSelect, Popover, PopoverTrigger, PopoverContent, Textarea, cn } from '@ui'
import { useSettings } from '../settings/useSettings'
import { MODELS, EFFORTS, DEFAULT_MODEL } from '../models'

export interface ComposerConfig {
  task: string
  model: string
  effort: Effort
  contextDirs: string[]
}

export interface ComposerHandle {
  focus: () => void
}

export const Composer = forwardRef<ComposerHandle, {
  mode: 'create' | 'revise'
  busy?: boolean
  onSubmit: (config: ComposerConfig) => void
}>(function Composer({ mode, busy, onSubmit }, ref): JSX.Element {
  const [task, setTask] = useState('')
  const [model, setModel] = useState(DEFAULT_MODEL)
  const [effort, setEffort] = useState<Effort>('medium')
  const [contextDirs, setContextDirs] = useState<string[]>([])
  const taRef = useRef<HTMLTextAreaElement>(null)
  useImperativeHandle(ref, () => ({ focus: () => taRef.current?.focus() }), [])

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

  const placeholder =
    mode === 'create' ? 'Describe the task to plan…' : 'Ask AI to change this plan…'
  const submitLabel = busy ? 'Working…' : mode === 'create' ? 'Generate' : 'Send'

  return (
    <div className="sticky bottom-0 w-full bg-[linear-gradient(180deg,var(--paper-transparent),var(--paper)_34%)] px-7 pb-[18px] pt-[14px]">
      <div className={cn(
        'flex flex-col gap-2 rounded-2xl border border-line bg-card px-3 pb-2.5 pt-3 shadow-[var(--shadow-composer)] transition-shadow duration-150',
        'focus-within:border-[var(--focus-border)] focus-within:shadow-[var(--shadow-composer-focus)]',
        busy && 'opacity-75'
      )}>
        <Textarea
          ref={taRef}
          className="w-full min-h-[24px] max-h-[200px] resize-none border-none bg-transparent px-1.5 py-1 font-ui text-[15px] leading-[1.5] text-ink outline-none"
          rows={1}
          placeholder={placeholder}
          value={task}
          disabled={busy}
          onChange={(e) => setTask(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') submit()
          }}
        />
        <div className="flex items-center gap-2">
          <div className="flex flex-1 flex-wrap items-center gap-1.5">
            <SingleSelect
              ariaLabel="Model"
              value={model}
              onValueChange={setModel}
              options={MODELS.map((m) => ({ value: m.id, label: m.label }))}
            />
            <SingleSelect
              ariaLabel="Thinking effort"
              value={effort}
              onValueChange={(v) => setEffort(v as Effort)}
              options={EFFORTS.map((e) => ({ value: e, label: e }))}
            />
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="bg-[var(--rail-bg)] gap-1.5 px-[11px] py-[5px] font-ui text-xs text-ink-soft hover:bg-[var(--hover-bg)] hover:text-ink"
                >
                  + Context{contextDirs.length ? ` (${contextDirs.length})` : ''}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="min-w-[260px]">
                {contextDirs.map((d) => (
                  <div key={d} className="flex items-center gap-2 px-2 py-1 font-mono text-[11px] text-ink-soft">
                    <span className="flex-1 overflow-hidden text-ellipsis whitespace-nowrap">{d}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${d}`}
                      className="px-1 text-ink-soft"
                      onClick={() => removeDir(d)}
                    >
                      ×
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="mt-[3px] border-t border-line pt-2 font-medium text-accent"
                  onClick={addDir}
                >
                  Add folder…
                </Button>
              </PopoverContent>
            </Popover>
          </div>
          <Button
            type="button"
            variant="primary"
            className="bg-accent px-[18px] py-2 font-semibold transition active:translate-y-px disabled:cursor-default disabled:opacity-40 border-none"
            disabled={!canSubmit}
            onClick={submit}
          >
            {submitLabel}
          </Button>
        </div>
      </div>
    </div>
  )
})
