import { memo } from 'react'
import { Check } from 'iconoir-react'
import type { MatrixOption } from '@shared/plan-format'

export const MatrixBlock = memo(function MatrixBlock({
  question,
  criteria,
  options,
  winner,
  onPick
}: {
  question: string
  criteria: string[]
  options: MatrixOption[]
  winner?: string
  onPick: (optionId: string) => void
}): JSX.Element {
  return (
    <div className="matrix">
      {question && <div className="matrix-q">{question}</div>}
      <table className="matrix-table">
        <thead>
          <tr>
            <th className="matrix-corner" scope="col">
              Option
            </th>
            {criteria.map((c, i) => (
              <th key={i} scope="col" className="matrix-crit">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {options.map((o) => {
            const isWinner = o.id === winner
            return (
              <tr key={o.id} className={isWinner ? 'matrix-opt winner' : 'matrix-opt'}>
                <th scope="row" className="matrix-opt-head">
                  <button
                    type="button"
                    className="matrix-pick"
                    onClick={() => onPick(o.id)}
                    aria-pressed={isWinner}
                  >
                    <span className="matrix-opt-text">{o.text}</span>
                    {isWinner && (
                      <Check className="matrix-mark" width={14} height={14} aria-hidden />
                    )}
                  </button>
                </th>
                {criteria.map((_, i) => (
                  <td key={i} className="matrix-cell">
                    {o.cells[i] ?? ''}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
})
