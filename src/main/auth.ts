/**
 * Backend authentication helpers. Main-process only.
 *
 * The session token is stored encrypted via `secrets.ts` and NEVER crosses
 * the IPC boundary to the renderer. The renderer only ever sees the email
 * address (a non-secret identifier) and boolean sign-in status.
 */

import { backendFetch, BackendError } from './backend'
import { setSecret, getSecret, deleteSecret } from './secrets'
import { readAuthEmail, writeAuthEmail, clearAuthEmail } from './config'

const SESSION_KEY = 'backend-session'

/** POST /auth/request — sends a one-time code to the given email. */
export async function requestCode(
  email: string,
  configPath: string
): Promise<{ devCode?: string }> {
  void configPath // configPath not needed here; kept for signature consistency
  const result = await backendFetch<{ ok: boolean; devCode?: string }>('/auth/request', {
    method: 'POST',
    body: JSON.stringify({ email })
  })
  return { devCode: result.devCode }
}

/**
 * POST /auth/verify — verifies the one-time code.
 * On success, stores the session token encrypted and persists the email to config.
 * Returns `{ ok: true, email }` on success; `{ ok: false }` on invalid code.
 * NEVER returns the raw token to the caller (and therefore never over IPC).
 */
export async function verifyCode(
  email: string,
  code: string,
  configPath: string
): Promise<{ ok: boolean; email?: string }> {
  try {
    const result = await backendFetch<{ token: string; user: { id: string; email: string } }>(
      '/auth/verify',
      {
        method: 'POST',
        body: JSON.stringify({ email, code })
      }
    )
    await setSecret(SESSION_KEY, result.token)
    await writeAuthEmail(configPath, result.user.email)
    return { ok: true, email: result.user.email }
  } catch (err) {
    if (err instanceof BackendError && err.status === 401) {
      return { ok: false }
    }
    throw err
  }
}

/**
 * GET /auth/me — retrieves the current user from the backend using the stored token.
 * Returns `{ email }` if signed in, or `null` if not signed in or token is expired.
 * Main-process only — uses `getSecret` which is never exposed over IPC.
 */
export async function currentUser(configPath: string): Promise<{ email: string } | null> {
  void configPath
  const token = await getSecret(SESSION_KEY)
  if (!token) return null
  try {
    const result = await backendFetch<{ user: { id: string; email: string } }>('/auth/me', {
      headers: { Authorization: `Bearer ${token}` }
    })
    return { email: result.user.email }
  } catch (err) {
    if (err instanceof BackendError && err.status === 401) {
      return null
    }
    throw err
  }
}

/**
 * POST /auth/logout — invalidates the session on the backend (best-effort),
 * then deletes the stored token and clears the persisted email.
 */
export async function signOut(configPath: string): Promise<void> {
  const token = await getSecret(SESSION_KEY)
  if (token) {
    try {
      await backendFetch<{ ok: boolean }>('/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      })
    } catch {
      // best-effort — continue with local cleanup even if the request fails
    }
  }
  await deleteSecret(SESSION_KEY)
  await clearAuthEmail(configPath)
}

/**
 * Returns `{ signedIn, email }` without making a network request.
 * `signedIn` is true if a token exists in the secrets store.
 * `email` is read from the config file (written on successful verify).
 */
export async function authStatus(
  configPath: string
): Promise<{ signedIn: boolean; email: string | null }> {
  const token = await getSecret(SESSION_KEY)
  if (!token) return { signedIn: false, email: null }
  const email = await readAuthEmail(configPath)
  return { signedIn: true, email }
}
