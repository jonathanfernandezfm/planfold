import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { Textarea } from './Textarea'

describe('Textarea', () => {
  it('renders a multiline textbox and accepts className overrides', () => {
    render(<Textarea aria-label="Prompt" className="min-h-10" defaultValue="Draft" />)
    const input = screen.getByRole('textbox', { name: 'Prompt' })
    fireEvent.change(input, { target: { value: 'Final' } })
    expect(input).toHaveValue('Final')
    expect(input.className).toContain('min-h-10')
  })
})
