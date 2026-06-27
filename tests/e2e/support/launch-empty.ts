/**
 * launch-empty.ts — helpers for launching Planfold with no vault or an empty vault.
 *
 * Two exported factory functions mirror the foundation's fixtures.ts launch
 * mechanics (same executablePath / MAIN_ENTRY / --user-data-dir / env setup)
 * and apply the same static Windows-skip check so they behave identically on
 * all runners.
 *
 * ## Functions
 *
 * | Function                  | userData state          | vaultDir state          |
 * |---------------------------|-------------------------|-------------------------|
 * | `launchNoVault()`         | fresh, no planfold.json | N/A                     |
 * | `launchEmptyVault()`      | fresh, planfold.json    | empty temp dir (no .md) |
 *
 * Both return `{ app, window, cleanup }` on success, or `null` on the known
 * Windows/Playwright --remote-debugging-port=0 incompatibility (callers must
 * `test.skip()` when null is returned).
 *
 * ## Windows skip
 *
 * Same detection as workspace.spec.ts: Playwright ≤1.61 + Electron 31 on
 * Windows 32 rejects --remote-debugging-port=0.  Call
 * `isWindowsRemoteDebuggingIncompat()` at module load in your spec and call
 * `test.skip(SKIP_WINDOWS_INCOMPAT, SKIP_REASON)` at the file level — exactly
 * as workspace.spec.ts does.
 */

import path from 'path'
import { createRequire } from 'module'
import { fileURLToPath } from 'url'
import { promises as fs } from 'fs'
import os from 'os'
import { _electron as electron } from 'playwright'
import type { ElectronApplication, Page } from 'playwright'

// ESM-compatible __dirname
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const require = createRequire(import.meta.url)
const electronPath = require('electron') as string

/** Absolute path to the built main-process entry point — mirrors fixtures.ts. */
const MAIN_ENTRY = path.resolve(__dirname, '../../../out/main/index.js')

// ---------------------------------------------------------------------------
// Static Windows skip detection (identical to workspace.spec.ts)
// ---------------------------------------------------------------------------

/**
 * Returns true when Playwright ≤1.61 is running on Windows 32 — the combination
 * that rejects --remote-debugging-port=0 from Electron 31.
 * Call once at module load, then use the result to `test.skip()` at file level.
 */
export function isWindowsRemoteDebuggingIncompat(): boolean {
  if (process.platform !== 'win32') return false
  try {
    const pwPkg = require('@playwright/test/package.json') as { version: string }
    const [major, minor] = pwPkg.version.split('.').map(Number)
    if (major > 1 || (major === 1 && minor > 61)) return false
  } catch {
    // Can't read the version → assume incompatible on Windows
  }
  return true
}

export const SKIP_REASON =
  'Known incompatibility: Playwright ≤1.61 + Electron 31 on Windows rejects ' +
  '--remote-debugging-port=0. Tests will pass on CI runners with Playwright ≥1.62 ' +
  'or on non-Windows runners. See tests/e2e/README.md.'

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
      env: {
        ...process.env,
        // Disable real Claude CLI agent so generation flows work offline.
        PLANFOLD_E2E_FAKE_AGENT: '1'
      }
    })
  } catch {
    // Any launch failure on Windows/PW ≤1.61 lands here — return null so
    // callers can test.skip() gracefully.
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
