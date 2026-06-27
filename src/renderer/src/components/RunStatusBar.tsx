import { Button } from '@ui'
import { cn } from '../ui/lib/cn'
import type { GenStatus } from '../streaming/generationStore'

function label(status: GenStatus, mode: 'create' | 'revise' | 'edit'): string {
  if (status === 'error') return 'Generation failed'
  if (status === 'done')
    return mode === 'edit' ? 'Plan updated' : mode === 'revise' ? 'Plan revised' : 'Draft complete'
  // 'drafting' (and the brief 'idle' edge) share the active verb
  return mode === 'edit' ? 'Editing plan' : mode === 'revise' ? 'Revising plan' : 'Drafting plan'
}

export function RunStatusBar({
  status,
  mode,
  model,
  onCancel
}: {
  status: GenStatus
  mode: 'create' | 'revise' | 'edit'
  model: string
  onCancel: () => void
}): JSX.Element {
  const active = status !== 'done' && status !== 'error'
  return (
    <div className="flex items-center gap-3 border-t border-line bg-paper px-7 py-[9px] text-xs text-ink-soft">
      <span
        className={cn('h-[7px] w-[7px] rounded-full bg-doing', active && 'animate-dot-pulse')}
      />
      <span className="flex-none">
        {label(status, mode)}
        {active && <span className="loading-dots" aria-hidden />}
      </span>
      <span className="ml-auto rounded-[7px] border border-accent-ring bg-accent-soft px-2 py-[3px] font-mono text-[11px] text-accent-text">
        {model}
      </span>
      {status === 'drafting' && (
        <Button
          type="button"
          variant="danger"
          size="sm"
          className="rounded-lg px-[11px] py-[5px]"
          onClick={onCancel}
        >
          Stop
        </Button>
      )}
    </div>
  )
}
