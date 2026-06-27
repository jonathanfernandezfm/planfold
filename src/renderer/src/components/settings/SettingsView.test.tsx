import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SettingsView } from './SettingsView'
import type { PlanfoldApi } from '@shared/ipc'
import { _resetBackendStatus } from '../../status/useBackendStatus'
import { _resetSettingsStore } from '../../settings/useSettings'
import { APP_VERSION } from '../../version'

beforeEach(() => {
  localStorage.clear()
  _resetBackendStatus()
  _resetSettingsStore()
  ;(window as unknown as { planfold: Partial<PlanfoldApi> }).planfold = {
    pickDirectory: vi.fn().mockResolvedValue('/repo/y'),
    listBranches: vi.fn().mockResolvedValue(['main', 'develop', 'release/1']),
    hasApiKey: vi.fn().mockResolvedValue(false),
    listPlans: vi.fn().mockResolvedValue([]),
    listCommands: vi.fn().mockResolvedValue([]),
    listOpenCodeModels: vi.fn().mockResolvedValue([]),
    discoverModels: vi.fn().mockResolvedValue({ claude: [], codex: [] }),
    backendStatus: vi.fn().mockResolvedValue([
      { id: 'claude-cli', ready: true, detail: 'Installed' },
      { id: 'anthropic-api', ready: false, detail: 'No API key — add one in Settings → Developer' },
      { id: 'codex-cli', ready: false, detail: '`codex` not found on PATH' },
      { id: 'codex-api', ready: true, detail: 'API key set' }
    ]),
    authStatus: vi.fn().mockResolvedValue({ signedIn: false, email: null })
  }
})

