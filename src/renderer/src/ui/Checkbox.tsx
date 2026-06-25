import * as React from 'react'
import * as RCheckbox from '@radix-ui/react-checkbox'
import { cn } from './lib/cn'

export const Checkbox = React.forwardRef<
  React.ElementRef<typeof RCheckbox.Root>,
  React.ComponentPropsWithoutRef<typeof RCheckbox.Root>
>(function Checkbox({ className, children, ...props }, ref) {
  return (
    <RCheckbox.Root
      ref={ref}
      className={cn(
        'inline-flex h-[17px] w-[17px] shrink-0 cursor-pointer items-center justify-center rounded-[5px] border-[1.5px] border-todo bg-transparent outline-none data-[state=checked]:border-done data-[state=checked]:bg-done data-[state=indeterminate]:border-doing data-[state=indeterminate]:bg-[var(--doing-soft)]',
        className
      )}
      {...props}
    >
      {children ?? <RCheckbox.Indicator className="h-2 w-2 rounded-sm bg-card" />}
    </RCheckbox.Root>
  )
})
