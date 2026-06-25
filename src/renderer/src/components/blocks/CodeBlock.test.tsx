import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { CodeBlock } from './CodeBlock'

const diff = ['-export function useAuth(): Token { return singleton }', '+export function useAuth(): AuthState {', '  // ctx', '+}'].join('\n')

describe('CodeBlock', () => {
  let writeText: ReturnType<typeof vi.fn>
  beforeEach(() => {
    writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
      writable: true
    })
  })

  it('classes each line add/del/ctx by leading marker', () => {
    const { container } = render(<CodeBlock diff={diff} />)
    const lines = container.querySelectorAll('.code-line')
    expect(lines).toHaveLength(4)
    expect(lines[0]).toHaveClass('del')
    expect(lines[1]).toHaveClass('add')
    expect(lines[2]).toHaveClass('ctx')
    expect(lines[3]).toHaveClass('add')
  })

  it('renders title and lang when provided', () => {
    render(<CodeBlock lang="ts" title="useAuth signature" diff={diff} />)
    expect(screen.getByText('useAuth signature')).toBeInTheDocument()
    expect(screen.getByText('ts')).toBeInTheDocument()
  })

  it('copies the diff to the clipboard on click', () => {
    render(<CodeBlock diff={diff} />)
    fireEvent.click(screen.getByRole('button', { name: /copy diff/i }))
    expect(writeText).toHaveBeenCalledWith(diff)
  })
})
