import type { Activity } from '@shared/agent'

export function LiveActivityCard({ activities }: { activities: Activity[] }): JSX.Element | null {
  if (activities.length === 0) return null
  const recent = activities.slice(-4)
  return (
    <div className="actcard">
      <div className="trail">
        {recent.map((activity, i) => (
          <div key={i} className={'act' + (i === recent.length - 1 ? ' now' : ' done')}>
            <span className="act-kind">{activity.kind}</span>
            <span className="act-detail">{activity.detail || activity.tool}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
