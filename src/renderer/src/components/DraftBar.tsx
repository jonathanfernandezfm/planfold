import { Button } from '@ui'
import type { GenStatus } from '../streaming/useGeneration'

const LABEL: Record<GenStatus, string> = {
  idle: 'Idle',
  drafting: 'Drafting plan…',
  done: 'Draft complete',
  error: 'Generation failed'
}

export function DraftBar({
  status,
  model,
  onCancel
}: {
  status: GenStatus
  model: string
  onCancel: () => void
}): JSX.Element {
  return (
    <div className="draftbar">
      <span className="g" />
      <span className="draft-label">{LABEL[status]}</span>
      <span className="modelchip">{model}</span>
      {status === 'drafting' && (
        <Button type="button" variant="danger" size="sm" className="btn stop" onClick={onCancel}>
          Stop
        </Button>
      )}
    </div>
  )
}
