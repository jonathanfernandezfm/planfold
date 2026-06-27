/**
 * Tests for src/main/vault-watcher.ts
 *
 * Uses a real OS temp directory so the OS-level fs.watch callback fires.
 * The test is non-recursive (avoids cross-platform recursive-watch
 * availability issues in CI) and instead watches a flat temp dir — this still
 * exercises debouncing and disposer behaviour fully.
 *
 * Timeouts are generous (up to 2 s per poll) to accommodate slow CI I/O.
 */

import { describe, it, expect, afterEach } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { watchVault } from './vault-watcher'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Poll until predicate is true or we time out. */
async function waitUntil(predicate: () => boolean, timeoutMs = 2000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (predicate()) return true
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  return false
}

// ---------------------------------------------------------------------------
// Temp dir bookkeeping
// ---------------------------------------------------------------------------

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'planfold-watcher-test-'))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  while (tempDirs.length) {
    const d = tempDirs.pop()!
    try {
      rmSync(d, { recursive: true, force: true })
    } catch {
      // ignore cleanup errors
    }
  }
})

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('watchVault', () => {
  it('calls onChange when a file is written into the watched directory', async () => {
    const dir = makeTempDir()
    let callCount = 0
    const dispose = watchVault(dir, () => {
      callCount++
    })

    try {
      // Write a file — this should trigger the watcher
      writeFileSync(join(dir, 'plan.md'), '# Hello\n')

      const fired = await waitUntil(() => callCount >= 1)
      expect(fired, 'onChange should have been called within 2 s').toBe(true)
      expect(callCount).toBeGreaterThanOrEqual(1)
    } finally {
      dispose()
    }
  })

  it('debounces: rapid writes produce fewer calls than writes', async () => {
    const dir = makeTempDir()
    let callCount = 0
    const dispose = watchVault(dir, () => {
      callCount++
    })

    try {
      // Write 5 files in quick succession (synchronously)
      for (let i = 0; i < 5; i++) {
        writeFileSync(join(dir, `plan-${i}.md`), `# Plan ${i}\n`)
      }

      // Wait long enough for the debounce to settle
      await new Promise((resolve) => setTimeout(resolve, 600))

      // The debounce should have collapsed the 5 writes into far fewer calls
      expect(callCount).toBeGreaterThanOrEqual(1)
      expect(callCount).toBeLessThan(5)
    } finally {
      dispose()
    }
  })

  it('disposer stops the watcher — no more calls after disposal', async () => {
    const dir = makeTempDir()
    let callCount = 0
    const dispose = watchVault(dir, () => {
      callCount++
    })

    // Trigger at least one call to confirm the watcher is working
    writeFileSync(join(dir, 'trigger.md'), '# trigger\n')
    await waitUntil(() => callCount >= 1)
    const countAfterFirstWrite = callCount

    // Dispose the watcher
    dispose()

    // Write another file — this should NOT trigger onChange
    writeFileSync(join(dir, 'after-dispose.md'), '# after\n')

    // Give the OS some time to deliver events (if the watcher were still active)
    await new Promise((resolve) => setTimeout(resolve, 500))

    expect(callCount, 'no further onChange calls after dispose').toBe(countAfterFirstWrite)
  })

  it('returns a no-op disposer gracefully when given a non-existent directory', () => {
    // watchVault should not throw; it should return a callable no-op disposer
    const dispose = watchVault('/this/path/does/not/exist/ever', () => {})
    expect(() => dispose()).not.toThrow()
  })

  it('disposer is safe to call multiple times', () => {
    const dir = makeTempDir()
    const dispose = watchVault(dir, () => {})
    expect(() => {
      dispose()
      dispose()
    }).not.toThrow()
  })
})
