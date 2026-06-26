import { memo } from 'react'
import { Button } from '@ui'
import { QuestionMark } from 'iconoir-react'
import { cn } from '../../ui/lib/cn'
import type { QuestionItem } from '@shared/plan-format'

export const QuestionsBlock = memo(function QuestionsBlock({
  items,
  onToggle
}: {
  items: QuestionItem[]
  onToggle: (index: number, next: boolean) => void
}): JSX.Element {
  return (
    <div className="questions my-[18px]">
      <div className="mb-[10px] flex items-center gap-[7px] text-ink-soft">
        <QuestionMark className="shrink-0" width={15} height={15} aria-hidden />
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.02em]">
          Open questions
        </span>
      </div>
      <div className="flex flex-col gap-1">
        {items.map((it, i) => (
          <div
            key={it.id}
            className="flex items-center gap-3 border-b border-line py-[9px] font-ui text-[14.5px]"
          >
            <span className={cn('min-w-0 flex-1', it.resolved && 'text-ink-soft line-through')}>
              {it.text}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onToggle(i, !it.resolved)}
              aria-pressed={it.resolved}
            >
              {it.resolved ? 'Reopen' : 'Resolve'}
            </Button>
          </div>
        ))}
      </div>
    </div>
  )
})
