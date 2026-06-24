import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Prose } from './Prose'

describe('Prose', () => {
  it('renders markdown headings and text', () => {
    render(<Prose markdown={'# Hello\n\nsome **bold** body'} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Hello' })).toBeInTheDocument()
    expect(screen.getByText('bold')).toBeInTheDocument()
  })
})
