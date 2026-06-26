import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { InlineActivity } from './InlineActivity'
import type { Activity } from '@shared/agent'

const activities: Activity[] = [
  { tool: 'Grep', kind: 'grep', detail: 'getSession(' },
  { tool: 'Read', kind: 'read', detail: 'auth/session.ts' }
]

describe('InlineActivity', () => {
  it('renders nothing with no activity and no thinking', () => {
    const { container } = render(<InlineActivity activities={[]} thinking="" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the latest activity as a single summary line and expands to thinking + actions', () => {
    render(<InlineActivity activities={activities} thinking={'reasoning text'} />)
    expect(screen.getByText(/auth\/session\.ts/)).toBeInTheDocument()
    expect(screen.queryByText('reasoning text')).toBeNull()
    fireEvent.click(screen.getByRole('button', { expanded: false }))
    expect(screen.getByText('reasoning text')).toBeInTheDocument()
    expect(screen.getByText(/getSession\(/)).toBeInTheDocument()
  })

  it('shows a settled "Thought process" summary when no longer active', () => {
    render(<InlineActivity activities={activities} thinking={'reasoning text'} active={false} />)
    expect(screen.getByText('Thought process')).toBeInTheDocument()
    expect(screen.queryByText(/auth\/session\.ts/)).toBeNull()
  })

  it('marks the thinking disclosure as collapsed by default', () => {
    render(<InlineActivity activities={[]} thinking={'reasoning text'} />)
    expect(screen.getByRole('button', { name: /thinking/i })).toHaveAttribute(
      'aria-expanded',
      'false'
    )
  })
})
