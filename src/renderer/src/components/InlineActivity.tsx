import { useState } from 'react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@ui'
import { Spark, NavArrowDown, NavArrowRight } from 'iconoir-react'
import { cn } from '../ui/lib/cn'
import type { Activity } from '@shared/agent'

export function InlineActivity({
  activities,
  thinking,
  active = true
}: {
  activities: Activity[]
  thinking: string
  /** Whether the run is still in progress — drives the loading animation and wording. */
  active?: boolean
}): JSX.Element | null {
  const [open, setOpen] = useState(false)
  if (activities.length === 0 && thinking === '') return null

  const current = activities[activities.length - 1]
  const summary = !active
    ? 'Thought process'
    : current
      ? `${current.kind} ${current.detail || current.tool}`
      : 'Thinking'

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="mb-0.5 mt-2 border-t border-line">
      <CollapsibleTrigger className="flex w-full cursor-pointer items-center gap-2 border-0 bg-transparent py-[7px] text-left font-ui text-[12.5px] text-ink-soft">
        <span className={cn('inline-flex text-accent', active && 'animate-spark-twinkle')}>
          <Spark width={14} height={14} aria-hidden />
        </span>
        <span className="flex-1 font-mono text-[11.5px] text-ia">
          {summary}
          {active && <span className="loading-dots" aria-hidden />}
        </span>
        <span className="text-ink-soft">
          {open ? (
            <NavArrowDown width={14} height={14} aria-hidden />
          ) : (
            <NavArrowRight width={14} height={14} aria-hidden />
          )}
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent className="pb-2.5 pt-1.5">
        {thinking !== '' && (
          <div className="mb-2.5">
            <div className="mb-[3px] text-[10px] uppercase tracking-[0.08em] text-ink-soft">
              Thinking
            </div>
            <pre className="m-0 max-h-[180px] overflow-auto [scrollbar-gutter:stable] whitespace-pre-wrap rounded-lg border border-thinking-border bg-thinking-bg px-[9px] py-[6px] font-read text-[13.5px] italic leading-normal text-thinking">
              {thinking}
            </pre>
          </div>
        )}
        {activities.length > 0 && (
          <div className="mb-2.5">
            <div className="mb-[3px] text-[10px] uppercase tracking-[0.08em] text-ink-soft">
              Actions
            </div>
            <ul className="m-0 flex list-none flex-col gap-[3px] p-0">
              {activities.map((a, i) => (
                <li key={i} className="font-mono text-xs text-ia">
                  <span className="mr-1.5 text-[10px] uppercase tracking-[0.05em] opacity-60">
                    {a.kind}
                  </span>
                  {a.detail || a.tool}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CollapsibleContent>
    </Collapsible>
  )
}
