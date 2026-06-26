import { memo } from 'react'
import { Checkbox } from '@ui'
import { CheckCircle } from 'iconoir-react'
import { cn } from '../../ui/lib/cn'
import type { CriteriaItem } from '@shared/plan-format'

export const CriteriaBlock = memo(function CriteriaBlock({
  items,
  onToggle
}: {
  items: CriteriaItem[]
  onToggle: (index: number, next: boolean) => void
}): JSX.Element {
  return (
    <div className="criteria my-[18px] rounded-[0_12px_12px_0] border-l-[3px] border-accent bg-card px-4 py-[14px]">
      <div className="mb-[10px] flex items-center gap-[7px] text-ink-soft">
        <CheckCircle className="shrink-0" width={15} height={15} aria-hidden />
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.02em]">
          Acceptance criteria
        </span>
      </div>
      <div className="flex flex-col gap-0.5">
        {items.map((it, i) => (
          <label
            key={i}
            className="flex cursor-pointer items-center gap-[11px] py-[7px] font-ui text-[14.5px]"
          >
            <Checkbox
              aria-label={it.label}
              checked={it.met}
              onCheckedChange={() => onToggle(i, !it.met)}
            />
            <span className={cn('min-w-0 flex-1', it.met && 'text-ink-soft line-through')}>
              {it.label}
            </span>
          </label>
        ))}
      </div>
    </div>
  )
})
