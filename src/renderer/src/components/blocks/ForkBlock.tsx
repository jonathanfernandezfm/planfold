import { memo } from 'react'
import { ToggleGroup, ToggleGroupItem } from '@ui'
import { Spark } from 'iconoir-react'
import type { ForkOption } from '@shared/plan-format'

export const ForkBlock = memo(function ForkBlock({
  question,
  options,
  why,
  onSelect
}: {
  question: string
  options: ForkOption[]
  why?: string
  onSelect: (optionId: string) => void
}): JSX.Element {
  const selected = options.find((o) => o.selected)?.id ?? ''

  return (
    <div className="fork">
      <div className="fork-h">
        <span className="lbl">Fork</span>
        <span className="q">{question}</span>
      </div>
      <ToggleGroup
        type="single"
        value={selected}
        onValueChange={(value) => {
          if (value) onSelect(value)
        }}
        className="fork-opts"
      >
        {options.map((o) => (
          <ToggleGroupItem key={o.id} value={o.id} className={'opt' + (o.selected ? ' sel' : '')}>
            <span className="ot">
              {o.text}
              <span className="tick" />
            </span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {why && (
        <div className="fork-why" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <Spark width={12} height={12} aria-hidden /> {why}
        </div>
      )}
    </div>
  )
})
