import { memo } from 'react'
import { Checkbox } from '@ui'
import { cn } from '../../ui/lib/cn'
import type { TaskItem, TaskStatus } from '@shared/plan-format'

const NEXT: Record<TaskStatus, TaskStatus> = { todo: 'doing', doing: 'done', done: 'todo' }
const CHECKED: Record<TaskStatus, boolean | 'indeterminate'> = {
  todo: false,
  doing: 'indeterminate',
  done: true
}

export const TaskList = memo(function TaskList({
  items,
  onToggle
}: {
  items: TaskItem[]
  onToggle: (index: number, next: TaskStatus) => void
}): JSX.Element {
  return (
    <div className="tasks my-[18px]">
      {items.map((it, i) => (
        <div
          key={i}
          className="flex w-full cursor-pointer items-center gap-[11px] border-b border-line bg-none py-[9px] text-left font-ui text-[14.5px]"
        >
          <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-[11px]">
            <Checkbox
              aria-label={it.label}
              checked={CHECKED[it.status]}
              onCheckedChange={() => onToggle(i, NEXT[it.status])}
            />
            <span className={cn('flex-1', it.status === 'done' && 'text-ink-soft line-through')}>
              {it.label}
            </span>
          </label>
          <span className="text-[11px] font-medium text-ink-soft">{it.status}</span>
        </div>
      ))}
    </div>
  )
})
