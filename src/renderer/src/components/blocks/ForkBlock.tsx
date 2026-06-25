import { ToggleGroup, ToggleGroupItem } from '@ui'
import type { ForkOption } from '@shared/plan-format'

export function ForkBlock({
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
      {why && <div className="fork-why">✦ {why}</div>}
    </div>
  )
}
