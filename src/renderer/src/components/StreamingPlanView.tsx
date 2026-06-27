import type { Activity } from '@shared/agent'
import type { GenStatus } from '../streaming/generationStore'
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
    <div className="w-full max-w-[720px]">
      {showFallback ? (
        <PlanDocument raw={fallback as string} onChange={() => {}} editable={false} />
      ) : (
        <>
          <PlanDocument raw={stable} onChange={() => {}} editable={false} />
          {pending && (
            <pre className="mx-7 my-1.5 whitespace-pre-wrap rounded-[10px] border border-line bg-typing px-[14px] py-3 font-mono text-[13px] text-ia">
              {pending}
              <span className="ml-px inline-block h-[15px] w-0.5 animate-blink bg-accent align-[-2px]" />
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
