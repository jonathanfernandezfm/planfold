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
    expect(screen.getByRole('button', { name: /Change status/ })).toHaveTextContent('doing')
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
