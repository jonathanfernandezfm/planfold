import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ProseEditable } from './ProseEditable'

describe('ProseEditable', () => {
  it('renders markdown and stays styled (heading remains a heading)', () => {
    render(<ProseEditable markdown={'# Title'} onEdit={vi.fn()} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Title' })).toBeInTheDocument()
  })

  it('converts edited HTML back to markdown on blur', () => {
    const onEdit = vi.fn()
    const { container } = render(<ProseEditable markdown={'# Title'} onEdit={onEdit} />)
    const editable = container.querySelector('.prose') as HTMLElement
    editable.innerHTML = '<h1>Changed</h1>'
    fireEvent.blur(editable)
    expect(onEdit).toHaveBeenCalledWith('# Changed')
  })

  it('does not call onEdit when the content is unchanged', () => {
    const onEdit = vi.fn()
    const { container } = render(<ProseEditable markdown={'plain text'} onEdit={onEdit} />)
    fireEvent.blur(container.querySelector('.prose') as HTMLElement)
    expect(onEdit).not.toHaveBeenCalled()
  })
})
