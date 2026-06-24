import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { VaultTree } from './VaultTree'
import type { VaultEntry } from '@shared/ipc'

const entries: VaultEntry[] = [
  { path: '/v/Portal/auth.md', relPath: 'Portal/auth.md', folder: 'Portal', title: 'Auth to Context', status: 'doing' },
  { path: '/v/loose.md', relPath: 'loose.md', folder: '', title: 'Loose', status: 'todo' }
]

describe('VaultTree', () => {
  it('groups by folder and shows titles + statuses', () => {
    render(<VaultTree entries={entries} selectedPath={null} onSelect={() => {}} />)
    expect(screen.getByText('Portal')).toBeInTheDocument()
    expect(screen.getByText('(root)')).toBeInTheDocument()
    expect(screen.getByText('Auth to Context')).toBeInTheDocument()
    expect(screen.getByText('doing')).toBeInTheDocument()
  })

  it('calls onSelect with the plan path when clicked', () => {
    const onSelect = vi.fn()
    render(<VaultTree entries={entries} selectedPath={null} onSelect={onSelect} />)
    fireEvent.click(screen.getByRole('button', { name: /Auth to Context/ }))
    expect(onSelect).toHaveBeenCalledWith('/v/Portal/auth.md')
  })

  it('marks the selected plan row', () => {
    render(<VaultTree entries={entries} selectedPath={'/v/loose.md'} onSelect={() => {}} />)
    expect(screen.getByRole('button', { name: /Loose/ })).toHaveClass('on')
  })
})
