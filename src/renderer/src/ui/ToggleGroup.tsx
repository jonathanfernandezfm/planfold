import * as React from 'react'
import * as RToggleGroup from '@radix-ui/react-toggle-group'
import { cn } from './lib/cn'

export const ToggleGroup = RToggleGroup.Root

export function ToggleGroupItem({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof RToggleGroup.Item>): JSX.Element {
  return (
    <RToggleGroup.Item
      className={cn(
        'cursor-pointer border-none bg-transparent font-ui text-ink outline-none data-[state=on]:bg-accent-soft',
        className
      )}
      {...props}
    />
  )
}
