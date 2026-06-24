import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { DraftBar } from './DraftBar'

describe('DraftBar', () => {
  it('shows a Stop button while drafting and calls onCancel', () => {
    const onCancel = vi.fn()
    render(<DraftBar status="drafting" model="claude-opus-4-8 · local" onCancel={onCancel} />)
    expect(screen.getByText('Drafting plan…')).toBeInTheDocument()
    expect(screen.getByText('claude-opus-4-8 · local')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect(onCancel).toHaveBeenCalled()
  })

  it('shows completion and hides Stop when done', () => {
    render(<DraftBar status="done" model="m" onCancel={() => {}} />)
    expect(screen.getByText('Draft complete')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull()
  })
})
