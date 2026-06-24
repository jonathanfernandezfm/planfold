import { useState } from 'react'

export function NewPlanComposer({ onSubmit }: { onSubmit: (task: string) => void }): JSX.Element {
  const [task, setTask] = useState('')
  const trimmed = task.trim()
  return (
    <div className="composer">
      <h2 className="composer-title">New plan</h2>
      <textarea
        className="composer-input"
        placeholder="Describe the task to plan…"
        value={task}
        onChange={(e) => setTask(e.target.value)}
      />
      <button
        type="button"
        className="composer-go"
        disabled={trimmed === ''}
        onClick={() => onSubmit(trimmed)}
      >
        Generate plan
      </button>
    </div>
  )
}
