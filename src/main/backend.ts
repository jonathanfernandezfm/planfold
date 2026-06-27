/**
 * Minimal typed HTTP helper for the planfold backend service.
 * Main-process only — never import from renderer or preload.
 *
 * Base URL: process.env.PLANFOLD_BACKEND_URL ?? 'http://localhost:8787'
 */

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
 */
export async function backendFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const url = backendBaseUrl() + path
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers as Record<string, string> | undefined)
    }
  })
  const body = (await res.json()) as T
  if (!res.ok) {
    const msg =
      body && typeof body === 'object' && 'error' in body
        ? String((body as { error: unknown }).error)
        : `HTTP ${res.status}`
    throw new BackendError(res.status, msg)
  }
  return body
}
