import * as React from 'react'
import { Button } from './Button'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem
} from './DropdownMenu'
import { NavArrowDown, Check } from 'iconoir-react'

export interface SingleSelectOption {
  value: string
  label: string
  icon?: React.ReactNode
}

export interface SingleSelectProps {
  options: SingleSelectOption[]
  value: string
  onValueChange: (value: string) => void
  ariaLabel: string
  /** Override the trigger button entirely (e.g. the header status .pill). */
  trigger?: React.ReactNode
  align?: 'start' | 'center' | 'end'
  /** Render a trailing check on the selected option (matches context-menu pickers). */
  showCheck?: boolean
  /** Extra class names applied to the dropdown content element (e.g. max-h-[280px] overflow-y-auto). */
  contentClassName?: string
}

export function SingleSelect({
  options,
  value,
  onValueChange,
  ariaLabel,
  trigger,
  align = 'start',
  showCheck = false,
  contentClassName
}: SingleSelectProps): JSX.Element {
  const selected = options.find((o) => o.value === value)
  const selectedLabel = selected?.label ?? value
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {trigger ?? (
          <Button type="button" variant="ghost" size="sm">
            {selected?.icon}
            {selectedLabel}
            <NavArrowDown width={11} height={11} aria-hidden className="opacity-60" />
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className={contentClassName}>
        {options.map((o) => (
          <DropdownMenuItem
            key={o.value}
            active={o.value === value}
            onSelect={() => onValueChange(o.value)}
          >
            <span className="inline-flex items-center gap-2">
              {o.icon}
              {o.label}
              {showCheck && o.value === value && (
                <Check width={12} height={12} aria-hidden className="opacity-60" />
              )}
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
