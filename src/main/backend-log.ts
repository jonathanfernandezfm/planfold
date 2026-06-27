/**
 * Lightweight logging for backend HTTP requests.
 * Main-process only — never import from renderer or preload.
 *
 * Each call emits a single line to console.log AND best-effort appends it to
 * `planfold-backend.log` in the Electron logs directory. The file write is
 * fire-and-forget: it never throws into the caller.
 */

import { appendFile } from 'fs/promises'
import { join } from 'path'

export interface BackendRequestEntry {
  method: string
  path: string
  status: number | 'ERR'
  durationMs: number
  error?: string
}

function formatLine(entry: BackendRequestEntry): string {
  const { method, path, status, durationMs, error } = entry
  const base = `[backend] ${method} ${path} ${status} (${durationMs}ms)`
  return error ? `${base} ${error}` : base
}

/** Lazily resolved Electron logs directory (null outside Electron / in tests). */
let logsDir: string | null | undefined = undefined

function resolveLogsDir(): string | null {
  if (logsDir !== undefined) return logsDir
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { app } = require('electron') as { app: { getPath: (name: string) => string } }
    logsDir = app.getPath('logs')
  } catch {
    logsDir = null
  }
  return logsDir
}

/**
 * Log a single backend HTTP request.
 * Format: `[backend] POST /feedback 202 (123ms)`
 * On network error: `[backend] GET /changelog ERR (45ms) Error: ECONNREFUSED`
 */
export function logBackendRequest(entry: BackendRequestEntry): void {
  const line = formatLine(entry)
  // eslint-disable-next-line no-console
  console.log(line)

  const dir = resolveLogsDir()
  if (dir !== null) {
    void appendFile(join(dir, 'planfold-backend.log'), line + '\n').catch(() => {})
  }
}
