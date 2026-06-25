import { forwardRef } from 'react'
import { Primitive } from '@radix-ui/react-primitive'
import { cn } from './lib/cn'

export interface TextFieldProps
  extends React.ComponentPropsWithoutRef<typeof Primitive.input> {}

export const TextField = forwardRef<React.ElementRef<typeof Primitive.input>, TextFieldProps>(
  function TextField({ className, ...props }, ref) {
    return (
      <Primitive.input
        ref={ref}
        className={cn(
          'w-full rounded-lg border border-accent bg-card px-2 py-1 font-ui text-[13px] text-ink outline-none placeholder:text-ink-soft disabled:opacity-50',
          className
        )}
        {...props}
      />
    )
  }
)
