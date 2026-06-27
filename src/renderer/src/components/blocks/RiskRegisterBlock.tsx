import { memo } from 'react'
import { WarningTriangle } from 'iconoir-react'
import { cn } from '../../ui/lib/cn'
import type { RiskItem } from '@shared/plan-format'

const SEVERITY_CLASS: Record<RiskItem['severity'], string> = {
  high: 'text-danger',
  med: 'text-ink-soft',
  low: 'text-ink-soft'
}

export const RiskRegisterBlock = memo(function RiskRegisterBlock({
  items
}: {
  items: RiskItem[]
}): JSX.Element {
  return (
    <div className="risks my-[18px]">
      <div className="mb-[10px] flex items-center gap-[7px] text-ink-soft">
        <WarningTriangle className="shrink-0" width={15} height={15} aria-hidden />
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.02em]">
          Risk register
        </span>
      </div>
      <div className="flex flex-col gap-1">
        {items.map((it, i) => (
          <div
            key={i}
            className="flex items-start gap-3 border-b border-line py-[9px] font-ui text-[14.5px]"
          >
            {it.id && (
              <span className="shrink-0 pt-[2px] font-mono text-[12px] text-ink-soft">
                #{it.id}
              </span>
            )}
            <span className="min-w-0 flex-1 text-ink">{it.title}</span>
            <span
              className={cn(
                'shrink-0 font-mono text-[11px] font-semibold uppercase tracking-[0.02em]',
                SEVERITY_CLASS[it.severity]
              )}
            >
              {it.severity}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
})
