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
  avoidCollisions = true,
  collisionPadding,
  ...props
}: React.ComponentPropsWithoutRef<typeof RPopover.Content>): JSX.Element {
  // Default collision padding reserves enough space so popovers never slide
  // under the OS window-controls overlay (top-right, ~40 px tall on Win/Linux).
  // Callers can override per-axis by passing their own collisionPadding.
  const defaultCollisionPadding = { top: 48, right: 16, bottom: 8, left: 8 }
  return (
    <RPopover.Portal>
      <RPopover.Content
        align={align}
        side={side}
        sideOffset={sideOffset}
        avoidCollisions={avoidCollisions}
        collisionPadding={collisionPadding ?? defaultCollisionPadding}
        className={cn(
          'z-50 flex min-w-[150px] flex-col rounded-xl border border-line bg-card p-1.5 shadow-popover outline-none',
          className
        )}
        {...props}
      />
    </RPopover.Portal>
  )
}
