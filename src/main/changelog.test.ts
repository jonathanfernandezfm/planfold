/**
 * Unit tests for src/main/changelog.ts
 *
 * Mocks:
 *  - electron (app.getPath → temp dir)
 *  - ./backend (backendFetch)
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

// ---------------------------------------------------------------------------
// Hoisted mocks
// ---------------------------------------------------------------------------

const { mockGetPath, mockBackendFetch } = vi.hoisted(() => {
  return {
    mockGetPath: vi.fn((_key: string): string => '/tmp'),
    mockBackendFetch: vi.fn()
  }
})

vi.mock('electron', () => ({
  app: { getPath: mockGetPath }
}))

vi.mock('./backend', () => ({
  backendFetch: mockBackendFetch
}))

// ---------------------------------------------------------------------------
// Import after mocks
// ---------------------------------------------------------------------------

import { fetchChangelog } from './changelog'
import type { ChangelogEntry } from '../shared/ipc'

// ---------------------------------------------------------------------------
// Temp dir helpers
// ---------------------------------------------------------------------------

let tmpDir: string

beforeEach(() => {
  tmpDir = mkdtempSync(join(tmpdir(), 'planfold-changelog-'))
  mockGetPath.mockImplementation((key: string) => {
    if (key === 'userData') return tmpDir
    return '/tmp'
  })
  vi.clearAllMocks()
  mockGetPath.mockImplementation((key: string) => {
    if (key === 'userData') return tmpDir
    return '/tmp'
  })
})

afterEach(() => {
  rmSync(tmpDir, { recursive: true, force: true })
})

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const SAMPLE_ENTRIES: ChangelogEntry[] = [
  { version: '1.2.0', date: '2026-06-01', title: 'June update', notes: ['New feature A', 'Bug fix B'] },
  { version: '1.1.0', date: '2026-05-15', notes: ['Initial release'] }
]

function mockSuccess(entries: ChangelogEntry[]): void {
  mockBackendFetch.mockResolvedValue({ entries })
}

function mockNetworkError(): void {
  mockBackendFetch.mockRejectedValue(new Error('Network error'))
}

function mockHttpError(status: number): void {
  mockBackendFetch.mockRejectedValue(new Error(`HTTP ${status}`))
}

function mockMalformedPayload(payload: unknown): void {
  mockBackendFetch.mockResolvedValue(payload)
}

function cacheFile(): string {
  return join(tmpDir, 'changelog-cache.json')
}

// ---------------------------------------------------------------------------
// Tests: success path
// ---------------------------------------------------------------------------

describe('fetchChangelog — success', () => {
  it('returns entries from the backend', async () => {
    mockSuccess(SAMPLE_ENTRIES)
    const result = await fetchChangelog()
    expect(result).toEqual(SAMPLE_ENTRIES)
  })

  it('writes a cache file after a successful fetch', async () => {
    mockSuccess(SAMPLE_ENTRIES)
    await fetchChangelog()
    expect(existsSync(cacheFile())).toBe(true)
    const raw = JSON.parse(readFileSync(cacheFile(), 'utf8')) as { entries: ChangelogEntry[] }
    expect(raw.entries).toEqual(SAMPLE_ENTRIES)
  })

  it('filters out malformed entries in the payload array (partial validation)', async () => {
    const mixed = [
      ...SAMPLE_ENTRIES,
      { version: 123, date: 'bad', notes: [] } // invalid: version not a string
    ]
    mockMalformedPayload({ entries: mixed })
    const result = await fetchChangelog()
    // Only the two valid entries are returned
    expect(result).toEqual(SAMPLE_ENTRIES)
  })
})

// ---------------------------------------------------------------------------
// Tests: network failure → cache
// ---------------------------------------------------------------------------

describe('fetchChangelog — network failure', () => {
  it('returns cached entries when the network fails', async () => {
    // Prime the cache with a successful call first
    mockSuccess(SAMPLE_ENTRIES)
    await fetchChangelog()

    // Now simulate network failure
    mockNetworkError()
    const result = await fetchChangelog()
    expect(result).toEqual(SAMPLE_ENTRIES)
  })

  it('returns [] when the network fails and there is no cache', async () => {
    mockNetworkError()
    const result = await fetchChangelog()
    expect(result).toEqual([])
  })

  it('returns cached entries when the backend returns a non-2xx status', async () => {
    // Prime the cache
    mockSuccess(SAMPLE_ENTRIES)
    await fetchChangelog()

    // Now return 503
    mockHttpError(503)
    const result = await fetchChangelog()
    expect(result).toEqual(SAMPLE_ENTRIES)
  })
})

// ---------------------------------------------------------------------------
// Tests: malformed payload
// ---------------------------------------------------------------------------

describe('fetchChangelog — malformed payload', () => {
  it('returns [] for a completely malformed response body', async () => {
    mockMalformedPayload('not an object')
    const result = await fetchChangelog()
    expect(result).toEqual([])
  })

  it('returns [] when the payload has no "entries" array', async () => {
    mockMalformedPayload({ data: [] })
    const result = await fetchChangelog()
    expect(result).toEqual([])
  })

  it('never throws', async () => {
    mockNetworkError()
    await expect(fetchChangelog()).resolves.toBeDefined()
  })
})
