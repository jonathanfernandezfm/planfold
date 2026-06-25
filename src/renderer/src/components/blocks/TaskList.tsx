import { Checkbox } from '@ui'
import type { TaskItem, TaskStatus } from '@shared/plan-format'

const NEXT: Record<TaskStatus, TaskStatus> = { todo: 'doing', doing: 'done', done: 'todo' }
const CHECKED: Record<TaskStatus, boolean | 'indeterminate'> = {
  todo: false,
  doing: 'indeterminate',
  done: true
}

export function TaskList({
  items,
  onToggle
}: {
  items: TaskItem[]
  onToggle: (index: number, next: TaskStatus) => void
}): JSX.Element {
  return (
    <div className="tasks">
      {items.map((it, i) => (
        <div key={i} className={'task task-' + it.status}>
          <Checkbox
            aria-label={it.label}
            checked={CHECKED[it.status]}
            onCheckedChange={() => onToggle(i, NEXT[it.status])}
          />
          <span className="task-label">{it.label}</span>
          <span className="tstat">{it.status}</span>
        </div>
      ))}
    </div>
  )
}
