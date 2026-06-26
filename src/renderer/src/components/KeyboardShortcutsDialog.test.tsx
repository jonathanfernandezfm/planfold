import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { KeyboardShortcutsDialog } from './KeyboardShortcutsDialog'

describe('KeyboardShortcutsDialog', () => {
  it('lists the shortcuts when open', () => {
    render(<KeyboardShortcutsDialog open onOpenChange={vi.fn()} />)
    expect(screen.getByText('Keyboard shortcuts')).toBeInTheDocument()
    expect(screen.getByText('New plan')).toBeInTheDocument()
    expect(screen.getByText('Open settings')).toBeInTheDocument()
    expect(screen.getByText('Toggle light / dark theme')).toBeInTheDocument()
  })

  it('renders nothing when closed', () => {
    render(<KeyboardShortcutsDialog open={false} onOpenChange={vi.fn()} />)
    expect(screen.queryByText('New plan')).not.toBeInTheDocument()
  })
})
