import { app, safeStorage } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'

function secretsPath(): string {
  return join(app.getPath('userData'), 'secrets.json')
}

async function readStore(): Promise<Record<string, string>> {
  try {
    const raw = await fs.readFile(secretsPath(), 'utf8')
    const parsed = JSON.parse(raw) as unknown
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {}
  } catch {
    return {} // missing file or bad JSON → empty store
  }
}

async function writeStore(store: Record<string, string>): Promise<void> {
  await fs.writeFile(secretsPath(), JSON.stringify(store), 'utf8')
}

/**
 * Encrypt and persist a secret under `id`. Throws if OS encryption is
 * unavailable (e.g. Linux without a keyring) — the caller surfaces this to
 * the user rather than storing plaintext.
 */
export async function setSecret(id: string, value: string): Promise<void> {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('OS secure storage is unavailable on this system')
  }
  const cipher = safeStorage.encryptString(value).toString('base64')
  const store = await readStore()
  store[id] = cipher
  await writeStore(store)
}

/** True if a secret is stored under `id`. Does NOT decrypt or return the value. */
export async function hasSecret(id: string): Promise<boolean> {
  const store = await readStore()
  return typeof store[id] === 'string' && store[id].length > 0
}

/** Remove the secret under `id` (no-op if absent). */
export async function deleteSecret(id: string): Promise<void> {
  const store = await readStore()
  if (id in store) {
    delete store[id]
    await writeStore(store)
  }
}

/**
 * Decrypt and return the secret under `id`, or null if absent.
 * MAIN PROCESS ONLY — never expose this over IPC. Plan 082's backend calls it.
 */
export async function getSecret(id: string): Promise<string | null> {
  const store = await readStore()
  const cipher = store[id]
  if (!cipher) return null
  try {
    return safeStorage.decryptString(Buffer.from(cipher, 'base64'))
  } catch {
    return null // corrupted / re-keyed OS credential
  }
}

export type SecretStatus = 'absent' | 'corrupt' | 'ready'

/** Decrypt-validate the stored secret: ready / corrupt (stored but undecryptable) / absent. */
export async function getSecretStatus(id: string): Promise<SecretStatus> {
  const store = await readStore()
  const cipher = store[id]
  if (!cipher) return 'absent'
  try {
    safeStorage.decryptString(Buffer.from(cipher, 'base64'))
    return 'ready'
  } catch {
    return 'corrupt'
  }
}

/** Convenience alias used by the Anthropic backend (Plan 082). */
export const ANTHROPIC_KEY_ID = 'anthropic'

/** Convenience alias used by the Codex API backend (Plan 085). */
export const OPENAI_KEY_ID = 'openai'
