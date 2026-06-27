/**
 * Unit tests for NotificationsButton component.
 *
 * Self-contained: only uses localStorage + props — no IPC/Electron required.
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { NotificationsButton } from './NotificationsButton'
import type { RemoteAnnouncement } from '@shared/ipc'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeAnnouncement(overrides?: Partial<RemoteAnnouncement>): RemoteAnnouncement {
  return {
    id: 'test-announcement-id',
    title: 'Test announcement title',
    body: 'Test announcement body.',
    level: 'info',
    ...overrides
  }
}

const DISMISSED_KEY = 'planfold.dismissed-announcement.test-announcement-id'

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  localStorage.clear()
})

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('NotificationsButton', () => {
  it('renders the bell button', () => {
    render(<NotificationsButton announcement={null} />)
    expect(screen.getByRole('button', { name: /notifications/i })).toBeInTheDocument()
  })

  it('shows a dot indicator when there is an unread announcement', () => {
    const announcement = makeAnnouncement()
    const { container } = render(<NotificationsButton announcement={announcement} />)
    // The dot is an aria-hidden span with bg-accent class
    const dot = container.querySelector('.bg-accent')
    expect(dot).toBeInTheDocument()
  })

  it('does not show a dot when announcement is null', () => {
    const { container } = render(<NotificationsButton announcement={null} />)
    const dot = container.querySelector('.bg-accent')
    expect(dot).not.toBeInTheDocument()
  })

  it('does not show a dot when the announcement has been previously dismissed', () => {
    localStorage.setItem(DISMISSED_KEY, '1')
    const announcement = makeAnnouncement()
    const { container } = render(<NotificationsButton announcement={announcement} />)
    const dot = container.querySelector('.bg-accent')
    expect(dot).not.toBeInTheDocument()
  })

  it('opens a popover showing the announcement title when the bell is clicked', async () => {
    const user = userEvent.setup()
    const announcement = makeAnnouncement({ title: 'Important update' })
    render(<NotificationsButton announcement={announcement} />)

    expect(screen.queryByText('Important update')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /notifications/i }))

    expect(await screen.findByText('Important update')).toBeInTheDocument()
  })

  it('shows announcement body in the popover', async () => {
    const user = userEvent.setup()
    const announcement = makeAnnouncement({ body: 'Details here.' })
    render(<NotificationsButton announcement={announcement} />)

    await user.click(screen.getByRole('button', { name: /notifications/i }))

    expect(await screen.findByText('Details here.')).toBeInTheDocument()
  })

  it('shows "No notifications" when there is no announcement', async () => {
    const user = userEvent.setup()
    render(<NotificationsButton announcement={null} />)

    await user.click(screen.getByRole('button', { name: /notifications/i }))

    expect(await screen.findByText(/no notifications/i)).toBeInTheDocument()
  })

  it('clicking "Mark as read" removes the dot and persists to localStorage', async () => {
    const user = userEvent.setup()
    const announcement = makeAnnouncement()
    const { container } = render(<NotificationsButton announcement={announcement} />)

    // Dot should be present initially
    expect(container.querySelector('.bg-accent')).toBeInTheDocument()

    // Open popover
    await user.click(screen.getByRole('button', { name: /notifications/i }))

    // Click Mark as read
    const markReadBtn = await screen.findByRole('button', { name: /mark as read/i })
    await user.click(markReadBtn)

    // Dot should be gone
    expect(container.querySelector('.bg-accent')).not.toBeInTheDocument()

    // State persisted to localStorage
    expect(localStorage.getItem(DISMISSED_KEY)).toBe('1')
  })
})
