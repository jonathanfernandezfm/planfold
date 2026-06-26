import { memo } from 'react'
import { Checkbox } from '@ui'
import { CheckCircle } from 'iconoir-react'
import type { CriteriaItem } from '@shared/plan-format'

export const CriteriaBlock = memo(function CriteriaBlock({
  items,
  onToggle
}: {
  items: CriteriaItem[]
  onToggle: (index: number, next: boolean) => void
}): JSX.Element {
  return (
    <div className="criteria">
      <div className="crit-h">
        <CheckCircle width={15} height={15} aria-hidden />
        <span className="crit-h-lbl">Acceptance criteria</span>
      </div>
      <div className="crit-list">
        {items.map((it, i) => (
          <label key={i} className={'crit-row' + (it.met ? ' met' : '')}>
            <Checkbox
              aria-label={it.label}
              checked={it.met}
              onCheckedChange={() => onToggle(i, !it.met)}
            />
            <span className="crit-label">{it.label}</span>
          </label>
        ))}
      </div>
    </div>
  )
})
