import * as React from 'react'
import * as RC from '@radix-ui/react-context-menu'
import { cn } from './lib/cn'

export const ContextMenu = RC.Root
export const ContextMenuTrigger = RC.Trigger
export const ContextMenuSub = RC.Sub
export function ContextMenuSubTrigger({
  className,
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof RC.SubTrigger>): JSX.Element {
  return (
    <RC.SubTrigger
      className={cn(
        'flex cursor-pointer select-none items-center justify-between rounded-lg px-2.5 py-1.5 text-[12.5px] text-ink outline-none data-[highlighted]:bg-[var(--hover-bg)] data-[state=open]:bg-[var(--hover-bg)]',
        className
      )}
      {...props}
    >
      {children}
      <span aria-hidden style={{ opacity: 0.4, paddingLeft: '8px' }}>
        ›
      </span>
    </RC.SubTrigger>
  )
}

export function ContextMenuContent({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof RC.Content>): JSX.Element {
  return (
    <RC.Portal>
      <RC.Content
        className={cn(
          'z-40 flex min-w-[160px] flex-col gap-0.5 rounded-xl border border-line bg-card p-1.5 shadow-[var(--shadow-popover)]',
          className
        )}
        {...props}
      />
    </RC.Portal>
  )
}

export interface ContextMenuItemProps extends React.ComponentPropsWithoutRef<typeof RC.Item> {
  danger?: boolean
}

export function ContextMenuItem({
  className,
  danger,
  ...props
}: ContextMenuItemProps): JSX.Element {
  return (
    <RC.Item
      className={cn(
        'cursor-pointer select-none rounded-lg px-2.5 py-1.5 text-[12.5px] text-ink outline-none data-[highlighted]:bg-[var(--hover-bg)]',
        danger && 'text-[var(--danger-text)]',
        className
      )}
      {...props}
    />
  )
}

export function ContextMenuSeparator({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof RC.Separator>): JSX.Element {
  return <RC.Separator className={cn('my-1 h-px bg-line', className)} {...props} />
}

export function ContextMenuSubPanel({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof RC.SubContent>): JSX.Element {
  return (
    <RC.Portal>
      <RC.SubContent
        className={cn(
          'z-50 flex min-w-[160px] flex-col gap-0.5 rounded-xl border border-line bg-card p-1.5 shadow-[var(--shadow-popover)]',
          className
        )}
        {...props}
      />
    </RC.Portal>
  )
}
