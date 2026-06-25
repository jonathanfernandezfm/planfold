import * as React from 'react'
import * as RD from '@radix-ui/react-dropdown-menu'
import { cn } from './lib/cn'

export const DropdownMenu = RD.Root
export const DropdownMenuTrigger = RD.Trigger

export function DropdownMenuContent({
  className,
  align = 'start',
  sideOffset = 8,
  ...props
}: React.ComponentPropsWithoutRef<typeof RD.Content>): JSX.Element {
  return (
    <RD.Portal>
      <RD.Content
        align={align}
        sideOffset={sideOffset}
        className={cn(
          'z-30 flex min-w-[150px] flex-col gap-0.5 rounded-xl border border-line bg-card p-1.5 shadow-[0_14px_36px_rgba(30,27,23,0.16)]',
          className
        )}
        {...props}
      />
    </RD.Portal>
  )
}

export interface DropdownMenuItemProps extends React.ComponentPropsWithoutRef<typeof RD.Item> {
  active?: boolean
}

export function DropdownMenuItem({
  className,
  active,
  ...props
}: DropdownMenuItemProps): JSX.Element {
  return (
    <RD.Item
      className={cn(
        'cursor-pointer select-none rounded-lg px-2.5 py-1.5 text-[12.5px] text-ink outline-none data-[highlighted]:bg-[#F1EEE8]',
        active && 'font-semibold text-accent',
        className
      )}
      {...props}
    />
  )
}

export function DropdownMenuSeparator({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof RD.Separator>): JSX.Element {
  return <RD.Separator className={cn('my-1 h-px bg-line', className)} {...props} />
}
