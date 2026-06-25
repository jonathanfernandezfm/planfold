import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TaskList } from './TaskList'
import type { TaskItem } from '@shared/plan-format'

const items: TaskItem[] = [
  { label: 'first task', status: 'todo' },
  { label: 'second task', status: 'doing' },
  { label: 'third task', status: 'done' }
]

describe('TaskList', () => {
  it('renders each task label and status', () => {
    render(<TaskList items={items} onToggle={() => {}} />)
    expect(screen.getByText('first task')).toBeInTheDocument()
    expect(screen.getByText('second task')).toBeInTheDocument()
    expect(screen.getByText('third task')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /first task/i })).toHaveAttribute(
      'data-state',
      'unchecked'
    )
    expect(screen.getByRole('checkbox', { name: /second task/i })).toHaveAttribute(
      'data-state',
      'indeterminate'
    )
    expect(screen.getByRole('checkbox', { name: /third task/i })).toHaveAttribute(
      'data-state',
      'checked'
    )
  })

  it('cycles status on click: todo -> doing', async () => {
    const user = userEvent.setup()
    const onToggle = vi.fn()
    render(<TaskList items={items} onToggle={onToggle} />)
    await user.click(screen.getByRole('checkbox', { name: /first task/i }))
    expect(onToggle).toHaveBeenCalledWith(0, 'doing')
  })

  it('cycles status on click: done -> todo', () => {
    const onToggle = vi.fn()
    render(<TaskList items={items} onToggle={onToggle} />)
    fireEvent.click(screen.getByRole('checkbox', { name: /third task/ }))
    expect(onToggle).toHaveBeenCalledWith(2, 'todo')
  })

  it('toggles when clicking the label text', async () => {
    const user = userEvent.setup()
    const onToggle = vi.fn()
    render(<TaskList items={items} onToggle={onToggle} />)
    await user.click(screen.getByText('second task'))
    expect(onToggle).toHaveBeenCalledWith(1, 'done')
  })
})
