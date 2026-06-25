import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SegmentedControl } from './SegmentedControl'

const OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'high', label: 'High' }
]

describe('SegmentedControl', () => {
  it('renders labels and marks the selected option', () => {
    render(<SegmentedControl options={OPTIONS} value="high" onChange={() => {}} ariaLabel="x" />)
    const group = screen.getByRole('radiogroup', { name: 'x' })
    expect(group).toBeInTheDocument()
    const radios = screen.getAllByRole('radio')
    expect(radios).toHaveLength(2)
    expect(radios[0]).toHaveAttribute('aria-checked', 'false')
    expect(radios[1]).toHaveAttribute('aria-checked', 'true')
  })

  it('fires onChange with the clicked value and not for the selected one', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<SegmentedControl options={OPTIONS} value="high" onChange={onChange} ariaLabel="x" />)
    await user.click(screen.getByRole('radio', { name: 'Low' }))
    expect(onChange).toHaveBeenCalledWith('low')
    onChange.mockClear()
    await user.click(screen.getByRole('radio', { name: 'High' }))
    expect(onChange).not.toHaveBeenCalled()
  })
})
