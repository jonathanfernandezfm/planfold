import { describe, it, expect, vi } from 'vitest'
import { isCliInstalled } from './cli-detect'

const fakeSpawn = (status: number | null) =>
  vi.fn(() => ({ status })) as unknown as Parameters<typeof isCliInstalled>[1]

describe('isCliInstalled', () => {
  it('is true when --version exits 0', () => {
    expect(isCliInstalled('claude', fakeSpawn(0))).toBe(true)
  })
  it('is false on non-zero exit (binary present but failing)', () => {
    expect(isCliInstalled('claude', fakeSpawn(1))).toBe(false)
  })
  it('is false on null status (ENOENT — not on PATH)', () => {
    expect(isCliInstalled('codex', fakeSpawn(null))).toBe(false)
  })
})
