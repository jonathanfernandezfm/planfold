import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Composer } from './Composer'
import type { PlanfoldApi } from '@shared/ipc'
import type { CommandInfo } from '@shared/ipc'
import { _resetSettingsStore, SETTINGS_KEY } from '../settings/useSettings'

const MOCK_COMMANDS: CommandInfo[] = [
  { name: '/writing-plans', description: 'Write implementation plans', source: 'user', agent: 'claude' },
  { name: '/brainstorming', description: 'Brainstorm ideas', source: 'user', agent: 'claude' },
  { name: '/deploy', description: 'Deploy to production', source: 'project', agent: 'claude' }
]

const MOCK_REPOS = [
  { id: '1', path: '/repo/api', alias: 'api', branch: 'main' },
  { id: '2', path: '/repo/web', alias: 'web', branch: 'dev' }
]

beforeEach(() => {
  localStorage.clear()
  _resetSettingsStore()
  ;(window as unknown as { planfold: Partial<PlanfoldApi> }).planfold = {
    pickDirectory: vi.fn().mockResolvedValue('/repo/x'),
    listCommands: vi.fn().mockResolvedValue(MOCK_COMMANDS),
    listBranches: vi.fn().mockResolvedValue(['main', 'dev', 'staging'])
  }
})

describe('Composer', () => {
  it('create mode: shows the task placeholder + Generate, submits config, clears', async () => {
    const onSubmit = vi.fn()
    await act(async () => {
      render(<Composer mode="create" onSubmit={onSubmit} onOpenRepoSettings={vi.fn()} />)
    })
    const input = screen.getByPlaceholderText(/Describe the task/)
    fireEvent.change(input, { target: { value: '  migrate auth  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    expect(onSubmit).toHaveBeenCalledWith({
      task: 'migrate auth',
      model: 'claude-opus-4-8',
      effort: 'medium',
      repos: []
    })
    expect((input as HTMLTextAreaElement).value).toBe('')
  })

  it('revise mode: shows the change placeholder + Send', async () => {
    await act(async () => {
      render(<Composer mode="revise" onSubmit={vi.fn()} onOpenRepoSettings={vi.fn()} />)
    })
    expect(screen.getByPlaceholderText(/Ask AI to change/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument()
  })

  it('changes the model via the dropdown', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(<Composer mode="create" onSubmit={onSubmit} onOpenRepoSettings={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Opus 4\.8/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Sonnet 4.6' }))
    fireEvent.change(screen.getByPlaceholderText(/Describe the task/), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    expect(onSubmit.mock.calls[0][0].model).toBe('claude-sonnet-4-6')
  })

  it('disables submit while busy', async () => {
    await act(async () => {
      render(<Composer mode="revise" busy onSubmit={vi.fn()} onOpenRepoSettings={vi.fn()} />)
    })
    expect(screen.getByRole('button', { name: 'Working…' })).toBeDisabled()
  })

  it('submits on Ctrl+Enter', async () => {
    const onSubmit = vi.fn()
    await act(async () => {
      render(<Composer mode="create" onSubmit={onSubmit} onOpenRepoSettings={vi.fn()} />)
    })
    const input = screen.getByPlaceholderText(/Describe the task/)
    fireEvent.change(input, { target: { value: 'keyboard test' } })
    fireEvent.keyDown(input, { ctrlKey: true, key: 'Enter' })
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ task: 'keyboard test' }))
  })

  it('selects a Codex model from the grouped dropdown', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(<Composer mode="create" onSubmit={onSubmit} onOpenRepoSettings={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Opus 4\.8/ }))
    await user.click(await screen.findByRole('menuitem', { name: /GPT-5.5/ }))
    fireEvent.change(screen.getByPlaceholderText(/Describe the task/), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    expect(onSubmit.mock.calls[0][0].model).toBe('gpt-5.5')
  })
})

describe('Composer repo selection', () => {
  it('shows "No repositories configured" when no repos are set', async () => {
    const user = userEvent.setup()
    render(<Composer mode="create" onSubmit={vi.fn()} onOpenRepoSettings={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Repositories/ }))
    expect(await screen.findByText('No repositories configured')).toBeInTheDocument()
  })

  it('lists configured repo aliases in the dropdown', async () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ repositories: MOCK_REPOS }))
    _resetSettingsStore()
    const user = userEvent.setup()
    render(<Composer mode="create" onSubmit={vi.fn()} onOpenRepoSettings={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Repositories/ }))
    expect(await screen.findByText('api')).toBeInTheDocument()
    expect(screen.getByText('web')).toBeInTheDocument()
  })

  it('selecting a repo renders a chip and includes it in submitted config', async () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ repositories: MOCK_REPOS }))
    _resetSettingsStore()
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(<Composer mode="create" onSubmit={onSubmit} onOpenRepoSettings={vi.fn()} />)

    // Open dropdown and select 'api' via menuitem role
    await user.click(screen.getByRole('button', { name: /Repositories/ }))
    const apiItem = await screen.findByRole('menuitem', { name: /api/ })
    await user.click(apiItem)

    // Chip should appear — look for the Remove button which indicates the chip is present
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Remove api' })).toBeInTheDocument()
    })

    // Submit
    const input = screen.getByPlaceholderText(/Describe the task/)
    fireEvent.change(input, { target: { value: 'build feature' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        repos: expect.arrayContaining([expect.objectContaining({ alias: 'api' })])
      })
    )
  })

  it('loads branches from a selected repo chip and submits the overridden branch', async () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ repositories: MOCK_REPOS }))
    _resetSettingsStore()
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(<Composer mode="create" onSubmit={onSubmit} onOpenRepoSettings={vi.fn()} />)

    await user.click(screen.getByRole('button', { name: /Repositories/ }))
    await user.click(await screen.findByRole('menuitem', { name: /api/ }))
    await user.click(await screen.findByLabelText(/api on main, click to change branch/i))
    await user.click(await screen.findByRole('button', { name: 'staging' }))

    const input = screen.getByPlaceholderText(/Describe the task/)
    fireEvent.change(input, { target: { value: 'build feature' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))

    expect(window.planfold.listBranches).toHaveBeenCalledWith('/repo/api')
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        repos: [expect.objectContaining({ alias: 'api', branch: 'staging' })]
      })
    )
  })

  it('renders repo chip controls without native button borders', async () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ repositories: MOCK_REPOS }))
    _resetSettingsStore()
    const user = userEvent.setup()
    render(<Composer mode="create" onSubmit={vi.fn()} onOpenRepoSettings={vi.fn()} />)

    await user.click(screen.getByRole('button', { name: /Repositories/ }))
    await user.click(await screen.findByRole('menuitem', { name: /api/ }))

    const remove = await screen.findByRole('button', { name: 'Remove api' })
    expect(remove.className).toContain('border-none')

    await user.click(screen.getByLabelText(/api on main, click to change branch/i))
    const branch = await screen.findByRole('button', { name: 'staging' })
    expect(branch.className).toContain('border-none')
  })

  it('chip × button removes the repo from selection', async () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ repositories: MOCK_REPOS }))
    _resetSettingsStore()
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(<Composer mode="create" onSubmit={onSubmit} onOpenRepoSettings={vi.fn()} />)

    // Select 'api' via menuitem role
    await user.click(screen.getByRole('button', { name: /Repositories/ }))
    await user.click(await screen.findByRole('menuitem', { name: /api/ }))

    // Chip appears — wait for Remove button to appear
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Remove api' })).toBeInTheDocument()
    })

    // Click × on chip
    await user.click(screen.getByRole('button', { name: 'Remove api' }))

    // Chip should be gone (Remove button gone)
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Remove api' })).not.toBeInTheDocument()
    })

    // Submit should have no repos
    const input = screen.getByPlaceholderText(/Describe the task/)
    fireEvent.change(input, { target: { value: 'task' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ repos: [] }))
  })

  it('calls onOpenRepoSettings when "Add repositories…" is clicked', async () => {
    const user = userEvent.setup()
    const onOpenRepoSettings = vi.fn()
    render(<Composer mode="create" onSubmit={vi.fn()} onOpenRepoSettings={onOpenRepoSettings} />)
    await user.click(screen.getByRole('button', { name: /Repositories/ }))
    await user.click(await screen.findByText('Add repositories…'))
    expect(onOpenRepoSettings).toHaveBeenCalledOnce()
  })

  it('seeds selectedRepos from initialRepos when planKey changes', async () => {
    const initialRepos = [{ id: '1', path: '/repo/api', alias: 'api', branch: 'main' }]
    const onSubmit = vi.fn()
    const { rerender } = render(
      <Composer
        mode="revise"
        onSubmit={onSubmit}
        onOpenRepoSettings={vi.fn()}
        planKey="/vault/plan-a.md"
        initialRepos={initialRepos}
      />
    )

    // Chip for 'api' should be visible
    await waitFor(() => {
      expect(screen.getByLabelText(/api.*click to change branch/i)).toBeInTheDocument()
    })

    // Switch to a different plan with no repos
    await act(async () => {
      rerender(
        <Composer
          mode="revise"
          onSubmit={onSubmit}
          onOpenRepoSettings={vi.fn()}
          planKey="/vault/plan-b.md"
          initialRepos={[]}
        />
      )
    })

    // Chip should be gone
    expect(screen.queryByLabelText(/api.*click to change branch/i)).not.toBeInTheDocument()
  })

  it('does not re-seed an edited selection when initialRepos changes for the same plan', async () => {
    const initialRepos = [{ id: '1', path: '/repo/api', alias: 'api', branch: 'main' }]
    const { rerender } = render(
      <Composer
        mode="revise"
        onSubmit={vi.fn()}
        onOpenRepoSettings={vi.fn()}
        planKey="/vault/plan-a.md"
        initialRepos={initialRepos}
      />
    )

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Remove api' })).toBeInTheDocument()
    })
    await userEvent.click(screen.getByRole('button', { name: 'Remove api' }))
    expect(screen.queryByRole('button', { name: 'Remove api' })).not.toBeInTheDocument()

    await act(async () => {
      rerender(
        <Composer
          mode="revise"
          onSubmit={vi.fn()}
          onOpenRepoSettings={vi.fn()}
          planKey="/vault/plan-a.md"
          initialRepos={[{ id: '1', path: '/repo/api', alias: 'api', branch: 'develop' }]}
        />
      )
    })

    expect(screen.queryByRole('button', { name: 'Remove api' })).not.toBeInTheDocument()
  })
})

describe('Composer autocomplete', () => {
  it('shows matching commands when typing a slash prefix', async () => {
    render(<Composer mode="create" onSubmit={vi.fn()} onOpenRepoSettings={vi.fn()} />)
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
    render(<Composer mode="create" onSubmit={vi.fn()} onOpenRepoSettings={vi.fn()} />)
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
    render(<Composer mode="create" onSubmit={vi.fn()} onOpenRepoSettings={vi.fn()} />)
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
    render(<Composer mode="create" onSubmit={vi.fn()} onOpenRepoSettings={vi.fn()} />)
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
    render(<Composer mode="create" onSubmit={onSubmit} onOpenRepoSettings={vi.fn()} />)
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
    render(<Composer mode="create" onSubmit={onSubmit} onOpenRepoSettings={vi.fn()} />)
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
    render(<Composer mode="create" onSubmit={vi.fn()} onOpenRepoSettings={vi.fn()} />)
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
