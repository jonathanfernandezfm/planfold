/**
 * Feedback submission — validates, then forwards to the backend service's
 * /feedback endpoint. Failures are non-throwing; all outcomes return a
 * discriminated result.
 *
 * Privacy: only user-typed content (category, message, contact) and the
 * app version are sent. No automatic identity or telemetry.
 */

import { app } from 'electron'
import { backendFetch, BackendError } from './backend'

export type FeedbackCategory = 'bug' | 'idea' | 'other'

export interface FeedbackInput {
  category: FeedbackCategory
  message: string
  contact?: string
}

export interface FeedbackResult {
  ok: boolean
  id?: string
  error?: string
}

const VALID_CATEGORIES = new Set<string>(['bug', 'idea', 'other'])
const MAX_MESSAGE_LENGTH = 5000

export async function submitFeedback(input: FeedbackInput): Promise<FeedbackResult> {
  const { category, message, contact } = input

  // Validate before hitting the network
  if (!VALID_CATEGORIES.has(category)) {
    return { ok: false, error: 'invalid' }
  }
  if (!message || message.trim().length === 0) {
    return { ok: false, error: 'invalid' }
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    return { ok: false, error: 'invalid' }
  }

  const appVersion = app.getVersion()

  const body: Record<string, string> = { category, message, appVersion }
  if (contact) body.contact = contact

  try {
    const json = await backendFetch<{ ok: boolean; id: string }>('/feedback', {
      method: 'POST',
      body: JSON.stringify(body)
    })
    return { ok: true, id: json.id }
  } catch (err) {
    if (err instanceof BackendError && err.status === 400) {
      return { ok: false, error: 'invalid' }
    }
    return { ok: false, error: 'offline' }
  }
}
