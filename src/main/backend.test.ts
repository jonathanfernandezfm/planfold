/**
 * Unit tests for src/main/backend.ts (backendFetch)
 *
 * Mocks:
 *  - global fetch (vi.stubGlobal)
 *  - console.log (vi.spyOn)
 *  - electron (app.getPath → '/tmp' so backend-log doesn't crash)
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

// ---------------------------------------------------------------------------
// Mock electron so backend-log can call app.getPath without a real Electron ctx
// ---------------------------------------------------------------------------
vi.mock('electron', () => ({
  app: { getPath: vi.fn(() => '/tmp') }
}))

// ---------------------------------------------------------------------------
// Import after mocks
// ---------------------------------------------------------------------------
import { backendFetch, BackendError } from './backend'

// ---------------------------------------------------------------------------
// Setup: stub global fetch + spy on console.log before each test
// ---------------------------------------------------------------------------

const mockFetch = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', mockFetch)
  mockFetch.mockReset()
})

// ---------------------------------------------------------------------------
// Helper: build a minimal Response-like object
// ---------------------------------------------------------------------------
function makeFakeResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body)
  } as unknown as Response
}

// ---------------------------------------------------------------------------
// 1. Successful 200 response
// ---------------------------------------------------------------------------

describe('backendFetch — 200 success', () => {
  it('returns the parsed response body', async () => {
    const payload = { entries: [{ version: '1.0.0' }] }
    mockFetch.mockResolvedValue(makeFakeResponse(200, payload))

    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      const result = await backendFetch('/changelog')
      expect(result).toEqual(payload)
    } finally {
      consoleSpy.mockRestore()
    }
  })

  it('emits a log line containing [backend], GET, /changelog, and 200', async () => {
    mockFetch.mockResolvedValue(makeFakeResponse(200, { entries: [] }))

    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      await backendFetch('/changelog')
      expect(consoleSpy).toHaveBeenCalledTimes(1)
      const line = consoleSpy.mock.calls[0][0] as string
      expect(line).toContain('[backend]')
      expect(line).toContain('GET')
      expect(line).toContain('/changelog')
      expect(line).toContain('200')
    } finally {
      consoleSpy.mockRestore()
    }
  })
})

// ---------------------------------------------------------------------------
// 2. Non-2xx (400) response — throws BackendError + logs with status 400
// ---------------------------------------------------------------------------

describe('backendFetch — 400 non-2xx response', () => {
  it('throws BackendError with status 400', async () => {
    mockFetch.mockResolvedValue(makeFakeResponse(400, { error: 'bad request' }))

    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      await expect(backendFetch('/feedback', { method: 'POST' })).rejects.toBeInstanceOf(BackendError)
    } finally {
      consoleSpy.mockRestore()
    }
  })

  it('logs a line containing 400 before throwing', async () => {
    mockFetch.mockResolvedValue(makeFakeResponse(400, { error: 'bad request' }))

    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      await backendFetch('/feedback', { method: 'POST' }).catch(() => {})
      expect(consoleSpy).toHaveBeenCalledTimes(1)
      const line = consoleSpy.mock.calls[0][0] as string
      expect(line).toContain('[backend]')
      expect(line).toContain('400')
    } finally {
      consoleSpy.mockRestore()
    }
  })

  it('BackendError carries the correct status', async () => {
    mockFetch.mockResolvedValue(makeFakeResponse(400, { error: 'bad request' }))

    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      const err = await backendFetch('/feedback', { method: 'POST' }).catch((e: unknown) => e)
      expect(err).toBeInstanceOf(BackendError)
      expect((err as BackendError).status).toBe(400)
    } finally {
      consoleSpy.mockRestore()
    }
  })
})

// ---------------------------------------------------------------------------
// 3. Network failure — re-throws + logs ERR
// ---------------------------------------------------------------------------

describe('backendFetch — network failure', () => {
  it('re-throws the original error', async () => {
    const networkErr = new Error('ECONNREFUSED')
    mockFetch.mockRejectedValue(networkErr)

    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      await expect(backendFetch('/changelog')).rejects.toThrow('ECONNREFUSED')
    } finally {
      consoleSpy.mockRestore()
    }
  })

  it('logs a line containing ERR', async () => {
    mockFetch.mockRejectedValue(new Error('ECONNREFUSED'))

    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      await backendFetch('/changelog').catch(() => {})
      expect(consoleSpy).toHaveBeenCalledTimes(1)
      const line = consoleSpy.mock.calls[0][0] as string
      expect(line).toContain('[backend]')
      expect(line).toContain('ERR')
    } finally {
      consoleSpy.mockRestore()
    }
  })

  it('does not swallow the error (callers receive the throw)', async () => {
    mockFetch.mockRejectedValue(new TypeError('Failed to fetch'))

    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      let thrown = false
      await backendFetch('/changelog').catch(() => {
        thrown = true
      })
      expect(thrown).toBe(true)
    } finally {
      consoleSpy.mockRestore()
    }
  })
})
