import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { WorkspaceHeader } from './WorkspaceHeader'
import type { VaultEntry } from '@shared/ipc'

const entry: VaultEntry = {
  path: '/v/auth.md',
  relPath: 'auth.md',
  folder: 'Portal',
  title: 'Auth',
  status: 'doing'
}
const raw = '---\nstatus: doing\nversion: 2\n---\n\n# Auth\n\nbody'

describe('WorkspaceHeader', () => {
  it('renders the current status in the pill', () => {
    render(<WorkspaceHeader entry={entry} raw={raw} onSetStatus={vi.fn()} />)
    expect(screen.getByRole('button', { name: /Change status/ })).toHaveTextContent('Doing')
  })

  it('opens a dropdown and sets the status on click', async () => {
    const user = userEvent.setup()
    const onSetStatus = vi.fn()
    render(<WorkspaceHeader entry={entry} raw={raw} onSetStatus={onSetStatus} />)
    await user.click(screen.getByRole('button', { name: /Change status/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Done' }))
    expect(onSetStatus).toHaveBeenCalledWith('/v/auth.md', 'done')
  })

  it('marks the current status as active', async () => {
    const user = userEvent.setup()
    render(<WorkspaceHeader entry={entry} raw={raw} onSetStatus={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Change status/ }))
    expect((await screen.findByRole('menuitem', { name: 'Doing' })).className).toContain(
      'text-accent'
    )
  })
})

describe('WorkspaceHeader repository chips', () => {
  it('renders multiple chips from a comma-separated repos string', () => {
    const rawRepos = '---\nstatus: doing\nrepos: api@main, web@staging\n---\n\n# Auth\n\nbody'
    const { container } = render(
      <WorkspaceHeader entry={entry} raw={rawRepos} onSetStatus={vi.fn()} />
    )
    expect(screen.getByText(/api/)).toBeInTheDocument()
    expect(screen.getByText(/web/)).toBeInTheDocument()
    // each branched repo chip carries a GitBranch svg (≥2 svgs total)
    expect(container.querySelectorAll('svg').length).toBeGreaterThanOrEqual(2)
  })

  it('renders a plain alias chip when no branch is present', () => {
    const rawRepos = '---\nstatus: doing\nrepos: docs\n---\n\n# Auth\n\nbody'
    render(<WorkspaceHeader entry={entry} raw={rawRepos} onSetStatus={vi.fn()} />)
    expect(screen.getByText(/docs/)).toBeInTheDocument()
  })

  it('renders no repo chips when repos is absent', () => {
    const { container } = render(
      <WorkspaceHeader entry={entry} raw={raw} onSetStatus={vi.fn()} />
    )
    expect(container.textContent).not.toContain('@')
  })
})
