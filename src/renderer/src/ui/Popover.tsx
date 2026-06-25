import * as React from 'react'
import * as RPopover from '@radix-ui/react-popover'
import { cn } from './lib/cn'

export const Popover = RPopover.Root
export const PopoverTrigger = RPopover.Trigger
export const PopoverClose = RPopover.Close

export function PopoverContent({
  className,
  align = 'start',
  side = 'top',
  sideOffset = 8,
  ...props
}: React.ComponentPropsWithoutRef<typeof RPopover.Content>): JSX.Element {
  return (
    <RPopover.Portal>
      <RPopover.Content
        align={align}
        side={side}
        sideOffset={sideOffset}
        className={cn(
          'z-30 flex min-w-[150px] flex-col rounded-xl border border-line bg-card p-1.5 shadow-[0_14px_36px_rgba(30,27,23,0.16)] outline-none',
          className
        )}
        {...props}
      />
    </RPopover.Portal>
  )
}
