/**
 * Remote configuration client.
 *
 * Fetches GET /config from the Planfold backend service, validates the shape
 * defensively, and caches the last-good result in userData so the app stays
 * functional offline.
 *
 * Priority: network → cache → DEFAULT_REMOTE_CONFIG.
 * All errors are caught here; callers never receive a rejection.
 */

import { promises as fs } from 'fs'
import { join } from 'path'
import type { RemoteConfig, RemoteAnnouncement } from '../shared/ipc'
import { backendFetch } from './backend'

export const DEFAULT_REMOTE_CONFIG: RemoteConfig = {
  flags: {},
  announcement: null,
  minSupportedVersion: null
}

const CACHE_FILENAME = 'remote-config.json'

// ---------------------------------------------------------------------------
// Shape validation
// ---------------------------------------------------------------------------

function isValidAnnouncement(v: unknown): v is RemoteAnnouncement {
  if (v === null || typeof v !== 'object') return false
  const a = v as Record<string, unknown>
  return (
    typeof a.id === 'string' &&
    typeof a.title === 'string' &&
    typeof a.body === 'string' &&
    (a.level === 'info' || a.level === 'warn')
  )
}

function isValidFlags(v: unknown): v is Record<string, boolean> {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return false
  return Object.values(v as Record<string, unknown>).every((x) => typeof x === 'boolean')
}

function parseRemoteConfig(raw: unknown): RemoteConfig | null {
  if (raw === null || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>

  const flags = isValidFlags(obj.flags) ? obj.flags : null
  if (flags === null) return null

  const announcement =
    obj.announcement === null
      ? null
      : isValidAnnouncement(obj.announcement)
        ? obj.announcement
        : null

  // If announcement is present but invalid shape, still allow the config to
  // load with a null announcement rather than rejecting the whole payload.
  const minSupportedVersion =
    typeof obj.minSupportedVersion === 'string' ? obj.minSupportedVersion : null

  return { flags, announcement, minSupportedVersion }
}

// ---------------------------------------------------------------------------
// Cache helpers
// ---------------------------------------------------------------------------

export async function getCachedRemoteConfig(cacheDir: string): Promise<RemoteConfig | null> {
  try {
    const raw = await fs.readFile(join(cacheDir, CACHE_FILENAME), 'utf8')
    return parseRemoteConfig(JSON.parse(raw))
  } catch {
    return null
  }
}

export async function setCachedRemoteConfig(
  cacheDir: string,
  config: RemoteConfig
): Promise<void> {
  try {
    await fs.writeFile(join(cacheDir, CACHE_FILENAME), JSON.stringify(config, null, 2), 'utf8')
  } catch {
    // Cache write failure is non-fatal
  }
}

// ---------------------------------------------------------------------------
// Network fetch
// ---------------------------------------------------------------------------

export async function fetchRemoteConfig(): Promise<RemoteConfig | null> {
  try {
    const res = await backendFetch('/config')
    if (!res.ok) return null
    const json: unknown = await res.json()
    return parseRemoteConfig(json)
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Load remote config. Strategy: network → update cache + return; on failure
 * return last-good cache; if no cache return DEFAULT_REMOTE_CONFIG.
 * Never throws.
 */
export async function loadRemoteConfig(cacheDir: string): Promise<RemoteConfig> {
  try {
    const fromNetwork = await fetchRemoteConfig()
    if (fromNetwork !== null) {
      await setCachedRemoteConfig(cacheDir, fromNetwork)
      return fromNetwork
    }
  } catch {
    // fall through to cache
  }

  const cached = await getCachedRemoteConfig(cacheDir)
  return cached ?? DEFAULT_REMOTE_CONFIG
}
