import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { TaskList } from './TaskList'
import type { TaskItem } from '@shared/plan-format'

const items: TaskItem[] = [
  { label: 'done one', status: 'done' },
  { label: 'todo two', status: 'todo' }
]

describe('TaskList', () => {
  it('renders each task label and status', () => {
    render(<TaskList items={items} onToggle={() => {}} />)
    expect(screen.getByText('done one')).toBeInTheDocument()
    expect(screen.getByText('todo two')).toBeInTheDocument()
  })

  it('cycles status on click: todo -> doing', () => {
    const onToggle = vi.fn()
    render(<TaskList items={items} onToggle={onToggle} />)
    fireEvent.click(screen.getByRole('button', { name: /todo two/ }))
    expect(onToggle).toHaveBeenCalledWith(1, 'doing')
  })

  it('cycles status on click: done -> todo', () => {
    const onToggle = vi.fn()
    render(<TaskList items={items} onToggle={onToggle} />)
    fireEvent.click(screen.getByRole('button', { name: /done one/ }))
    expect(onToggle).toHaveBeenCalledWith(0, 'todo')
  })
})
