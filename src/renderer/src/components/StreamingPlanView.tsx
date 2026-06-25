import type { Activity } from '@shared/agent'
import type { GenStatus } from '../streaming/useGeneration'
import { stableAndPending } from '../streaming/stable-pending'
import { PlanDocument } from './PlanDocument'
import { InlineActivity } from './InlineActivity'
import { DraftBar } from './DraftBar'

export function StreamingPlanView({
  raw,
  activities,
  thinking,
  status,
  model,
  onCancel
}: {
  raw: string
  activities: Activity[]
  thinking: string
  status: GenStatus
  model: string
  onCancel: () => void
}): JSX.Element {
  const { stable, pending } = stableAndPending(raw)
  return (
    <div className="streaming">
      <PlanDocument raw={stable} onChange={() => {}} editable={false} />
      {pending && (
        <pre className="typing-tail">
          {pending}
          <span className="cursor" />
        </pre>
      )}
      {status === 'drafting' && <InlineActivity activities={activities} thinking={thinking} />}
      <DraftBar status={status} model={model} onCancel={onCancel} />
    </div>
  )
}
