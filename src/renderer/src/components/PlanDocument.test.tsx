import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { PlanDocument } from './PlanDocument'

const raw = [
  '---',
  'status: doing',
  '---',
  '',
  '# Title',
  '',
  ':::fork{q="Where?"}',
  '- option(id=a, selected) A',
  '- option(id=b) B',
  ':::',
  '',
  '- [ ] first step'
].join('\n')

describe('PlanDocument', () => {
  it('renders prose, fork, and tasks from raw markdown', () => {
    render(<PlanDocument raw={raw} onChange={() => {}} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Title' })).toBeInTheDocument()
    expect(screen.getByText('Where?')).toBeInTheDocument()
    expect(screen.getByText('first step')).toBeInTheDocument()
  })

  it('emits updated raw with the new fork selection on click', () => {
    const onChange = vi.fn()
    render(<PlanDocument raw={raw} onChange={onChange} />)
    fireEvent.click(screen.getByRole('radio', { name: /B/ }))
    expect(onChange).toHaveBeenCalledTimes(1)
    const next = onChange.mock.calls[0][0] as string
    expect(next).toContain('option(id=b, selected) B')
    expect(next).toContain('option(id=a) A')
  })

  it('emits updated raw with the cycled task status on click', () => {
    const onChange = vi.fn()
    render(<PlanDocument raw={raw} onChange={onChange} />)
    fireEvent.click(screen.getByRole('checkbox', { name: /first step/ }))
    const next = onChange.mock.calls[0][0] as string
    expect(next).toContain('- [/] first step')
  })

  it('emits updated raw after inline-editing a prose block', () => {
    const onChange = vi.fn()
    const raw = '---\nstatus: todo\n---\n\n# Title\n\nold body'
    const { container } = render(<PlanDocument raw={raw} onChange={onChange} />)
    // Tiptap stores its Editor on the `.ProseMirror` DOM element (view.dom.editor)
    // precisely so tests can drive it. Drive the real editor — not the DOM — by
    // focusing it, replacing its content via the command API, then firing the DOM
    // blur that flushes ProseEditable's blur → serialize → onEdit commit.
    const pm = container.querySelector('.ProseMirror') as HTMLElement
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const editor = (pm as any).editor
    editor.commands.focus()
    editor.commands.setContent('new body', { emitUpdate: false })
    fireEvent.blur(pm)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange.mock.calls[0][0] as string).toContain('new body')
  })
})
