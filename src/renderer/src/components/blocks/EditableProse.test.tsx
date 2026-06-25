import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { EditableProse } from './EditableProse'

describe('EditableProse', () => {
  it('renders prose, edits on double-click, and saves on blur', () => {
    const onEdit = vi.fn()
    render(<EditableProse markdown={'# Title'} onEdit={onEdit} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Title' })).toBeInTheDocument()
    fireEvent.doubleClick(screen.getByRole('heading', { level: 1, name: 'Title' }))
    const editor = screen.getByRole('textbox')
    fireEvent.change(editor, { target: { value: '# Changed' } })
    fireEvent.blur(editor)
    expect(onEdit).toHaveBeenCalledWith('# Changed')
  })

  it('does not call onEdit when cancelled with Escape', () => {
    const onEdit = vi.fn()
    render(<EditableProse markdown={'# Title'} onEdit={onEdit} />)
    fireEvent.doubleClick(screen.getByRole('heading', { level: 1, name: 'Title' }))
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' })
    expect(onEdit).not.toHaveBeenCalled()
  })
})
