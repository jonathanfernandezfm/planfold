import { useState } from 'react'
import type { Activity } from '@shared/agent'

export function InlineActivity({
  activities,
  thinking
}: {
  activities: Activity[]
  thinking: string
}): JSX.Element | null {
  const [open, setOpen] = useState(false)
  if (activities.length === 0 && thinking === '') return null

  const current = activities[activities.length - 1]
  const summary = current ? `${current.kind} ${current.detail || current.tool}` : 'thinking…'

  return (
    <div className={'inline-activity' + (open ? ' open' : '')}>
      <button type="button" className="ia-line" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="ia-spark">✦</span>
        <span className="ia-summary">{summary}</span>
        <span className="ia-chevron">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="ia-panel">
          {thinking !== '' && (
            <div className="ia-section">
              <div className="ia-h">Thinking</div>
              <pre className="ia-thinking">{thinking}</pre>
            </div>
          )}
          {activities.length > 0 && (
            <div className="ia-section">
              <div className="ia-h">Actions</div>
              <ul className="ia-actions">
                {activities.map((a, i) => (
                  <li key={i}>
                    <span className="ia-kind">{a.kind}</span> {a.detail || a.tool}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
