import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ProseEditable } from './ProseEditable'

describe('ProseEditable', () => {
  it('renders markdown as semantic HTML (heading remains a heading)', () => {
    render(<ProseEditable markdown={'# Title'} onEdit={vi.fn()} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Title' })).toBeInTheDocument()
  })

  it('does not call onEdit when the content is unchanged on blur', () => {
    const onEdit = vi.fn()
    const { container } = render(<ProseEditable markdown={'plain text'} onEdit={onEdit} />)
    // `.editable-inline` lands on the Tiptap `.ProseMirror` contentEditable.
    fireEvent.blur(container.querySelector('.editable-inline') as HTMLElement)
    expect(onEdit).not.toHaveBeenCalled()
  })
})
