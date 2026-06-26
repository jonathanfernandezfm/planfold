import { memo } from 'react'
import { Check } from 'iconoir-react'
import { cn } from '../../ui/lib/cn'
import type { MatrixOption } from '@shared/plan-format'

const CELL = 'border border-line px-[10px] py-2 text-left align-top'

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
    <div className="matrix my-[18px]">
      {question && (
        <div className="mb-[10px] font-mono text-[11px] font-semibold uppercase tracking-[0.02em] text-ink-soft">
          {question}
        </div>
      )}
      <table className="w-full border-collapse font-ui text-sm">
        <thead>
          <tr>
            <th className={cn(CELL, 'bg-card text-[11px] font-semibold text-ink-soft')} scope="col">
              Option
            </th>
            {criteria.map((c, i) => (
              <th
                key={i}
                scope="col"
                className={cn(CELL, 'bg-card text-[11px] font-semibold capitalize text-ink-soft')}
              >
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {options.map((o) => {
            const isWinner = o.id === winner
            return (
              <tr key={o.id} className={cn(isWinner && 'winner bg-hover')}>
                <th scope="row" className={cn(CELL, 'w-[36%] font-medium')}>
                  <button
                    type="button"
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-[6px] border-none bg-none p-0 text-left font-[inherit] text-sm text-ink',
                      isWinner && 'font-semibold text-accent'
                    )}
                    onClick={() => onPick(o.id)}
                    aria-pressed={isWinner}
                  >
                    <span>{o.text}</span>
                    {isWinner && <Check width={14} height={14} aria-hidden />}
                  </button>
                </th>
                {criteria.map((_, i) => (
                  <td key={i} className={cn(CELL, 'text-ink-soft')}>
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
