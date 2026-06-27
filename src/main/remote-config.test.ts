/**
 * Tests for src/main/remote-config.ts
 *
 * Strategy: vi.mock('./backend') to control fetch behaviour; use real temp dirs
 * to exercise cache file read/write paths.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'

// ---------------------------------------------------------------------------
// Mock the backend module so we never hit the network
// ---------------------------------------------------------------------------
vi.mock('./backend', () => ({
  backendFetch: vi.fn()
}))

import { backendFetch } from './backend'
import {
  DEFAULT_REMOTE_CONFIG,
  fetchRemoteConfig,
  getCachedRemoteConfig,
  setCachedRemoteConfig,
  loadRemoteConfig
} from './remote-config'

const mockBackendFetch = vi.mocked(backendFetch)

function makeResponse(body: unknown, ok = true): Response {
  return {
    ok,
    json: async () => body
  } as unknown as Response
}

// ---------------------------------------------------------------------------
// Temp dirs
// ---------------------------------------------------------------------------
let cacheDir: string

beforeEach(() => {
  cacheDir = mkdtempSync(join(tmpdir(), 'planfold-rc-'))
  vi.clearAllMocks()
})

afterEach(() => {
  rmSync(cacheDir, { recursive: true, force: true })
})

// ============================================================================
// DEFAULT_REMOTE_CONFIG shape
// ============================================================================

describe('DEFAULT_REMOTE_CONFIG', () => {
  it('has empty flags, null announcement and null minSupportedVersion', () => {
    expect(DEFAULT_REMOTE_CONFIG).toEqual({
      flags: {},
      announcement: null,
      minSupportedVersion: null
    })
  })
})

// ============================================================================
// fetchRemoteConfig
// ============================================================================

describe('fetchRemoteConfig', () => {
  it('returns a valid config on successful network response', async () => {
    const payload = {
      flags: { newFeature: true },
      announcement: { id: 'a1', title: 'Hello', body: 'World', level: 'info' },
      minSupportedVersion: '1.2.0'
    }
    mockBackendFetch.mockResolvedValue(makeResponse(payload))

    const result = await fetchRemoteConfig()
    expect(result).toEqual(payload)
  })

  it('returns null when the HTTP response is not ok', async () => {
    mockBackendFetch.mockResolvedValue(makeResponse({}, false))
    expect(await fetchRemoteConfig()).toBeNull()
  })

  it('returns null when fetch throws (network error)', async () => {
    mockBackendFetch.mockRejectedValue(new Error('network error'))
    expect(await fetchRemoteConfig()).toBeNull()
  })

  it('returns null when the payload is missing required fields', async () => {
    mockBackendFetch.mockResolvedValue(makeResponse({ announcement: null }))
    expect(await fetchRemoteConfig()).toBeNull()
  })

  it('returns null for a malformed flags type', async () => {
    mockBackendFetch.mockResolvedValue(
      makeResponse({ flags: 'not-an-object', announcement: null, minSupportedVersion: null })
    )
    expect(await fetchRemoteConfig()).toBeNull()
  })

  it('returns null when flags values are not booleans', async () => {
    mockBackendFetch.mockResolvedValue(
      makeResponse({ flags: { feat: 'yes' }, announcement: null, minSupportedVersion: null })
    )
    expect(await fetchRemoteConfig()).toBeNull()
  })

  it('handles a valid config with announcement=null', async () => {
    const payload = { flags: {}, announcement: null, minSupportedVersion: null }
    mockBackendFetch.mockResolvedValue(makeResponse(payload))
    expect(await fetchRemoteConfig()).toEqual(payload)
  })

  it('treats an invalid announcement as null (falls back gracefully)', async () => {
    // Announcement is present but missing required 'level' field
    const payload = {
      flags: {},
      announcement: { id: 'x', title: 'T', body: 'B' }, // no 'level'
      minSupportedVersion: null
    }
    mockBackendFetch.mockResolvedValue(makeResponse(payload))
    const result = await fetchRemoteConfig()
    expect(result).toEqual({ flags: {}, announcement: null, minSupportedVersion: null })
  })
})

// ============================================================================
// getCachedRemoteConfig / setCachedRemoteConfig
// ============================================================================

describe('setCachedRemoteConfig + getCachedRemoteConfig', () => {
  it('round-trips a valid config', async () => {
    const config = {
      flags: { dark: false },
      announcement: { id: 'b1', title: 'Update', body: 'Details', level: 'warn' as const },
      minSupportedVersion: '2.0.0'
    }
    await setCachedRemoteConfig(cacheDir, config)
    expect(await getCachedRemoteConfig(cacheDir)).toEqual(config)
  })

  it('returns null when no cache file exists', async () => {
    expect(await getCachedRemoteConfig(cacheDir)).toBeNull()
  })

  it('returns null when the cache file contains invalid JSON', async () => {
    writeFileSync(join(cacheDir, 'remote-config.json'), 'not json', 'utf8')
    expect(await getCachedRemoteConfig(cacheDir)).toBeNull()
  })

  it('returns null when the cache file has wrong shape', async () => {
    writeFileSync(join(cacheDir, 'remote-config.json'), JSON.stringify({ oops: true }), 'utf8')
    expect(await getCachedRemoteConfig(cacheDir)).toBeNull()
  })
})

// ============================================================================
// loadRemoteConfig
// ============================================================================

describe('loadRemoteConfig', () => {
  it('returns network result and writes cache on success', async () => {
    const payload = { flags: { x: true }, announcement: null, minSupportedVersion: null }
    mockBackendFetch.mockResolvedValue(makeResponse(payload))

    const result = await loadRemoteConfig(cacheDir)
    expect(result).toEqual(payload)
    // Cache should now be populated
    expect(await getCachedRemoteConfig(cacheDir)).toEqual(payload)
  })

  it('returns cached config when network fails', async () => {
    const cached = { flags: { y: false }, announcement: null, minSupportedVersion: '1.0.0' }
    await setCachedRemoteConfig(cacheDir, cached)
    mockBackendFetch.mockRejectedValue(new Error('offline'))

    expect(await loadRemoteConfig(cacheDir)).toEqual(cached)
  })

  it('returns DEFAULT_REMOTE_CONFIG when network fails and cache is empty', async () => {
    mockBackendFetch.mockRejectedValue(new Error('offline'))
    expect(await loadRemoteConfig(cacheDir)).toEqual(DEFAULT_REMOTE_CONFIG)
  })

  it('returns DEFAULT_REMOTE_CONFIG when response is malformed and cache is empty', async () => {
    mockBackendFetch.mockResolvedValue(makeResponse({ bad: 'shape' }))
    expect(await loadRemoteConfig(cacheDir)).toEqual(DEFAULT_REMOTE_CONFIG)
  })

  it('prefers network over cache when both are available', async () => {
    const cached = { flags: { stale: true }, announcement: null, minSupportedVersion: null }
    await setCachedRemoteConfig(cacheDir, cached)
    const fresh = { flags: { fresh: true }, announcement: null, minSupportedVersion: null }
    mockBackendFetch.mockResolvedValue(makeResponse(fresh))

    expect(await loadRemoteConfig(cacheDir)).toEqual(fresh)
  })

  it('never throws even when fetch rejects', async () => {
    mockBackendFetch.mockRejectedValue(new Error('fatal'))
    await expect(loadRemoteConfig(cacheDir)).resolves.not.toThrow()
  })
})
