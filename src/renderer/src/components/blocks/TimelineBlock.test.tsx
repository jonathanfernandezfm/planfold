import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { TimelineBlock } from './TimelineBlock'
import type { TimelinePhase } from '@shared/plan-format'

const items: TimelinePhase[] = [
  { label: 'Discovery — user interviews', date: '2026-06-01', done: true },
  { label: 'Build core — implement the editor', date: '2026-07-01', done: false },
  { label: 'Launch', done: false }
]

describe('TimelineBlock', () => {
  it('renders the header and each phase label', () => {
    render(<TimelineBlock items={items} />)
    expect(screen.getByText('Timeline')).toBeInTheDocument()
    expect(screen.getByText('Discovery — user interviews')).toBeInTheDocument()
    expect(screen.getByText('Build core — implement the editor')).toBeInTheDocument()
    expect(screen.getByText('Launch')).toBeInTheDocument()
  })

  it('renders dates in mono for phases that have them', () => {
    render(<TimelineBlock items={items} />)
    expect(screen.getByText('2026-06-01')).toBeInTheDocument()
    expect(screen.getByText('2026-07-01')).toBeInTheDocument()
  })

  it('mutes + strikes done phases and uses a filled dot', () => {
    const { container } = render(<TimelineBlock items={items} />)
    const doneLabel = screen.getByText('Discovery — user interviews')
    expect(doneLabel).toHaveClass('line-through')
    expect(doneLabel).toHaveClass('text-ink-soft')
    const dots = container.querySelectorAll('.timeline ol > li > div > span[aria-hidden]')
    expect(dots).toHaveLength(3)
    expect(dots[0]).toHaveClass('bg-accent')
    expect(dots[1]).toHaveClass('border')
    expect(dots[2]).toHaveClass('border')
  })
})
