import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { Button } from './Button'

describe('Button', () => {
  it('renders its children and fires onClick', () => {
    const onClick = vi.fn()
    render(<Button onClick={onClick}>Save</Button>)
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('applies the danger variant styling', () => {
    render(<Button variant="danger">Delete</Button>)
    expect(screen.getByRole('button', { name: 'Delete' }).className).toContain(
      'text-[var(--danger-text)]'
    )
  })

  it('forwards disabled and merges a custom className', () => {
    render(
      <Button disabled className="w-full">
        X
      </Button>
    )
    const btn = screen.getByRole('button', { name: 'X' })
    expect(btn).toBeDisabled()
    expect(btn.className).toContain('w-full')
  })

  it('defaults type to button', () => {
    render(<Button>Go</Button>)
    expect(screen.getByRole('button', { name: 'Go' })).toHaveAttribute('type', 'button')
  })

  it('uses the pointer cursor for enabled buttons', () => {
    render(<Button>Open</Button>)
    expect(screen.getByRole('button', { name: 'Open' }).className).toContain('cursor-pointer')
  })

  it('supports Radix asChild composition', () => {
    render(
      <Button asChild>
        <a href="#plan">Open plan</a>
      </Button>
    )
    const link = screen.getByRole('link', { name: 'Open plan' })
    expect(link).toHaveAttribute('href', '#plan')
    expect(link.className).toContain('inline-flex')
  })
})
