import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { RunStatusBar } from './RunStatusBar'

describe('RunStatusBar', () => {
  it('shows "Drafting plan…" and Stop button when creating and drafting', () => {
    const onCancel = vi.fn()
    render(
      <RunStatusBar status="drafting" mode="create" model="claude-opus-4-8 · local" onCancel={onCancel} />
    )
    expect(screen.getByText('Drafting plan…')).toBeInTheDocument()
    expect(screen.getByText('claude-opus-4-8 · local')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect(onCancel).toHaveBeenCalled()
  })

  it('shows "Revising plan…" when revising and drafting', () => {
    render(
      <RunStatusBar status="drafting" mode="revise" model="m" onCancel={() => {}} />
    )
    expect(screen.getByText('Revising plan…')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument()
  })

  it('shows "Plan revised" and no Stop button when done and revising', () => {
    render(
      <RunStatusBar status="done" mode="revise" model="m" onCancel={() => {}} />
    )
    expect(screen.getByText('Plan revised')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull()
  })

  it('shows "Generation failed" and no Stop button on error', () => {
    render(
      <RunStatusBar status="error" mode="create" model="m" onCancel={() => {}} />
    )
    expect(screen.getByText('Generation failed')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull()
  })
})
