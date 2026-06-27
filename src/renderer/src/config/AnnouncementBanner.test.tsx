/**
 * Unit tests for AnnouncementBanner component.
 *
 * Self-contained: only uses localStorage + props — no IPC/Electron required.
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AnnouncementBanner } from './AnnouncementBanner'
import type { RemoteAnnouncement } from '@shared/ipc'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeAnnouncement(overrides?: Partial<RemoteAnnouncement>): RemoteAnnouncement {
  return {
    id: crypto.randomUUID(),
    title: 'Test announcement',
    body: 'This is the body text.',
    level: 'info',
    ...overrides
  }
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  localStorage.clear()
})

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('AnnouncementBanner', () => {
  it('renders title and body for an info announcement with a dismiss button', () => {
    const announcement = makeAnnouncement({ level: 'info' })
    render(<AnnouncementBanner announcement={announcement} />)

    expect(screen.getByText('Test announcement')).toBeInTheDocument()
    expect(screen.getByText('This is the body text.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /dismiss/i })).toBeInTheDocument()
  })

  it('renders without crashing for a warn announcement', () => {
    const announcement = makeAnnouncement({ level: 'warn', id: crypto.randomUUID() })
    render(<AnnouncementBanner announcement={announcement} />)

    expect(screen.getByText('Test announcement')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /dismiss/i })).toBeInTheDocument()
  })

  it('hides the banner after clicking the dismiss button', async () => {
    const user = userEvent.setup()
    const announcement = makeAnnouncement({ id: crypto.randomUUID() })
    render(<AnnouncementBanner announcement={announcement} />)

    expect(screen.getByText('Test announcement')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /dismiss/i }))

    expect(screen.queryByText('Test announcement')).not.toBeInTheDocument()
  })

  it('does not render raw Unicode glyphs', () => {
    const announcement = makeAnnouncement({ id: crypto.randomUUID(), level: 'warn' })
    render(<AnnouncementBanner announcement={announcement} />)

    expect(screen.queryByText('✕')).not.toBeInTheDocument()
    expect(screen.queryByText('⚠')).not.toBeInTheDocument()
    expect(screen.queryByText('ℹ')).not.toBeInTheDocument()
  })
})
