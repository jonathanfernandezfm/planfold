import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { LiveActivityCard } from './LiveActivityCard'
import type { Activity } from '@shared/agent'

const activities: Activity[] = [
  { tool: 'Grep', kind: 'grep', detail: 'getSession(' },
  { tool: 'Read', kind: 'read', detail: 'auth/session.ts' }
]

describe('LiveActivityCard', () => {
  it('renders nothing when there are no activities', () => {
    const { container } = render(<LiveActivityCard activities={[]} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows recent activity details with the last marked current', () => {
    render(<LiveActivityCard activities={activities} />)
    expect(screen.getByText('getSession(')).toBeInTheDocument()
    const current = screen.getByText('auth/session.ts').closest('.act')
    expect(current).toHaveClass('now')
  })
})
