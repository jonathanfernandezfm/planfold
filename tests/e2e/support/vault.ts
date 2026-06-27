/**
 * Vault preparation utilities for E2E tests.
 *
 * prepareVault() copies the committed seed-vault into a fresh OS temp directory
 * so each test gets a clean, mutable copy without touching the repo. It also
 * creates a separate temp userData dir and writes `planfold.json` pointing at
 * the vault, so the app boots straight into the workspace.
 */

import { promises as fs } from 'fs'
import os from 'os'
import path from 'path'

/** Root of the committed seed vault (relative to this file). */
const SEED_VAULT = path.resolve(import.meta.dirname, '../fixtures/seed-vault')

export interface PreparedVault {
  /** Temp directory written to `planfold.json` → `vaultDir`. */
  vaultDir: string
  /** Temp directory used as Electron userData (`app.getPath('userData')`). */
  userDataDir: string
  /** Remove both temp directories. Idempotent — safe to call multiple times. */
  cleanup(): Promise<void>
}

/**
 * Copies the seed vault to a fresh temp directory, creates a userData temp dir,
 * and writes `planfold.json` so the app opens the vault on first boot.
 *
 * Usage (Playwright fixture):
 * ```ts
 * const prepared = await prepareVault()
 * // … launch app with userDataDir …
 * await prepared.cleanup()
 * ```
 */
export async function prepareVault(): Promise<PreparedVault> {
  const suffix = `planfold-e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const vaultDir = path.join(os.tmpdir(), `${suffix}-vault`)
  const userDataDir = path.join(os.tmpdir(), `${suffix}-userData`)

  await fs.mkdir(vaultDir, { recursive: true })
  await fs.mkdir(userDataDir, { recursive: true })

  // Recursively copy seed vault → vaultDir
  await copyDir(SEED_VAULT, vaultDir)

  // Write planfold.json so the app skips the vault-picker
  const configPath = path.join(userDataDir, 'planfold.json')
  await fs.writeFile(configPath, JSON.stringify({ vaultDir }, null, 2), 'utf8')

  let cleaned = false
  async function cleanup(): Promise<void> {
    if (cleaned) return
    cleaned = true
    await Promise.all([rmDir(vaultDir), rmDir(userDataDir)])
  }

  return { vaultDir, userDataDir, cleanup }
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

async function copyDir(src: string, dest: string): Promise<void> {
  const entries = await fs.readdir(src, { withFileTypes: true })
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name)
    const destPath = path.join(dest, entry.name)
    if (entry.isDirectory()) {
      await fs.mkdir(destPath, { recursive: true })
      await copyDir(srcPath, destPath)
    } else {
      await fs.copyFile(srcPath, destPath)
    }
  }
}

async function rmDir(dir: string): Promise<void> {
  try {
    await fs.rm(dir, { recursive: true, force: true })
  } catch {
    // Best-effort cleanup — don't fail the test on cleanup errors
  }
}
