import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { TextField } from './TextField'

describe('TextField', () => {
  it('renders a textbox and forwards value changes', () => {
    render(<TextField aria-label="Name" defaultValue="Old" />)
    const input = screen.getByRole('textbox', { name: 'Name' })
    fireEvent.change(input, { target: { value: 'New' } })
    expect(input).toHaveValue('New')
  })
})
