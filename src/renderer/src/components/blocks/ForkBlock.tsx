import { memo } from 'react'
import { ToggleGroup, ToggleGroupItem } from '@ui'
import { Spark } from 'iconoir-react'
import { cn } from '../../ui/lib/cn'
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
    <div className="fork my-6 overflow-hidden rounded-[14px] border border-line bg-card">
      <div className="flex items-center gap-[9px] border-b border-line bg-subtle px-4 py-[13px]">
        <span className="text-[11px] font-semibold uppercase tracking-[0.09em] text-accent">
          Fork
        </span>
        <span className="text-sm font-medium">{question}</span>
      </div>
      <ToggleGroup
        type="single"
        value={selected}
        onValueChange={(value) => {
          if (value) onSelect(value)
        }}
        className="flex"
      >
        {options.map((o) => (
          <ToggleGroupItem
            key={o.id}
            value={o.id}
            className={cn(
              'flex-1 cursor-pointer border-0 border-r border-line bg-none px-[15px] py-[14px] text-left font-ui last:border-r-0 hover:bg-subtle',
              o.selected && 'bg-accent-soft'
            )}
          >
            <span className="flex items-center justify-between text-[13.5px] font-semibold">
              {o.text}
              <span
                className={cn(
                  'h-4 w-4 rounded-full border-[1.5px] border-line',
                  o.selected && 'border-accent bg-accent'
                )}
              />
            </span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {why && (
        <div className="flex items-center gap-1 border-t border-line bg-subtle px-4 py-[11px] text-[12.5px] text-ink-soft">
          <Spark width={12} height={12} aria-hidden /> {why}
        </div>
      )}
    </div>
  )
})
