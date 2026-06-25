import * as React from 'react'
import * as RTooltip from '@radix-ui/react-tooltip'
import { cn } from './lib/cn'

export const TooltipProvider = RTooltip.Provider
export const Tooltip = RTooltip.Root
export const TooltipTrigger = RTooltip.Trigger

export function TooltipContent({
  className,
  sideOffset = 6,
  ...props
}: React.ComponentPropsWithoutRef<typeof RTooltip.Content>): JSX.Element {
  return (
    <RTooltip.Portal>
      <RTooltip.Content
        sideOffset={sideOffset}
        className={cn(
          'z-50 rounded-lg bg-ink px-2.5 py-1.5 text-xs text-paper shadow-[0_8px_20px_rgba(30,27,23,0.18)]',
          className
        )}
        {...props}
      />
    </RTooltip.Portal>
  )
}
