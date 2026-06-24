import type { TaskItem, TaskStatus } from '@shared/plan-format'

const NEXT: Record<TaskStatus, TaskStatus> = { todo: 'doing', doing: 'done', done: 'todo' }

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
        <button
          key={i}
          type="button"
          className={'task task-' + it.status}
          onClick={() => onToggle(i, NEXT[it.status])}
        >
          <span className={'box box-' + it.status} />
          <span className="task-label">{it.label}</span>
          <span className="tstat">{it.status}</span>
        </button>
      ))}
    </div>
  )
}
