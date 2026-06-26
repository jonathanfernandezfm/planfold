import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QuestionsBlock } from './QuestionsBlock'
import type { QuestionItem } from '@shared/plan-format'

const items: QuestionItem[] = [
  { id: 'q1', text: 'Do we need server-side hydration of the token?', resolved: false },
  { id: 'q2', text: 'Should the context live at router root?', resolved: true }
]

describe('QuestionsBlock', () => {
  it('renders the header and each question text', () => {
    render(<QuestionsBlock items={items} onToggle={() => {}} />)
    expect(screen.getByText('Open questions')).toBeInTheDocument()
    expect(screen.getByText('Do we need server-side hydration of the token?')).toBeInTheDocument()
    expect(screen.getByText('Should the context live at router root?')).toBeInTheDocument()
  })

  it('shows Resolve on an open question and Reopen on a resolved one', () => {
    render(<QuestionsBlock items={items} onToggle={() => {}} />)
    expect(screen.getByRole('button', { name: 'Resolve' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reopen' })).toBeInTheDocument()
  })

  it('fires onToggle with (index, !resolved) when Resolve is clicked', async () => {
    const user = userEvent.setup()
    const onToggle = vi.fn()
    render(<QuestionsBlock items={items} onToggle={onToggle} />)
    await user.click(screen.getByRole('button', { name: 'Resolve' }))
    expect(onToggle).toHaveBeenCalledWith(0, true)
  })

  it('fires onToggle with (index, !resolved) when Reopen is clicked', async () => {
    const user = userEvent.setup()
    const onToggle = vi.fn()
    render(<QuestionsBlock items={items} onToggle={onToggle} />)
    await user.click(screen.getByRole('button', { name: 'Reopen' }))
    expect(onToggle).toHaveBeenCalledWith(1, false)
  })
})