describe('SettingsView', () => {
  it('calls onBack when the Back button is clicked', () => {
    const onBack = vi.fn()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={onBack} />)
    fireEvent.click(screen.getByRole('button', { name: /Back to workspace/ }))
    expect(onBack).toHaveBeenCalled()
  })

  it('calls onBack on Escape', () => {
    const onBack = vi.fn()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={onBack} />)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onBack).toHaveBeenCalled()
  })

  it('shows the vault path in General and fires onChangeVault from Change…', () => {
    const onChangeVault = vi.fn()
    render(<SettingsView vaultDir="/v/plans" onChangeVault={onChangeVault} onBack={vi.fn()} />)
    expect(screen.getByText('/v/plans')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Change/ }))
    expect(onChangeVault).toHaveBeenCalled()
  })

  it('switches to Models and persists an effort change', async () => {
    const user = userEvent.setup()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Models & generation/ }))
    await user.click(screen.getByRole('button', { name: 'medium' }))
    await user.click(screen.getByRole('menuitem', { name: 'high' }))
    expect(JSON.parse(localStorage.getItem('planfold.settings') ?? '{}')).toMatchObject({
      defaultEffort: 'high'
    })
  })

  it('renders the Coming-soon panel for a stub section', async () => {
    const user = userEvent.setup()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Integrations/ }))
    expect(screen.getByText('Coming soon')).toBeInTheDocument()
  })

  it('shows ready/not-configured provider states and per-transport status', async () => {
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /Providers/ }))
    // Claude: claude-cli ready → provider Ready
    expect(await screen.findByLabelText(/Claude provider/)).toBeInTheDocument()
    expect(screen.getAllByText('Ready')[0]).toBeInTheDocument()
    expect(screen.getByText('Installed')).toBeInTheDocument()
    // Codex: codex-api ready (codex-cli not) → still Ready overall
    expect(screen.getByText('API key set')).toBeInTheDocument()
  })

  it('toggling a transport off persists to settings', async () => {
    const user = userEvent.setup()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /Providers/ }))
    await screen.findByLabelText(/Claude provider/)
    await user.click(screen.getByRole('button', { name: /Disable Claude Anthropic API/ }))
    expect(JSON.parse(localStorage.getItem('planfold.settings') ?? '{}')).toMatchObject({
      providers: { claude: { api: false } }
    })
  })

  it('Refresh re-calls backendStatus', async () => {
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /Providers/ }))
    await screen.findByLabelText(/Claude provider/)
    const planfold = (window as unknown as { planfold: { backendStatus: ReturnType<typeof vi.fn> } }).planfold
    const calls = planfold.backendStatus.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: /Refresh/ }))
    await waitFor(() => expect(planfold.backendStatus.mock.calls.length).toBeGreaterThan(calls))
  })

  it('renders three custom instruction textareas in Models & generation', async () => {
    const user = userEvent.setup()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Models & generation/ }))
    expect(screen.getByLabelText('Create instructions')).toBeInTheDocument()
    expect(screen.getByLabelText('Revise instructions')).toBeInTheDocument()
    expect(screen.getByLabelText('Edit instructions')).toBeInTheDocument()
  })

  it('persists createInstructions to settings when typed', async () => {
    const user = userEvent.setup()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Models & generation/ }))
    await user.type(screen.getByLabelText('Create instructions'), 'Always include rollback.')
    expect(JSON.parse(localStorage.getItem('planfold.settings') ?? '{}')).toMatchObject({
      createInstructions: 'Always include rollback.'
    })
  })

  it('persists reviseInstructions independently from createInstructions', async () => {
    const user = userEvent.setup()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Models & generation/ }))
    await user.type(screen.getByLabelText('Revise instructions'), 'Use imperative tone.')
    const stored = JSON.parse(localStorage.getItem('planfold.settings') ?? '{}')
    expect(stored.reviseInstructions).toBe('Use imperative tone.')
    expect(stored.createInstructions ?? '').toBe('')
  })

  it('adds and removes a default command in Models & generation', async () => {
    const user = userEvent.setup()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Models & generation/ }))

    await user.type(screen.getByLabelText('Add command or skill'), '/writing-plans')
    await user.click(screen.getByRole('button', { name: 'Add' }))
    expect(JSON.parse(localStorage.getItem('planfold.settings') ?? '{}')).toMatchObject({
      defaultCommands: ['/writing-plans']
    })

    await user.click(screen.getByRole('button', { name: 'Remove /writing-plans' }))
    expect(JSON.parse(localStorage.getItem('planfold.settings') ?? '{}').defaultCommands).toEqual([])
  })

  it('clicking Statistics nav item renders the section with plan totals', async () => {
    const user = userEvent.setup()
    ;(window as unknown as { planfold: Partial<PlanfoldApi> }).planfold.listPlans = vi
      .fn()
      .mockResolvedValue([
        { path: 'a', relPath: 'a.md', folder: '', title: 'A', status: 'done' },
        { path: 'b', relPath: 'x/b.md', folder: 'x', title: 'B', status: 'todo' },
        { path: 'c', relPath: 'x/c.md', folder: 'x', title: 'C', status: 'doing' }
      ])
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Statistics/ }))
    expect(await screen.findByText('3')).toBeInTheDocument()
  })

  it('the settings content wrapper carries an explicit w-[700px] class for uniform width', () => {
    const { container } = render(
      <SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />
    )
    const main = container.querySelector('main')
    expect(main).not.toBeNull()
    const wrapper = main!.firstElementChild as HTMLElement
    expect(wrapper.className).toContain('w-[700px]')
    expect(wrapper.className).toContain('max-w-[700px]')
  })

  describe('Account section', () => {
    it('is no longer a stub (no Coming soon panel)', async () => {
      const user = userEvent.setup()
      render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
      await user.click(screen.getByRole('button', { name: /^Account/ }))
      expect(screen.queryByText('Coming soon')).not.toBeInTheDocument()
      expect(screen.getByRole('textbox', { name: 'Profile name' })).toBeInTheDocument()
      expect(screen.getByRole('textbox', { name: 'Profile email' })).toBeInTheDocument()
    })

    it('typing a name updates the store and the avatar initials', async () => {
      const user = userEvent.setup()
      render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
      await user.click(screen.getByRole('button', { name: /^Account/ }))
      await user.type(screen.getByRole('textbox', { name: 'Profile name' }), 'Ada Lovelace')
      expect(JSON.parse(localStorage.getItem('planfold.settings') ?? '{}')).toMatchObject({
        profile: { name: 'Ada Lovelace' }
      })
      expect(screen.getByText('AL')).toBeInTheDocument()
    })

    it('clicking a color swatch changes profile.color', async () => {
      const user = userEvent.setup()
      render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
      await user.click(screen.getByRole('button', { name: /^Account/ }))
      await user.click(screen.getByRole('radio', { name: 'Avatar color #4ca06a' }))
      expect(JSON.parse(localStorage.getItem('planfold.settings') ?? '{}')).toMatchObject({
        profile: { color: '#4ca06a' }
      })
    })
  })
})

