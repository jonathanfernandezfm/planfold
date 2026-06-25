import { forwardRef } from 'react'
import { cn } from './lib/cn'

export interface SegmentedOption {
  value: string
  label: string
}

export interface SegmentedControlProps {
  options: SegmentedOption[]
  value: string
  onChange: (value: string) => void
  ariaLabel: string
  className?: string
}

export const SegmentedControl = forwardRef<HTMLDivElement, SegmentedControlProps>(
  function SegmentedControl({ options, value, onChange, ariaLabel, className }, ref) {
    return (
      <div
        ref={ref}
        role="radiogroup"
        aria-label={ariaLabel}
        className={cn(
          'inline-flex gap-[3px] rounded-[10px] border border-line bg-card p-[3px]',
          className
        )}
      >
        {options.map((o) => {
          const selected = o.value === value
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => {
                if (!selected) onChange(o.value)
              }}
              className={cn(
                'cursor-pointer rounded-[7px] px-[15px] py-[7px] font-ui text-[12.5px] transition-colors',
                'outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-0',
                selected
                  ? 'bg-accent-soft font-medium text-accent'
                  : 'text-ink-soft hover:text-ink'
              )}
            >
              {o.label}
            </button>
          )
        })}
      </div>
    )
  }
)
