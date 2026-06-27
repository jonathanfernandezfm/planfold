import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { DecisionLogBlock } from './DecisionLogBlock'
import type { DecisionItem } from '@shared/plan-format'

const items: DecisionItem[] = [
  { id: '001', title: 'Adopt Postgres for the primary store', status: 'accepted' },
  { id: '002', title: 'Use Mongo — team lacks operational experience', status: 'rejected' },
  { id: '003', title: 'Default to REST until a gRPC need appears', status: 'proposed' }
]

describe('DecisionLogBlock', () => {
  it('renders the header and each decision title, id, and status', () => {
    render(<DecisionLogBlock items={items} />)
    expect(screen.getByText('Decision log')).toBeInTheDocument()
    expect(screen.getByText('Adopt Postgres for the primary store')).toBeInTheDocument()
    expect(screen.getByText('Use Mongo — team lacks operational experience')).toBeInTheDocument()
    expect(screen.getByText('Default to REST until a gRPC need appears')).toBeInTheDocument()
    expect(screen.getByText('#001')).toBeInTheDocument()
    expect(screen.getByText('#002')).toBeInTheDocument()
    expect(screen.getByText('accepted')).toBeInTheDocument()
    expect(screen.getByText('rejected')).toBeInTheDocument()
    expect(screen.getByText('proposed')).toBeInTheDocument()
  })

  it('applies the status color class per status', () => {
    const { container } = render(<DecisionLogBlock items={items} />)
    const accepted = screen.getByText('accepted')
    const rejected = screen.getByText('rejected')
    const proposed = screen.getByText('proposed')
    expect(accepted).toHaveClass('text-done')
    expect(rejected).toHaveClass('text-danger')
    expect(proposed).toHaveClass('text-ink-soft')
    // sanity: exactly three decision rows rendered
    expect(container.querySelectorAll('.decisions > div > div')).toHaveLength(3)
  })

  it('omits the id chip when id is empty', () => {
    render(<DecisionLogBlock items={[{ id: '', title: 'Undecided choice', status: 'proposed' }]} />)
    expect(screen.queryByText(/^#/)).not.toBeInTheDocument()
    expect(screen.getByText('Undecided choice')).toBeInTheDocument()
  })
})
