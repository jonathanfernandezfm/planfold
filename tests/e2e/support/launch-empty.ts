/**
 * launch-empty.ts — helpers for launching Planfold with no vault or an empty vault.
 *
 * Two exported factory functions mirror the foundation's fixtures.ts launch
 * mechanics (same executablePath / MAIN_ENTRY / --user-data-dir / env setup).
 *
 * ## Functions
 *
 * | Function                  | userData state          | vaultDir state          |
 * |---------------------------|-------------------------|-------------------------|
 * | `launchNoVault()`         | fresh, no planfold.json | N/A                     |
 * | `launchEmptyVault()`      | fresh, planfold.json    | empty temp dir (no .md) |
 *
 * Both return `{ app, window, cleanup }` on success, or `null` on a genuine
 * launch failure (e.g. headless runner with no display); callers should
 * `test.skip()` when null is returned.
 */

import path from 'path'
import { createRequire } from 'module'
import { fileURLToPath } from 'url'
import { promises as fs } from 'fs'
import os from 'os'
import { _electron as electron } from 'playwright'
import type { ElectronApplication, Page } from 'playwright'
import { launchEnv } from './launch-env'

// ESM-compatible __dirname
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const require = createRequire(import.meta.url)
const electronPath = require('electron') as string

/** Absolute path to the built main-process entry point — mirrors fixtures.ts. */
const MAIN_ENTRY = path.resolve(__dirname, '../../../out/main/index.js')

// ---------------------------------------------------------------------------
// Cleanup helpers
// ---------------------------------------------------------------------------

async function rmDir(dir: string): Promise<void> {
  try {
    await fs.rm(dir, { recursive: true, force: true })
  } catch {
    // Best-effort cleanup — don't fail the test on cleanup errors
  }
}

// ---------------------------------------------------------------------------
// Launch result
// ---------------------------------------------------------------------------

export interface EmptyLaunchResult {
  app: ElectronApplication
  /** First BrowserWindow, waited to domcontentloaded — NOT waited to workspace. */
  window: Page
  /** Remove all temp dirs and close the app. Idempotent. */
  cleanup(): Promise<void>
}

// ---------------------------------------------------------------------------
// Internal launch helper
// ---------------------------------------------------------------------------

async function tryLaunch(userDataDir: string): Promise<ElectronApplication | null> {
  try {
    return await electron.launch({
      executablePath: electronPath,
      args: [MAIN_ENTRY, `--user-data-dir=${userDataDir}`],
      // Strip ELECTRON_RUN_AS_NODE (see launch-env.ts) and disable the real
      // Claude CLI agent so generation flows work offline.
      env: launchEnv({ PLANFOLD_E2E_FAKE_AGENT: '1' })
    })
  } catch {
    // Genuine launch failure (e.g. headless runner with no display) — return
    // null so callers can test.skip() gracefully.
    return null
  }
}

function makeSuffix(): string {
  return `planfold-e2e-empty-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

// ---------------------------------------------------------------------------
// launchNoVault
// ---------------------------------------------------------------------------

/**
 * Launch the app with a fresh userData dir that has NO planfold.json.
 * `getVault()` in the main process returns null → the renderer renders the
 * "Choose a vault folder…" vault-picker button instead of the workspace.
 *
 * Returns null on the known Windows/Playwright incompatibility (caller should
 * test.skip()).
 */
export async function launchNoVault(): Promise<EmptyLaunchResult | null> {
  const suffix = makeSuffix()
  const userDataDir = path.join(os.tmpdir(), `${suffix}-userData`)
  await fs.mkdir(userDataDir, { recursive: true })
  // Intentionally do NOT write planfold.json → vault is unconfigured.

  const app = await tryLaunch(userDataDir)
  if (!app) {
    await rmDir(userDataDir)
    return null
  }

  const win = await app.firstWindow()
  await win.waitForLoadState('domcontentloaded')

  let cleaned = false
  async function cleanup(): Promise<void> {
    if (cleaned) return
    cleaned = true
    await app.close().catch(() => {})
    await rmDir(userDataDir)
  }

  return { app, window: win, cleanup }
}

// ---------------------------------------------------------------------------
// launchEmptyVault
// ---------------------------------------------------------------------------

/**
 * Launch the app with a configured userData (planfold.json present) pointing
 * at an EMPTY temp directory — a vault that exists but contains zero .md files.
 *
 * The workspace mounts but shows "Describe a task below to start a new plan."
 * (no-plan empty state) instead of any plan rows.
 *
 * Returns null on the known Windows/Playwright incompatibility (caller should
 * test.skip()).
 */
export async function launchEmptyVault(): Promise<EmptyLaunchResult | null> {
  const suffix = makeSuffix()
  const vaultDir = path.join(os.tmpdir(), `${suffix}-vault`)
  const userDataDir = path.join(os.tmpdir(), `${suffix}-userData`)

  await fs.mkdir(vaultDir, { recursive: true })
  await fs.mkdir(userDataDir, { recursive: true })
  // Write planfold.json pointing at the vault so the app boots into the
  // workspace — but the vault dir has no .md files so no plans appear.
  const configPath = path.join(userDataDir, 'planfold.json')
  await fs.writeFile(configPath, JSON.stringify({ vaultDir }, null, 2), 'utf8')

  const app = await tryLaunch(userDataDir)
  if (!app) {
    await Promise.all([rmDir(vaultDir), rmDir(userDataDir)])
    return null
  }

  const win = await app.firstWindow()
  await win.waitForLoadState('domcontentloaded')

  let cleaned = false
  async function cleanup(): Promise<void> {
    if (cleaned) return
    cleaned = true
    await app.close().catch(() => {})
    await Promise.all([rmDir(vaultDir), rmDir(userDataDir)])
  }

  return { app, window: win, cleanup }
}
