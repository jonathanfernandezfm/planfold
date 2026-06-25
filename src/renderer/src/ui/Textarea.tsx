import { forwardRef } from 'react'
import { cn } from './lib/cn'

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea({ className, ...props }, ref) {
    return (
      <textarea
        ref={ref}
        className={cn(
          'w-full resize-none border-none bg-transparent font-ui text-[15px] leading-normal text-ink outline-none placeholder:text-ink-soft disabled:opacity-50',
          className
        )}
        {...props}
      />
    )
  }
)
