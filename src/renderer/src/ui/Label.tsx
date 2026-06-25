import * as React from 'react'
import * as RLabel from '@radix-ui/react-label'
import { cn } from './lib/cn'

export function Label({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof RLabel.Root>): JSX.Element {
  return <RLabel.Root className={cn('font-ui text-[13px] text-ink', className)} {...props} />
}
