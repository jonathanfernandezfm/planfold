import * as React from 'react'
import * as RDialog from '@radix-ui/react-dialog'
import { Xmark } from 'iconoir-react'
import { cn } from './lib/cn'

export const Dialog = RDialog.Root
export const DialogTrigger = RDialog.Trigger
export const DialogClose = RDialog.Close

export function DialogContent({
  className,
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof RDialog.Content>): JSX.Element {
  return (
    <RDialog.Portal>
      <RDialog.Overlay className="fixed inset-0 z-40 bg-black/30" />
      <RDialog.Content
        className={cn(
          'fixed left-1/2 top-1/2 z-50 w-[min(420px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-line bg-card p-5 shadow-[var(--shadow-dialog)]',
          className
        )}
        {...props}
      >
        <RDialog.Close className="absolute bg-transparent right-4 top-4 rounded-md p-0.5 text-ink-soft opacity-70 transition-opacity border-none hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Xmark className="h-4 w-4" />
          <span className="sr-only">Close</span>
        </RDialog.Close>
        {children}
      </RDialog.Content>
    </RDialog.Portal>
  )
}

export function DialogTitle({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof RDialog.Title>): JSX.Element {
  return (
    <RDialog.Title
      className={cn('font-read text-lg font-semibold text-ink mt-0', className)}
      {...props}
    />
  )
}

export function DialogDescription({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof RDialog.Description>): JSX.Element {
  return (
    <RDialog.Description className={cn('mt-1 text-[13px] text-ink-soft', className)} {...props} />
  )
}
