import { forwardRef } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from './lib/cn'

const button = cva(
  'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full font-ui font-medium transition-opacity disabled:cursor-default disabled:opacity-40',
  {
    variants: {
      variant: {
        primary: 'bg-accent text-white hover:opacity-90',
        ghost: 'border border-line bg-paper text-ink-soft hover:bg-[#F1EEE8] hover:text-ink',
        danger: 'border border-[#eccaca] bg-white text-[#a23b3b] hover:bg-[#fdf5f5]'
      },
      size: {
        sm: 'px-3 py-1 text-xs',
        md: 'px-4 py-2 text-[13px]'
      }
    },
    defaultVariants: { variant: 'primary', size: 'md' }
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof button> {}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, type = 'button', ...props },
  ref
) {
  return (
    <button ref={ref} type={type} className={cn(button({ variant, size }), className)} {...props} />
  )
})
