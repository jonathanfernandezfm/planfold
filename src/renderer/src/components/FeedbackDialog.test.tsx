import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FeedbackDialog } from './FeedbackDialog'
import type { FeedbackInput, FeedbackResult } from '@shared/ipc'

// ---------------------------------------------------------------------------
// Mock window.planfold.submitFeedback
// ---------------------------------------------------------------------------
const mockSubmitFeedback = vi.fn<(input: FeedbackInput) => Promise<FeedbackResult>>()

beforeEach(() => {
  mockSubmitFeedback.mockReset()
  // Default: succeed
  mockSubmitFeedback.mockResolvedValue({ ok: true, id: 'test-id' })
  Object.defineProperty(window, 'planfold', {
    value: { submitFeedback: mockSubmitFeedback },
    writable: true,
    configurable: true
  })
})

// ---------------------------------------------------------------------------
// Open / closed
// ---------------------------------------------------------------------------

describe('FeedbackDialog', () => {
  it('renders nothing when closed', () => {
    render(<FeedbackDialog open={false} onOpenChange={vi.fn()} />)
    expect(screen.queryByText('Send feedback')).not.toBeInTheDocument()
  })

  it('renders the form when open', () => {
    render(<FeedbackDialog open onOpenChange={vi.fn()} />)
    // Title renders (DialogTitle)
    expect(screen.getByRole('heading', { name: /Send feedback/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/Category/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Message/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Email/i)).toBeInTheDocument()
  })
})

// ---------------------------------------------------------------------------
// Submission calls IPC with typed values
// ---------------------------------------------------------------------------

describe('FeedbackDialog — submit calls IPC', () => {
  it('calls submitFeedback with category, message, and no contact when contact is blank', async () => {
    const user = userEvent.setup()
    render(<FeedbackDialog open onOpenChange={vi.fn()} />)

    // Select "idea" category
    await user.selectOptions(screen.getByLabelText(/Category/i), 'idea')
    // Type message
    await user.type(screen.getByLabelText(/Message/i), 'Would be great to have X')
    // Submit
    await user.click(screen.getByRole('button', { name: /Send feedback/i }))

    await waitFor(() => {
      expect(mockSubmitFeedback).toHaveBeenCalledWith({
        category: 'idea',
        message: 'Would be great to have X'
      })
    })
  })

  it('includes contact when filled in', async () => {
    const user = userEvent.setup()
    render(<FeedbackDialog open onOpenChange={vi.fn()} />)

    await user.type(screen.getByLabelText(/Message/i), 'Bug report')
    await user.type(screen.getByLabelText(/Email/i), 'me@example.com')
    await user.click(screen.getByRole('button', { name: /Send feedback/i }))

    await waitFor(() => {
      expect(mockSubmitFeedback).toHaveBeenCalledWith({
        category: 'bug',
        message: 'Bug report',
        contact: 'me@example.com'
      })
    })
  })
})

// ---------------------------------------------------------------------------
// Success state
// ---------------------------------------------------------------------------

describe('FeedbackDialog — success', () => {
  it('shows "Thanks — sent" after a successful submission', async () => {
    const user = userEvent.setup()
    mockSubmitFeedback.mockResolvedValue({ ok: true, id: 'success-id' })
    render(<FeedbackDialog open onOpenChange={vi.fn()} />)

    await user.type(screen.getByLabelText(/Message/i), 'Good job!')
    await user.click(screen.getByRole('button', { name: /Send feedback/i }))

    await waitFor(() => {
      expect(screen.getByText(/Thanks — sent/i)).toBeInTheDocument()
    })
    // Form is no longer shown
    expect(screen.queryByLabelText(/Message/i)).not.toBeInTheDocument()
  })
})

// ---------------------------------------------------------------------------
// Error states
// ---------------------------------------------------------------------------

describe('FeedbackDialog — error: offline', () => {
  it('shows an offline error message when the backend is unreachable', async () => {
    const user = userEvent.setup()
    mockSubmitFeedback.mockResolvedValue({ ok: false, error: 'offline' })
    render(<FeedbackDialog open onOpenChange={vi.fn()} />)

    await user.type(screen.getByLabelText(/Message/i), 'Crash on save')
    await user.click(screen.getByRole('button', { name: /Send feedback/i }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument()
      expect(screen.getByRole('alert')).toHaveTextContent(/connection/i)
    })
    // Form stays visible so user can retry
    expect(screen.getByLabelText(/Message/i)).toBeInTheDocument()
  })
})

describe('FeedbackDialog — error: invalid', () => {
  it('shows a generic error message on invalid response', async () => {
    const user = userEvent.setup()
    mockSubmitFeedback.mockResolvedValue({ ok: false, error: 'invalid' })
    render(<FeedbackDialog open onOpenChange={vi.fn()} />)

    await user.type(screen.getByLabelText(/Message/i), 'Test')
    await user.click(screen.getByRole('button', { name: /Send feedback/i }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument()
      expect(screen.getByRole('alert')).toHaveTextContent(/check your input/i)
    })
  })
})

// ---------------------------------------------------------------------------
// Submit button disabled when message is empty
// ---------------------------------------------------------------------------

describe('FeedbackDialog — submit button', () => {
  it('is disabled when message is empty', () => {
    render(<FeedbackDialog open onOpenChange={vi.fn()} />)
    expect(screen.getByRole('button', { name: /Send feedback/i })).toBeDisabled()
  })

  it('is enabled when message is non-empty', async () => {
    const user = userEvent.setup()
    render(<FeedbackDialog open onOpenChange={vi.fn()} />)
    await user.type(screen.getByLabelText(/Message/i), 'Hi')
    expect(screen.getByRole('button', { name: /Send feedback/i })).not.toBeDisabled()
  })
})
