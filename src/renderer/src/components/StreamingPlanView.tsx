import type { Activity } from '@shared/agent'
import type { GenStatus } from '../streaming/useGeneration'
import { stableAndPending } from '../streaming/stable-pending'
import { PlanDocument } from './PlanDocument'
import { LiveActivityCard } from './LiveActivityCard'
import { DraftBar } from './DraftBar'

export function StreamingPlanView({
  raw,
  activities,
  status,
  model,
  onCancel
}: {
  raw: string
  activities: Activity[]
  status: GenStatus
  model: string
  onCancel: () => void
}): JSX.Element {
  const { stable, pending } = stableAndPending(raw)
  return (
    <div className="streaming">
      <PlanDocument raw={stable} onChange={() => {}} />
      {pending && (
        <pre className="typing-tail">
          {pending}
          <span className="cursor" />
        </pre>
      )}
      {status === 'drafting' && <LiveActivityCard activities={activities} />}
      <DraftBar status={status} model={model} onCancel={onCancel} />
    </div>
  )
}
