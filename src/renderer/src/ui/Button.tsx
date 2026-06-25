import { forwardRef } from 'react'
import { Primitive } from '@radix-ui/react-primitive'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from './lib/cn'

const button = cva(
  'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full font-ui font-medium transition-opacity disabled:cursor-default disabled:opacity-40',
  {
    variants: {
      variant: {
        primary: 'bg-accent text-white hover:opacity-90',
        ghost:
          'border border-line bg-paper text-ink-soft hover:bg-[var(--hover-bg)] hover:text-ink',
        danger:
          'border border-[var(--danger-border)] bg-card text-[var(--danger-text)] hover:bg-[var(--danger-bg)]'
      },
      size: {
        sm: 'px-3 py-1 text-xs',
        md: 'px-4 py-2 text-[13px]',
        icon: 'h-7 w-7 p-0 text-[13px]'
      }
    },
    defaultVariants: { variant: 'primary', size: 'md' }
  }
)

export interface ButtonProps
  extends React.ComponentPropsWithoutRef<typeof Primitive.button>, VariantProps<typeof button> {}

export const Button = forwardRef<React.ElementRef<typeof Primitive.button>, ButtonProps>(
  function Button({ className, variant, size, type = 'button', ...props }, ref) {
    return (
      <Primitive.button
        ref={ref}
        type={type}
        className={cn(button({ variant, size }), className)}
        {...props}
      />
    )
  }
)
