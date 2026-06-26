import type { Activity } from '@shared/agent'
import type { GenStatus } from '../streaming/useGeneration'
import { stableAndPending } from '../streaming/stable-pending'
import { PlanDocument } from './PlanDocument'
import { InlineActivity } from './InlineActivity'

export function StreamingPlanView({
  raw, fallback, activities, thinking, status
}: {
  raw: string; fallback?: string; activities: Activity[]; thinking: string
  status: GenStatus
}): JSX.Element {
  const showFallback = raw.trim() === '' && (fallback ?? '').trim() !== ''
  const { stable, pending } = stableAndPending(raw)
  return (
    <div className="streaming">
      {showFallback ? (
        <PlanDocument raw={fallback as string} onChange={() => {}} editable={false} />
      ) : (
        <>
          <PlanDocument raw={stable} onChange={() => {}} editable={false} />
          {pending && (
            <pre className="typing-tail">
              {pending}
              <span className="cursor" />
            </pre>
          )}
        </>
      )}
      {status === 'drafting' && (
        <InlineActivity activities={activities} thinking={thinking} active />
      )}
    </div>
  )
}