describe('SettingsView Repositories section', () => {
  it('renders the empty state when no repositories are configured', async () => {
    const user = userEvent.setup()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Repositories/ }))
    expect(
      await screen.findByText(/No repositories yet/)
    ).toBeInTheDocument()
  })

  it('adds a repository via pickDirectory + listBranches and defaults the branch', async () => {
    const user = userEvent.setup()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Repositories/ }))
    await user.click(await screen.findByRole('button', { name: /Add repository/ }))

    const planfold = (window as unknown as { planfold: { listBranches: ReturnType<typeof vi.fn>; pickDirectory: ReturnType<typeof vi.fn> } }).planfold
    expect(planfold.pickDirectory).toHaveBeenCalled()
    expect(planfold.listBranches).toHaveBeenCalledWith('/repo/y')

    // card renders the alias (basename of /repo/y) and the default branch "main"
    expect(await screen.findByText('y')).toBeInTheDocument()
    expect(screen.getByText('main')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('planfold.settings') ?? '{}').repositories).toEqual([
      expect.objectContaining({ path: '/repo/y', alias: 'y', branch: 'main' })
    ])
  })

  it('reflects fetched branches in the branch SingleSelect', async () => {
    const user = userEvent.setup()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Repositories/ }))
    await user.click(await screen.findByRole('button', { name: /Add repository/ }))
    await screen.findByText('y')

    // Wait for branches to finish loading — the select trigger shows the current
    // branch value ("main") once listBranches resolves.
    // We look for the button whose text content starts with "main" (the first branch).
    const branchTrigger = await screen.findByRole('button', { name: /^main/ })

    // open the branch picker and confirm the fetched branches appear
    await user.click(branchTrigger)
    expect(await screen.findByRole('menuitem', { name: 'develop' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'release/1' })).toBeInTheDocument()
  })

  it('shows "Not a git repository" when listBranches rejects', async () => {
    ;(window as unknown as { planfold: Partial<PlanfoldApi> }).planfold.listBranches = vi
      .fn()
      .mockRejectedValue(new Error('Not a git repository'))
    const user = userEvent.setup()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Repositories/ }))
    await user.click(await screen.findByRole('button', { name: /Add repository/ }))
    expect(await screen.findByText(/Not a git repository/)).toBeInTheDocument()
  })

  it('removes a repository via the Remove button', async () => {
    const user = userEvent.setup()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Repositories/ }))
    await user.click(await screen.findByRole('button', { name: /Add repository/ }))
    await screen.findByText('y')

    await user.click(screen.getByRole('button', { name: /Remove y/ }))
    expect(JSON.parse(localStorage.getItem('planfold.settings') ?? '{}').repositories).toEqual([])
  })
})

describe('SettingsView About section', () => {
  it('renders the app version string from version.ts', async () => {
    const user = userEvent.setup()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /^About/ }))
    expect(screen.getByText(`v${APP_VERSION}`)).toBeInTheDocument()
  })

  it('renders the app name and description', async () => {
    const user = userEvent.setup()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /^About/ }))
    expect(screen.getByText('Planfold')).toBeInTheDocument()
    expect(screen.getByText(/beautiful, shapeable AI plans/)).toBeInTheDocument()
  })
})
