/**
 * Minimal typed HTTP helper for the planfold backend service.
 * Main-process only — never import from renderer or preload.
 *
 * Base URL: process.env.PLANFOLD_BACKEND_URL ?? 'http://localhost:8787'
 */

import { logBackendRequest } from './backend-log'

export function backendBaseUrl(): string {
  return process.env['PLANFOLD_BACKEND_URL'] ?? 'http://localhost:8787'
}

/** Thrown when the backend responds with a non-OK HTTP status. */
export class BackendError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message)
    this.name = 'BackendError'
  }
}

/**
 * Fetch from the backend, parse JSON, and throw `BackendError` on non-2xx.
 * Uses global `fetch` (available in Node 20 / Electron main).
 * Every call is logged (method, path, status, duration) — no body content is logged.
 */
export async function backendFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const method = (init?.method ?? 'GET').toUpperCase()
  const start = Date.now()
  const url = backendBaseUrl() + path

  let res: Response
  try {
    res = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers as Record<string, string> | undefined)
      }
    })
  } catch (err) {
    logBackendRequest({ method, path, status: 'ERR', durationMs: Date.now() - start, error: String(err) })
    throw err
  }

  const body = (await res.json()) as T

  logBackendRequest({ method, path, status: res.status, durationMs: Date.now() - start })

  if (!res.ok) {
    const msg =
      body && typeof body === 'object' && 'error' in body
        ? String((body as { error: unknown }).error)
        : `HTTP ${res.status}`
    throw new BackendError(res.status, msg)
  }
  return body
}
