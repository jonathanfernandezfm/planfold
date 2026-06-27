/**
 * Minimal helper for reaching the Planfold backend service.
 * Base URL is controlled by the PLANFOLD_BACKEND_URL environment variable
 * (default: http://localhost:8787). All requests are anonymous — no user
 * identity is sent.
 */

export function backendBaseUrl(): string {
  return process.env.PLANFOLD_BACKEND_URL ?? 'http://localhost:8787'
}

export async function backendFetch(path: string): Promise<Response> {
  return fetch(`${backendBaseUrl()}${path}`)
}
