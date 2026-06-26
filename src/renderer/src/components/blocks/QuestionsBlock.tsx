import { memo } from 'react'
import { Button } from '@ui'
import { QuestionMark } from 'iconoir-react'
import type { QuestionItem } from '@shared/plan-format'

export const QuestionsBlock = memo(function QuestionsBlock({
  items,
  onToggle
}: {
  items: QuestionItem[]
  onToggle: (index: number, next: boolean) => void
}): JSX.Element {
  return (
    <div className="questions">
      <div className="q-h">
        <QuestionMark width={15} height={15} aria-hidden />
        <span className="q-h-lbl">Open questions</span>
      </div>
      <div className="q-list">
        {items.map((it, i) => (
          <div key={it.id} className={'q-item' + (it.resolved ? ' resolved' : '')}>
            <span className="q-text">{it.text}</span>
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
