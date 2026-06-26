import { Button } from '@ui'
import type { GenStatus } from '../streaming/useGeneration'

function label(status: GenStatus, mode: 'create' | 'revise'): string {
  if (status === 'error') return 'Generation failed'
  if (status === 'done') return mode === 'revise' ? 'Plan revised' : 'Draft complete'
  // 'drafting' (and the brief 'idle' edge) share the active verb
  return mode === 'revise' ? 'Revising plan' : 'Drafting plan'
}

export function RunStatusBar({
  status,
  mode,
  model,
  onCancel
}: {
  status: GenStatus
  mode: 'create' | 'revise'
  model: string
  onCancel: () => void
}): JSX.Element {
  const active = status !== 'done' && status !== 'error'
  return (
    <div className="runbar">
      <span className={'g' + (active ? ' g--pulse' : '')} />
      <span className="run-label">
        {label(status, mode)}
        {active && <span className="loading-dots" aria-hidden />}
      </span>
      <span className="modelchip">{model}</span>
      {status === 'drafting' && (
        <Button type="button" variant="danger" size="sm" className="btn stop" onClick={onCancel}>
          Stop
        </Button>
      )}
    </div>
  )
}
