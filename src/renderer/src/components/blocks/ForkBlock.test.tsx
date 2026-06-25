import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ForkBlock } from './ForkBlock'
import type { ForkOption } from '@shared/plan-format'

const options: ForkOption[] = [
  { id: 'store', text: 'Store + selector', selected: false },
  { id: 'context', text: 'Context + hook', selected: true }
]

describe('ForkBlock', () => {
  it('renders the question and options and marks the selected one', () => {
    render(<ForkBlock question="Where?" options={options} onSelect={() => {}} />)
    expect(screen.getByText('Where?')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Context \+ hook/ })).toHaveAttribute(
      'aria-checked',
      'true'
    )
    expect(screen.getByRole('radio', { name: /Store \+ selector/ })).toHaveAttribute(
      'aria-checked',
      'false'
    )
  })

  it('calls onSelect with the option id when clicked', () => {
    const onSelect = vi.fn()
    render(<ForkBlock question="Where?" options={options} onSelect={onSelect} />)
    fireEvent.click(screen.getByRole('radio', { name: /Store \+ selector/ }))
    expect(onSelect).toHaveBeenCalledWith('store')
  })
})
