/**
 * Fetches the changelog from the backend service and caches it locally.
 *
 * Guarantees:
 *  - Never throws — always resolves with ChangelogEntry[] (possibly empty).
 *  - On network failure: returns the last cached entries, or [] if no cache.
 *  - Malformed/unexpected payloads are silently ignored (returns cache / []).
 */

import { app } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import type { ChangelogEntry } from '../shared/ipc'
import { backendFetch } from './backend'

const CACHE_FILENAME = 'changelog-cache.json'

function cachePath(): string {
  return join(app.getPath('userData'), CACHE_FILENAME)
}

function isChangelogEntry(v: unknown): v is ChangelogEntry {
  if (!v || typeof v !== 'object') return false
  const obj = v as Record<string, unknown>
  return (
    typeof obj.version === 'string' &&
    typeof obj.date === 'string' &&
    Array.isArray(obj.notes) &&
    (obj.notes as unknown[]).every((n) => typeof n === 'string') &&
    (obj.title === undefined || typeof obj.title === 'string')
  )
}

function parsePayload(body: unknown): ChangelogEntry[] | null {
  if (!body || typeof body !== 'object') return null
  const obj = body as Record<string, unknown>
  if (!Array.isArray(obj.entries)) return null
  const entries = (obj.entries as unknown[]).filter(isChangelogEntry)
  return entries
}

async function readCache(): Promise<ChangelogEntry[] | null> {
  try {
    const raw = await fs.readFile(cachePath(), 'utf8')
    const parsed = JSON.parse(raw) as unknown
    return parsePayload(parsed)
  } catch {
    return null
  }
}

async function writeCache(entries: ChangelogEntry[]): Promise<void> {
  try {
    await fs.writeFile(cachePath(), JSON.stringify({ entries }), 'utf8')
  } catch {
    // Non-fatal: cache write failure should never surface to the user
  }
}

export async function fetchChangelog(): Promise<ChangelogEntry[]> {
  try {
    const body = await backendFetch<unknown>('/changelog')
    const entries = parsePayload(body)
    if (entries === null) throw new Error('Malformed payload')
    await writeCache(entries)
    return entries
  } catch {
    return (await readCache()) ?? []
  }
}
