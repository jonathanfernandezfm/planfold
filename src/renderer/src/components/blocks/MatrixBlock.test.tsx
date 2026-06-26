import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MatrixBlock } from './MatrixBlock'
import type { MatrixOption } from '@shared/plan-format'

const criteria = ['simplicity', 'SSR-fit', 'refactor-cost']
const options: MatrixOption[] = [
  { id: 'store', text: 'Store + selector', cells: ['high', 'low', 'med'] },
  { id: 'context', text: 'Context + hook', cells: ['high', 'high', 'low'] },
  { id: 'url', text: 'URL + loader', cells: ['low', 'high', 'high'] }
]

describe('MatrixBlock', () => {
  it('renders the question caption, criteria headers, and each option/cell', () => {
    render(
      <MatrixBlock question="Auth state location?" criteria={criteria} options={options} onPick={() => {}} />
    )
    expect(screen.getByText('Auth state location?')).toBeInTheDocument()
    expect(screen.getByText('simplicity')).toBeInTheDocument()
    expect(screen.getByText('SSR-fit')).toBeInTheDocument()
    expect(screen.getByText('Store + selector')).toBeInTheDocument()
    expect(screen.getAllByText('high').length).toBeGreaterThan(0)
  })

  it('highlights the winner row and marks it aria-pressed', () => {
    render(
      <MatrixBlock
        question="Q?"
        criteria={criteria}
        options={options}
        winner="context"
        onPick={() => {}}
      />
    )
    const contextButton = screen.getByText('Context + hook').closest('button')!
    expect(contextButton).toHaveAttribute('aria-pressed', 'true')
    expect(contextButton.closest('tr')).toHaveClass('winner')
  })

  it('fires onPick with the option id when an option header is clicked', async () => {
    const user = userEvent.setup()
    const onPick = vi.fn()
    render(<MatrixBlock question="Q?" criteria={criteria} options={options} onPick={onPick} />)
    await user.click(screen.getByText('URL + loader'))
    expect(onPick).toHaveBeenCalledWith('url')
  })
})
