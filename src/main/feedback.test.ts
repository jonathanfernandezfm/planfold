import { describe, it, expect, vi, beforeEach } from 'vitest'
import { submitFeedback } from './feedback'

// ---------------------------------------------------------------------------
// Mock electron so we don't need a real Electron context
// ---------------------------------------------------------------------------
vi.mock('electron', () => ({
  app: { getVersion: vi.fn(() => '0.0.1') }
}))

// ---------------------------------------------------------------------------
// Mock the backend module so we control fetch responses.
// FakeBackendError is hoisted so it's available in the vi.mock factory and
// can be thrown from mockBackendFetch — feedback.ts's instanceof check then
// matches because the mock exports the same class as the import.
// ---------------------------------------------------------------------------
const { FakeBackendError } = vi.hoisted(() => {
  class FakeBackendError extends Error {
    constructor(public readonly status: number, message: string) {
      super(message)
      this.name = 'BackendError'
    }
  }
  return { FakeBackendError }
})

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockBackendFetch = vi.fn<any>()

vi.mock('./backend', () => ({
  backendBaseUrl: () => 'http://localhost:8787',
  BackendError: FakeBackendError,
  backendFetch: (...args: unknown[]) => mockBackendFetch(...args)
}))

beforeEach(() => {
  mockBackendFetch.mockReset()
})

// ---------------------------------------------------------------------------
// Valid submit
// ---------------------------------------------------------------------------

describe('submitFeedback — valid input', () => {
  it('returns { ok: true, id } on a 202 response', async () => {
    mockBackendFetch.mockResolvedValue({ ok: true, id: 'abc123' })

    const result = await submitFeedback({ category: 'bug', message: 'Something broke' })

    expect(result).toEqual({ ok: true, id: 'abc123' })
    expect(mockBackendFetch).toHaveBeenCalledTimes(1)

    const [path, opts] = mockBackendFetch.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/feedback')
    expect(opts.method).toBe('POST')
    const body = JSON.parse(opts.body as string)
    expect(body.category).toBe('bug')
    expect(body.message).toBe('Something broke')
    expect(body.appVersion).toBe('0.0.1')
    expect(body.contact).toBeUndefined()
  })

  it('includes contact when provided', async () => {
    mockBackendFetch.mockResolvedValue({ ok: true, id: 'xyz' })

    await submitFeedback({ category: 'idea', message: 'Would love feature X', contact: 'me@test.com' })

    const body = JSON.parse((mockBackendFetch.mock.calls[0] as [string, RequestInit])[1].body as string)
    expect(body.contact).toBe('me@test.com')
  })
})

// ---------------------------------------------------------------------------
// Validation — no network hit
// ---------------------------------------------------------------------------

describe('submitFeedback — invalid category', () => {
  it('returns { ok: false, error: "invalid" } without calling the network', async () => {
    const result = await submitFeedback({ category: 'spam' as 'bug', message: 'Hello' })
    expect(result).toEqual({ ok: false, error: 'invalid' })
    expect(mockBackendFetch).not.toHaveBeenCalled()
  })
})

describe('submitFeedback — empty message', () => {
  it('returns { ok: false, error: "invalid" } for empty string', async () => {
    const result = await submitFeedback({ category: 'bug', message: '' })
    expect(result).toEqual({ ok: false, error: 'invalid' })
    expect(mockBackendFetch).not.toHaveBeenCalled()
  })

  it('returns { ok: false, error: "invalid" } for whitespace-only message', async () => {
    const result = await submitFeedback({ category: 'bug', message: '   ' })
    expect(result).toEqual({ ok: false, error: 'invalid' })
    expect(mockBackendFetch).not.toHaveBeenCalled()
  })
})

describe('submitFeedback — message too long', () => {
  it('returns { ok: false, error: "invalid" } when message exceeds 5000 chars', async () => {
    const result = await submitFeedback({ category: 'other', message: 'x'.repeat(5001) })
    expect(result).toEqual({ ok: false, error: 'invalid' })
    expect(mockBackendFetch).not.toHaveBeenCalled()
  })

  it('accepts exactly 5000 chars', async () => {
    mockBackendFetch.mockResolvedValue({ ok: true, id: 'ok' })
    const result = await submitFeedback({ category: 'other', message: 'x'.repeat(5000) })
    expect(result.ok).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// Network failure
// ---------------------------------------------------------------------------

describe('submitFeedback — network failure', () => {
  it('returns { ok: false, error: "offline" } when fetch throws', async () => {
    mockBackendFetch.mockRejectedValue(new Error('ECONNREFUSED'))

    const result = await submitFeedback({ category: 'bug', message: 'Crash on save' })
    expect(result).toEqual({ ok: false, error: 'offline' })
  })

  it('returns { ok: false, error: "offline" } for non-2xx non-400 HTTP status', async () => {
    mockBackendFetch.mockRejectedValue(new FakeBackendError(500, 'HTTP 500'))

    const result = await submitFeedback({ category: 'idea', message: 'Server error' })
    expect(result).toEqual({ ok: false, error: 'offline' })
  })
})

// ---------------------------------------------------------------------------
// Backend 400 → invalid
// ---------------------------------------------------------------------------

describe('submitFeedback — backend 400 response', () => {
  it('returns { ok: false, error: "invalid" } on 400', async () => {
    mockBackendFetch.mockRejectedValue(new FakeBackendError(400, 'invalid'))

    const result = await submitFeedback({ category: 'bug', message: 'Server rejected' })
    expect(result).toEqual({ ok: false, error: 'invalid' })
  })
})
