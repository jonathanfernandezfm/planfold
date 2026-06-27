/**
 * Unit tests for ChangelogDialog component.
 *
 * Mocks window.planfold.getChangelog so no IPC or electron is required.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { ChangelogDialog } from './ChangelogDialog'
import type { ChangelogEntry } from '@shared/ipc'

// ---------------------------------------------------------------------------
// Mock window.planfold
// ---------------------------------------------------------------------------

const mockGetChangelog = vi.fn<() => Promise<ChangelogEntry[]>>()

beforeEach(() => {
  vi.clearAllMocks()
  Object.defineProperty(window, 'planfold', {
    value: { getChangelog: mockGetChangelog },
    writable: true,
    configurable: true
  })
})

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const SAMPLE_ENTRIES: ChangelogEntry[] = [
  {
    version: '1.2.0',
    date: '2026-06-01',
    title: 'June update',
    notes: ['New feature A', 'Bug fix B']
  },
  {
    version: '1.1.0',
    date: '2026-05-15',
    notes: ['Initial release']
  }
]

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('ChangelogDialog', () => {
  it('renders the dialog title when open', async () => {
    mockGetChangelog.mockResolvedValue(SAMPLE_ENTRIES)
    render(<ChangelogDialog open onOpenChange={vi.fn()} />)
    expect(screen.getByText('Changelog')).toBeInTheDocument()
  })

  it('shows a loading state initially', () => {
    // Never resolve — keeps loading state visible
    mockGetChangelog.mockReturnValue(new Promise(() => {}))
    render(<ChangelogDialog open onOpenChange={vi.fn()} />)
    expect(screen.getByText('Loading changelog…')).toBeInTheDocument()
  })

  it('renders entries after loading', async () => {
    mockGetChangelog.mockResolvedValue(SAMPLE_ENTRIES)
    render(<ChangelogDialog open onOpenChange={vi.fn()} />)
    await waitFor(() => {
      expect(screen.getByText('v1.2.0')).toBeInTheDocument()
    })
    expect(screen.getByText('v1.1.0')).toBeInTheDocument()
    expect(screen.getByText('New feature A')).toBeInTheDocument()
    expect(screen.getByText('Bug fix B')).toBeInTheDocument()
    expect(screen.getByText('Initial release')).toBeInTheDocument()
  })

  it('renders the optional title field when present', async () => {
    mockGetChangelog.mockResolvedValue(SAMPLE_ENTRIES)
    render(<ChangelogDialog open onOpenChange={vi.fn()} />)
    await waitFor(() => {
      expect(screen.getByText('June update')).toBeInTheDocument()
    })
  })

  it('shows the offline fallback when entries is empty', async () => {
    mockGetChangelog.mockResolvedValue([])
    render(<ChangelogDialog open onOpenChange={vi.fn()} />)
    await waitFor(() => {
      expect(
        screen.getByText(/No changelog available offline/)
      ).toBeInTheDocument()
    })
  })

  it('calls getChangelog when the dialog opens', async () => {
    mockGetChangelog.mockResolvedValue([])
    render(<ChangelogDialog open onOpenChange={vi.fn()} />)
    await waitFor(() => {
      expect(mockGetChangelog).toHaveBeenCalledTimes(1)
    })
  })

  it('does not call getChangelog when the dialog is closed', () => {
    mockGetChangelog.mockResolvedValue([])
    render(<ChangelogDialog open={false} onOpenChange={vi.fn()} />)
    expect(mockGetChangelog).not.toHaveBeenCalled()
  })

  it('renders nothing visible when closed', () => {
    mockGetChangelog.mockResolvedValue(SAMPLE_ENTRIES)
    render(<ChangelogDialog open={false} onOpenChange={vi.fn()} />)
    expect(screen.queryByText('Changelog')).not.toBeInTheDocument()
    expect(screen.queryByText('v1.2.0')).not.toBeInTheDocument()
  })
})
