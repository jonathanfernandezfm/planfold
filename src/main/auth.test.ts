/**
 * Unit tests for src/main/auth.ts
 *
 * Strategy: mock sibling modules (`./secrets`, `./config`, `./backend`) so no
 * real I/O or Electron APIs are touched. `BackendError` is hoisted via
 * `vi.hoisted()` so the factory can reference it safely after hoisting.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

// ---------------------------------------------------------------------------
// Hoist helpers that vi.mock factories need to reference
// ---------------------------------------------------------------------------
const { mockBackendFetch, HoistedBackendError } = vi.hoisted(() => {
  class HoistedBackendError extends Error {
    status: number
    constructor(status: number, message: string) {
      super(message)
      this.name = 'BackendError'
      this.status = status
    }
  }
  const mockBackendFetch = vi.fn()
  return { mockBackendFetch, HoistedBackendError }
})

// ---------------------------------------------------------------------------
// Module mocks — vi.mock() is hoisted; use only hoisted values inside factory
// ---------------------------------------------------------------------------

vi.mock('./secrets', () => ({
  setSecret: vi.fn().mockResolvedValue(undefined),
  getSecret: vi.fn().mockResolvedValue(null),
  deleteSecret: vi.fn().mockResolvedValue(undefined)
}))

vi.mock('./config', () => ({
  readAuthEmail: vi.fn().mockResolvedValue(null),
  writeAuthEmail: vi.fn().mockResolvedValue(undefined),
  clearAuthEmail: vi.fn().mockResolvedValue(undefined)
}))

vi.mock('./backend', () => ({
  backendFetch: (...args: unknown[]) => mockBackendFetch(...args),
  BackendError: HoistedBackendError
}))

// ---------------------------------------------------------------------------
// Import modules AFTER mocks are registered
// ---------------------------------------------------------------------------

import { requestCode, verifyCode, currentUser, signOut, authStatus } from './auth'
import { setSecret, getSecret, deleteSecret } from './secrets'
import { readAuthEmail, writeAuthEmail, clearAuthEmail } from './config'

const CONFIG_PATH = '/fake/planfold.json'

beforeEach(() => {
  vi.clearAllMocks()
  mockBackendFetch.mockReset()
  vi.mocked(getSecret).mockResolvedValue(null)
  vi.mocked(readAuthEmail).mockResolvedValue(null)
})

// ---------------------------------------------------------------------------
// requestCode
// ---------------------------------------------------------------------------

describe('requestCode', () => {
  it('calls POST /auth/request with the email and returns an empty object when no devCode', async () => {
    mockBackendFetch.mockResolvedValue({ ok: true })
    const result = await requestCode('user@example.com', CONFIG_PATH)
    expect(mockBackendFetch).toHaveBeenCalledWith('/auth/request', {
      method: 'POST',
      body: JSON.stringify({ email: 'user@example.com' })
    })
    expect(result).toEqual({})
  })

  it('returns devCode when the backend provides one', async () => {
    mockBackendFetch.mockResolvedValue({ ok: true, devCode: '123456' })
    const result = await requestCode('dev@example.com', CONFIG_PATH)
    expect(result).toEqual({ devCode: '123456' })
  })
})

// ---------------------------------------------------------------------------
// verifyCode
// ---------------------------------------------------------------------------

describe('verifyCode', () => {
  it('stores the token and email on success and returns { ok: true, email }', async () => {
    mockBackendFetch.mockResolvedValue({
      token: 'tok_abc',
      user: { id: 'uid1', email: 'user@example.com' }
    })

    const result = await verifyCode('user@example.com', '123456', CONFIG_PATH)

    expect(result).toEqual({ ok: true, email: 'user@example.com' })
    expect(setSecret).toHaveBeenCalledWith('backend-session', 'tok_abc')
    expect(writeAuthEmail).toHaveBeenCalledWith(CONFIG_PATH, 'user@example.com')
  })

  it('returns { ok: false } on 401 without storing anything', async () => {
    mockBackendFetch.mockRejectedValue(new HoistedBackendError(401, 'invalid_code'))

    const result = await verifyCode('user@example.com', 'wrong', CONFIG_PATH)

    expect(result).toEqual({ ok: false })
    expect(setSecret).not.toHaveBeenCalled()
    expect(writeAuthEmail).not.toHaveBeenCalled()
  })

  it('propagates non-401 errors', async () => {
    mockBackendFetch.mockRejectedValue(new HoistedBackendError(500, 'server error'))
    await expect(verifyCode('user@example.com', '123', CONFIG_PATH)).rejects.toThrow('server error')
  })
})

// ---------------------------------------------------------------------------
// currentUser
// ---------------------------------------------------------------------------

describe('currentUser', () => {
  it('returns null when no token is stored', async () => {
    vi.mocked(getSecret).mockResolvedValue(null)
    const result = await currentUser(CONFIG_PATH)
    expect(result).toBeNull()
    expect(mockBackendFetch).not.toHaveBeenCalled()
  })

  it('calls GET /auth/me with Bearer token and returns { email }', async () => {
    vi.mocked(getSecret).mockResolvedValue('tok_abc')
    mockBackendFetch.mockResolvedValue({ user: { id: 'uid1', email: 'user@example.com' } })

    const result = await currentUser(CONFIG_PATH)

    expect(mockBackendFetch).toHaveBeenCalledWith('/auth/me', {
      headers: { Authorization: 'Bearer tok_abc' }
    })
    expect(result).toEqual({ email: 'user@example.com' })
  })

  it('returns null on 401 (token expired)', async () => {
    vi.mocked(getSecret).mockResolvedValue('tok_expired')
    mockBackendFetch.mockRejectedValue(new HoistedBackendError(401, 'Unauthorized'))
    const result = await currentUser(CONFIG_PATH)
    expect(result).toBeNull()
  })

  it('propagates non-401 errors', async () => {
    vi.mocked(getSecret).mockResolvedValue('tok_abc')
    mockBackendFetch.mockRejectedValue(new HoistedBackendError(500, 'internal error'))
    await expect(currentUser(CONFIG_PATH)).rejects.toThrow('internal error')
  })
})

// ---------------------------------------------------------------------------
// signOut
// ---------------------------------------------------------------------------

describe('signOut', () => {
  it('calls POST /auth/logout and then clears the token and email', async () => {
    vi.mocked(getSecret).mockResolvedValue('tok_abc')
    mockBackendFetch.mockResolvedValue({ ok: true })

    await signOut(CONFIG_PATH)

    expect(mockBackendFetch).toHaveBeenCalledWith('/auth/logout', {
      method: 'POST',
      headers: { Authorization: 'Bearer tok_abc' }
    })
    expect(deleteSecret).toHaveBeenCalledWith('backend-session')
    expect(clearAuthEmail).toHaveBeenCalledWith(CONFIG_PATH)
  })

  it('still clears local state even when the logout request fails', async () => {
    vi.mocked(getSecret).mockResolvedValue('tok_abc')
    mockBackendFetch.mockRejectedValue(new Error('network error'))

    await signOut(CONFIG_PATH)

    expect(deleteSecret).toHaveBeenCalledWith('backend-session')
    expect(clearAuthEmail).toHaveBeenCalledWith(CONFIG_PATH)
  })

  it('skips the logout request when no token is stored', async () => {
    vi.mocked(getSecret).mockResolvedValue(null)

    await signOut(CONFIG_PATH)

    expect(mockBackendFetch).not.toHaveBeenCalled()
    expect(deleteSecret).toHaveBeenCalledWith('backend-session')
    expect(clearAuthEmail).toHaveBeenCalledWith(CONFIG_PATH)
  })
})

// ---------------------------------------------------------------------------
// authStatus
// ---------------------------------------------------------------------------

describe('authStatus', () => {
  it('returns { signedIn: false, email: null } when no token exists', async () => {
    vi.mocked(getSecret).mockResolvedValue(null)
    const result = await authStatus(CONFIG_PATH)
    expect(result).toEqual({ signedIn: false, email: null })
  })

  it('returns { signedIn: true, email } when a token and email are stored', async () => {
    vi.mocked(getSecret).mockResolvedValue('tok_abc')
    vi.mocked(readAuthEmail).mockResolvedValue('user@example.com')

    const result = await authStatus(CONFIG_PATH)
    expect(result).toEqual({ signedIn: true, email: 'user@example.com' })
  })

  it('returns { signedIn: true, email: null } when a token exists but no email is stored', async () => {
    vi.mocked(getSecret).mockResolvedValue('tok_abc')
    vi.mocked(readAuthEmail).mockResolvedValue(null)

    const result = await authStatus(CONFIG_PATH)
    expect(result).toEqual({ signedIn: true, email: null })
  })

  it('does not make any network requests', async () => {
    vi.mocked(getSecret).mockResolvedValue('tok_abc')
    vi.mocked(readAuthEmail).mockResolvedValue('user@example.com')

    await authStatus(CONFIG_PATH)
    expect(mockBackendFetch).not.toHaveBeenCalled()
  })
})
