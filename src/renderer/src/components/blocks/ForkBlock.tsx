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
  return (
    <div className="fork">
      <div className="fork-h">
        <span className="lbl">Fork</span>
        <span className="q">{question}</span>
      </div>
      <div className="fork-opts">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            className={'opt' + (o.selected ? ' sel' : '')}
            aria-pressed={o.selected}
            onClick={() => onSelect(o.id)}
          >
            <span className="ot">
              {o.text}
              <span className="tick" />
            </span>
          </button>
        ))}
      </div>
      {why && <div className="fork-why">✦ {why}</div>}
    </div>
  )
}
