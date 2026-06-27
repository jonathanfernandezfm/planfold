import { memo } from 'react'
import { Calendar } from 'iconoir-react'
import { cn } from '../../ui/lib/cn'
import type { TimelinePhase } from '@shared/plan-format'

export const TimelineBlock = memo(function TimelineBlock({
  items
}: {
  items: TimelinePhase[]
}): JSX.Element {
  return (
    <div className="timeline my-[18px]">
      <div className="mb-[10px] flex items-center gap-[7px] text-ink-soft">
        <Calendar className="shrink-0" width={15} height={15} aria-hidden />
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.02em]">
          Timeline
        </span>
      </div>
      <ol className="flex flex-col">
        {items.map((it, i) => {
          const last = i === items.length - 1
          return (
            <li key={i} className="flex gap-3">
              <div className="flex flex-col items-center">
                <span
                  className={cn(
                    'mt-[6px] h-[10px] w-[10px] shrink-0 rounded-full',
                    it.done ? 'bg-accent' : 'border border-line bg-card'
                  )}
                  aria-hidden
                />
                {!last && <span className="w-px flex-1 bg-line" />}
              </div>
              <div className={cn('pb-[14px] font-ui text-[14.5px]', last && 'pb-0')}>
                <span className={cn(it.done ? 'text-ink-soft line-through' : 'text-ink')}>
                  {it.label}
                </span>
                {it.date && (
                  <span className="ml-2 font-mono text-[12px] text-ink-soft">{it.date}</span>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
})
