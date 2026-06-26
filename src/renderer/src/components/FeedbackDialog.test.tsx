import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FeedbackDialog } from './FeedbackDialog'

function setup(): void {
  Object.defineProperty(window, 'planfold', {
    value: {
      submitFeedback: vi.fn().mockResolvedValue(undefined)
    },
    writable: true,
    configurable: true
  })
}

beforeEach(() => {
  setup()
})

describe('FeedbackDialog', () => {
  it('renders the dialog title when open', () => {
    render(<FeedbackDialog open onOpenChange={vi.fn()} />)
    expect(screen.getByText('Send feedback')).toBeInTheDocument()
  })

  it('does not render when closed', () => {
    render(<FeedbackDialog open={false} onOpenChange={vi.fn()} />)
    expect(screen.queryByText('Send feedback')).not.toBeInTheDocument()
  })

  it('Send button is disabled when message is empty', () => {
    render(<FeedbackDialog open onOpenChange={vi.fn()} />)
    const sendButton = screen.getByRole('button', { name: /send/i })
    expect(sendButton).toBeDisabled()
  })

  it('calls submitFeedback and closes on successful send', async () => {
    const onOpenChange = vi.fn()
    render(<FeedbackDialog open onOpenChange={onOpenChange} />)

    const textarea = screen.getByRole('textbox', { name: /feedback message/i })
    await userEvent.type(textarea, 'This is my feedback')

    const sendButton = screen.getByRole('button', { name: /send/i })
    expect(sendButton).not.toBeDisabled()

    fireEvent.click(sendButton)

    await waitFor(() => {
      expect(window.planfold.submitFeedback).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'This is my feedback',
          category: 'bug'
        })
      )
    })

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false)
    })
  })

  it('shows an inline error and keeps dialog open on failure', async () => {
    const onOpenChange = vi.fn()
    ;(window.planfold.submitFeedback as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new Error('Network error')
    )

    render(<FeedbackDialog open onOpenChange={onOpenChange} />)

    const textarea = screen.getByRole('textbox', { name: /feedback message/i })
    await userEvent.type(textarea, 'Some feedback')

    fireEvent.click(screen.getByRole('button', { name: /send/i }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument()
      expect(screen.getByRole('alert')).toHaveTextContent('Network error')
    })

    expect(onOpenChange).not.toHaveBeenCalledWith(false)
  })

  it('Cancel button closes the dialog', () => {
    const onOpenChange = vi.fn()
    render(<FeedbackDialog open onOpenChange={onOpenChange} />)
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})
