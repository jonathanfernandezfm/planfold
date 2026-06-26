import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CriteriaBlock } from './CriteriaBlock'
import type { CriteriaItem } from '@shared/plan-format'

const items: CriteriaItem[] = [
  { label: 'Session expires after 15 min idle', met: false },
  { label: 'useAuth returns null until hydrated', met: true }
]

describe('CriteriaBlock', () => {
  it('renders the header and each criteria label with its checkbox state', () => {
    render(<CriteriaBlock items={items} onToggle={() => {}} />)
    expect(screen.getByText('Acceptance criteria')).toBeInTheDocument()
    expect(screen.getByText('Session expires after 15 min idle')).toBeInTheDocument()
    expect(screen.getByText('useAuth returns null until hydrated')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /session expires/i })).toHaveAttribute(
      'data-state',
      'unchecked'
    )
    expect(screen.getByRole('checkbox', { name: /useauth returns/i })).toHaveAttribute(
      'data-state',
      'checked'
    )
  })

  it('fires onToggle with (index, !met) when an unmet item is clicked', async () => {
    const user = userEvent.setup()
    const onToggle = vi.fn()
    render(<CriteriaBlock items={items} onToggle={onToggle} />)
    await user.click(screen.getByRole('checkbox', { name: /session expires/i }))
    expect(onToggle).toHaveBeenCalledWith(0, true)
  })

  it('fires onToggle with (index, !met) when a met item is clicked', async () => {
    const user = userEvent.setup()
    const onToggle = vi.fn()
    render(<CriteriaBlock items={items} onToggle={onToggle} />)
    await user.click(screen.getByRole('checkbox', { name: /useauth returns/i }))
    expect(onToggle).toHaveBeenCalledWith(1, false)
  })
})
