import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { TitleBar } from './TitleBar'

describe('TitleBar', () => {
  it('renders the draggable strip with an accessible label', () => {
    render(<TitleBar />)
    const bar = screen.getByRole('separator', { name: 'Window drag region' })
    expect(bar).toHaveClass('titlebar')
  })
})
