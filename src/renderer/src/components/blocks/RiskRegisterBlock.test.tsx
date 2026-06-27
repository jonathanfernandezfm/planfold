import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { RiskRegisterBlock } from './RiskRegisterBlock'
import type { RiskItem } from '@shared/plan-format'

const items: RiskItem[] = [
  { id: '001', severity: 'high', title: 'Data loss — back up the vault before migration' },
  { id: '002', severity: 'med', title: 'Scope creep — strict change control' },
  { id: '003', severity: 'low', title: 'Timezone bugs — store timestamps in UTC' }
]

describe('RiskRegisterBlock', () => {
  it('renders the header and each risk title, id, and severity', () => {
    render(<RiskRegisterBlock items={items} />)
    expect(screen.getByText('Risk register')).toBeInTheDocument()
    expect(screen.getByText('Data loss — back up the vault before migration')).toBeInTheDocument()
    expect(screen.getByText('Scope creep — strict change control')).toBeInTheDocument()
    expect(screen.getByText('Timezone bugs — store timestamps in UTC')).toBeInTheDocument()
    expect(screen.getByText('#001')).toBeInTheDocument()
    expect(screen.getByText('#002')).toBeInTheDocument()
    expect(screen.getByText('high')).toBeInTheDocument()
    expect(screen.getByText('med')).toBeInTheDocument()
    expect(screen.getByText('low')).toBeInTheDocument()
  })

  it('applies the severity color class per severity', () => {
    const { container } = render(<RiskRegisterBlock items={items} />)
    const high = screen.getByText('high')
    const med = screen.getByText('med')
    const low = screen.getByText('low')
    expect(high).toHaveClass('text-danger')
    expect(med).toHaveClass('text-ink-soft')
    expect(low).toHaveClass('text-ink-soft')
    // sanity: exactly three risk rows rendered
    expect(container.querySelectorAll('.risks > div > div')).toHaveLength(3)
  })

  it('omits the id chip when id is empty', () => {
    render(
      <RiskRegisterBlock
        items={[{ id: '', severity: 'low', title: 'Unknown risk — no id assigned' }]}
      />
    )
    expect(screen.queryByText(/^#/)).not.toBeInTheDocument()
    expect(screen.getByText('Unknown risk — no id assigned')).toBeInTheDocument()
  })
})
