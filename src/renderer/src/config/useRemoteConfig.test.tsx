/**
 * Tests for useRemoteConfig hook.
 *
 * Environment: jsdom (matched by *.tsx glob in vitest.config.ts).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import type { RemoteConfig } from '@shared/ipc'
import { useRemoteConfig } from './useRemoteConfig'

// ---------------------------------------------------------------------------
// Mock window.planfold
// ---------------------------------------------------------------------------

const mockGetRemoteConfig = vi.fn<() => Promise<RemoteConfig>>()

beforeEach(() => {
  vi.stubGlobal('planfold', { getRemoteConfig: mockGetRemoteConfig })
  localStorage.clear()
  vi.clearAllMocks()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

// ---------------------------------------------------------------------------
// Helper component that exposes the hook output
// ---------------------------------------------------------------------------

function HookHarness(): JSX.Element {
  const { loading, announcement, flags, minSupportedVersion } = useRemoteConfig()
  return (
    <div>
      <span data-testid="loading">{String(loading)}</span>
      <span data-testid="announcement-id">{announcement?.id ?? 'none'}</span>
      <span data-testid="flags">{JSON.stringify(flags)}</span>
      <span data-testid="min-version">{minSupportedVersion ?? 'null'}</span>
    </div>
  )
}

// ============================================================================
// useRemoteConfig
// ============================================================================

describe('useRemoteConfig', () => {
  it('starts in loading state', async () => {
    let resolve!: (v: RemoteConfig) => void
    mockGetRemoteConfig.mockReturnValue(new Promise((r) => (resolve = r)))

    render(<HookHarness />)
    expect(screen.getByTestId('loading').textContent).toBe('true')

    // Resolve to avoid act() warnings
    await act(async () => {
      resolve({ flags: {}, announcement: null, minSupportedVersion: null })
    })
  })

  it('populates config after promise resolves', async () => {
    const config: RemoteConfig = {
      flags: { feat: true },
      announcement: { id: 'ann1', title: 'Hi', body: 'There', level: 'info' },
      minSupportedVersion: '1.0.0'
    }
    mockGetRemoteConfig.mockResolvedValue(config)

    await act(async () => {
      render(<HookHarness />)
    })

    expect(screen.getByTestId('loading').textContent).toBe('false')
    expect(screen.getByTestId('announcement-id').textContent).toBe('ann1')
    expect(screen.getByTestId('flags').textContent).toBe('{"feat":true}')
    expect(screen.getByTestId('min-version').textContent).toBe('1.0.0')
  })

  it('falls back to empty defaults when the IPC call rejects', async () => {
    mockGetRemoteConfig.mockRejectedValue(new Error('ipc error'))

    await act(async () => {
      render(<HookHarness />)
    })

    expect(screen.getByTestId('loading').textContent).toBe('false')
    expect(screen.getByTestId('announcement-id').textContent).toBe('none')
    expect(screen.getByTestId('flags').textContent).toBe('{}')
  })
})
