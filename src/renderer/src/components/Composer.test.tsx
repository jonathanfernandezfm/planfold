import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Composer } from './Composer'
import type { PlanfoldApi } from '@shared/ipc'
import type { CommandInfo } from '@shared/ipc'

const MOCK_COMMANDS: CommandInfo[] = [
  { name: '/writing-plans', description: 'Write implementation plans', source: 'user', agent: 'claude' },
  { name: '/brainstorming', description: 'Brainstorm ideas', source: 'user', agent: 'claude' },
  { name: '/deploy', description: 'Deploy to production', source: 'project', agent: 'claude' }
]

beforeEach(() => {
  localStorage.clear()
  ;(window as unknown as { planfold: Partial<PlanfoldApi> }).planfold = {
    pickDirectory: vi.fn().mockResolvedValue('/repo/x'),
    listCommands: vi.fn().mockResolvedValue(MOCK_COMMANDS)
  }
})

describe('Composer', () => {
  it('create mode: shows the task placeholder + Generate, submits config, clears', () => {
    const onSubmit = vi.fn()
    render(<Composer mode="create" onSubmit={onSubmit} />)
    const input = screen.getByPlaceholderText(/Describe the task/)
    fireEvent.change(input, { target: { value: '  migrate auth  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    expect(onSubmit).toHaveBeenCalledWith({
      task: 'migrate auth',
      model: 'claude-opus-4-8',
      effort: 'medium',
      contextDirs: []
    })
    expect((input as HTMLTextAreaElement).value).toBe('')
  })

  it('revise mode: shows the change placeholder + Send', () => {
    render(<Composer mode="revise" onSubmit={vi.fn()} />)
    expect(screen.getByPlaceholderText(/Ask AI to change/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument()
  })

  it('changes the model via the dropdown', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(<Composer mode="create" onSubmit={onSubmit} />)
    await user.click(screen.getByRole('button', { name: /Opus 4\.8/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Sonnet 4.6' }))
    fireEvent.change(screen.getByPlaceholderText(/Describe the task/), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    expect(onSubmit.mock.calls[0][0].model).toBe('claude-sonnet-4-6')
  })

  it('adds a context folder via the Radix popover', async () => {
    const user = userEvent.setup()
    const { container } = render(<Composer mode="create" onSubmit={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Context/ }))
    const addFolder = await screen.findByRole('button', { name: 'Add folder…' })
    // Popover content is portaled to document.body, escaping the composer subtree
    expect(container.contains(addFolder)).toBe(false)
    await user.click(addFolder)
    expect(await screen.findByText('/repo/x')).toBeInTheDocument()
  })

  it('disables submit while busy', () => {
    render(<Composer mode="revise" busy onSubmit={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Working…' })).toBeDisabled()
  })

  it('submits on Ctrl+Enter', () => {
    const onSubmit = vi.fn()
    render(<Composer mode="create" onSubmit={onSubmit} />)
    const input = screen.getByPlaceholderText(/Describe the task/)
    fireEvent.change(input, { target: { value: 'keyboard test' } })
    fireEvent.keyDown(input, { ctrlKey: true, key: 'Enter' })
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ task: 'keyboard test' }))
  })

  it('selects a Codex model from the grouped dropdown', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(<Composer mode="create" onSubmit={onSubmit} />)
    await user.click(screen.getByRole('button', { name: /Opus 4\.8/ }))
    await user.click(await screen.findByRole('menuitem', { name: /GPT-5.5/ }))
    fireEvent.change(screen.getByPlaceholderText(/Describe the task/), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    expect(onSubmit.mock.calls[0][0].model).toBe('gpt-5.5')
  })
})

describe('Composer autocomplete', () => {
  it('shows matching commands when typing a slash prefix', async () => {
    render(<Composer mode="create" onSubmit={vi.fn()} />)
    const input = screen.getByPlaceholderText(/Describe the task/)

    // Simulate typing '/wr' — sets value and selectionStart
    fireEvent.change(input, { target: { value: '/wr', selectionStart: 3 } })
    // Also trigger onKeyUp so caretPos updates
    fireEvent.keyUp(input)

    await waitFor(() => {
      expect(screen.getByText('/writing-plans')).toBeInTheDocument()
    })
    // brainstorming should not appear
    expect(screen.queryByText('/brainstorming')).not.toBeInTheDocument()
  })

  it('shows no dropdown when typing normal text without a slash', async () => {
    render(<Composer mode="create" onSubmit={vi.fn()} />)
    const input = screen.getByPlaceholderText(/Describe the task/)

    fireEvent.change(input, { target: { value: 'hello world', selectionStart: 11 } })
    fireEvent.keyUp(input)

    // Wait a tick to ensure listCommands resolves
    await waitFor(() => {
      expect(
        (window.planfold.listCommands as ReturnType<typeof vi.fn>).mock.calls.length
      ).toBeGreaterThan(0)
    })

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('inserts the selected command into the textarea on click', async () => {
    render(<Composer mode="create" onSubmit={vi.fn()} />)
    const input = screen.getByPlaceholderText(/Describe the task/) as HTMLTextAreaElement

    fireEvent.change(input, { target: { value: '/br', selectionStart: 3 } })
    fireEvent.keyUp(input)

    await waitFor(() => {
      expect(screen.getByText('/brainstorming')).toBeInTheDocument()
    })

    // Click the dropdown item (uses mousedown to prevent blur)
    fireEvent.mouseDown(screen.getByText('/brainstorming'))

    await waitFor(() => {
      expect(input.value).toContain('/brainstorming')
    })
  })

  it('inserts the highlighted command on Enter when dropdown is open', async () => {
    render(<Composer mode="create" onSubmit={vi.fn()} />)
    const input = screen.getByPlaceholderText(/Describe the task/) as HTMLTextAreaElement

    fireEvent.change(input, { target: { value: '/dep', selectionStart: 4 } })
    fireEvent.keyUp(input)

    await waitFor(() => {
      expect(screen.getByText('/deploy')).toBeInTheDocument()
    })

    // Press Enter to insert
    fireEvent.keyDown(input, { key: 'Enter' })

    await waitFor(() => {
      expect(input.value).toContain('/deploy')
    })
  })

  it('does NOT submit on Enter when dropdown is open', async () => {
    const onSubmit = vi.fn()
    render(<Composer mode="create" onSubmit={onSubmit} />)
    const input = screen.getByPlaceholderText(/Describe the task/) as HTMLTextAreaElement

    fireEvent.change(input, { target: { value: '/dep', selectionStart: 4 } })
    fireEvent.keyUp(input)

    await waitFor(() => {
      expect(screen.getByText('/deploy')).toBeInTheDocument()
    })

    // Enter should insert, not submit
    fireEvent.keyDown(input, { key: 'Enter' })

    // onSubmit should NOT have been called
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('Cmd+Enter still submits even when dropdown is visible', async () => {
    const onSubmit = vi.fn()
    render(<Composer mode="create" onSubmit={onSubmit} />)
    const input = screen.getByPlaceholderText(/Describe the task/)

    fireEvent.change(input, { target: { value: '/dep', selectionStart: 4 } })
    fireEvent.keyUp(input)

    await waitFor(() => {
      expect(screen.getByText('/deploy')).toBeInTheDocument()
    })

    fireEvent.keyDown(input, { ctrlKey: true, key: 'Enter' })
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ task: '/dep' }))
  })

  it('hides dropdown after Escape', async () => {
    render(<Composer mode="create" onSubmit={vi.fn()} />)
    const input = screen.getByPlaceholderText(/Describe the task/) as HTMLTextAreaElement

    fireEvent.change(input, { target: { value: '/br', selectionStart: 3 } })
    fireEvent.keyUp(input)

    await waitFor(() => {
      expect(screen.getByRole('listbox')).toBeInTheDocument()
    })

    fireEvent.keyDown(input, { key: 'Escape' })

    await waitFor(() => {
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    })
  })
})
