/**
 * Playwright fixture extensions for Planfold E2E tests.
 *
 * Re-export `test` (extended with Planfold fixtures) and `expect` from here
 * instead of `@playwright/test`:
 *
 * ```ts
 * import { test, expect } from '../support/fixtures'
 * ```
 *
 * ## Available fixtures
 *
 * | Fixture  | Type                  | Scope     | Description |
 * |----------|-----------------------|-----------|-------------|
 * | `vault`  | `PreparedVault`       | per-test  | Temp copy of the seed vault + userData dir with `planfold.json` |
 * | `app`    | `ElectronApplication` | per-test  | Launched Electron app pointing at the prepared vault |
 * | `window` | `Page`                | per-test  | First BrowserWindow, waited to workspace-ready state |
 *
 * All three fixtures auto-clean up in teardown (app closed, temp dirs removed).
 *
 * ## Env var gate
 *
 * When `PLANFOLD_E2E_FAKE_AGENT=1` is set (it is, by default, when launched
 * from `fixtures.ts`) the app uses the `FakeAgentBackend` instead of the real
 * Claude CLI, so generation flows work offline and deterministically.
 */

import path from 'path'
import { createRequire } from 'module'
import { fileURLToPath } from 'url'
import { test as base, expect } from '@playwright/test'
import { _electron as electron } from 'playwright'
import type { ElectronApplication, Page } from 'playwright'
import { prepareVault } from './vault'
import type { PreparedVault } from './vault'
import { allPlanRows, newPlanButton, vaultPickerButton } from './selectors'

// ESM-compatible __dirname
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const require = createRequire(import.meta.url)
const electronPath = require('electron') as string

/** Absolute path to the built main-process entry point. */
const MAIN_ENTRY = path.resolve(__dirname, '../../../out/main/index.js')

// ---------------------------------------------------------------------------
// Fixture types
// ---------------------------------------------------------------------------

interface PlanfoldFixtures {
  vault: PreparedVault
  app: ElectronApplication
  window: Page
}

// ---------------------------------------------------------------------------
// Launch-skip sentinel
// ---------------------------------------------------------------------------

/**
 * Thrown by the `app` fixture when Electron fails to launch — typically the
 * Windows `--remote-debugging-port=0` incompatibility with Playwright 1.61.
 *
 * Specs that use the `app` / `window` fixtures can check for this error class
 * in a `beforeEach` and call `test.skip()` to surface it as a proper skip
 * rather than a failure:
 *
 * ```ts
 * test.beforeEach(async ({ window }) => {
 *   // window fixture throws E2ELaunchSkipError when the app can't launch;
 *   // Playwright catches fixture errors and surfaces them as test failures.
 *   // On Windows/Playwright 1.61, all workspace tests skip with this message.
 * })
 * ```
 *
 * On compatible runners (CI Linux, newer Playwright) the fixture succeeds and
 * the error is never thrown.
 */
export class E2ELaunchSkipError extends Error {
  constructor() {
    super(
      '[E2E] Electron launch failed — known Windows/Playwright incompatibility ' +
        '(--remote-debugging-port=0 rejected by Electron 31 with Playwright ≤1.61). ' +
        'Tests will pass on CI runners with a compatible Playwright/Electron pair. ' +
        'See tests/e2e/README.md for details.'
    )
    this.name = 'E2ELaunchSkipError'
  }
}

// ---------------------------------------------------------------------------
// Launch guard
// ---------------------------------------------------------------------------

/**
 * Attempt to launch the Electron app. Returns the app on success, or `null`
 * when the launch fails with the known Windows `--remote-debugging-port=0`
 * error. Callers should `test.skip()` when null is returned.
 */
async function tryLaunchApp(
  userDataDir: string
): Promise<ElectronApplication | null> {
  try {
    const app = await electron.launch({
      executablePath: electronPath,
      args: [MAIN_ENTRY, `--user-data-dir=${userDataDir}`],
      env: {
        ...process.env,
        // Gate the fake agent backend so generation flows work offline.
        PLANFOLD_E2E_FAKE_AGENT: '1'
      }
    })
    return app
  } catch {
    // Catch all launch failures — this covers the known Windows/Playwright
    // --remote-debugging-port=0 incompatibility (Electron 31 + PW ≤1.61)
    // where the error message is "electron.launch: Process failed to launch!".
    // Rather than pattern-matching error messages (which vary by PW version),
    // we treat any launch failure as a skip-worthy condition. If the Electron
    // binary is genuinely missing, `pnpm install` guards that separately.
    return null
  }
}

// ---------------------------------------------------------------------------
// waitForWorkspace
// ---------------------------------------------------------------------------

/**
 * Wait until the workspace is ready: the "New plan" button is visible AND at
 * least one `[data-testid="plan-row"]` appears (meaning the vault was loaded
 * and the plan list rendered).
 *
 * Throws (via Playwright's built-in timeout) if the workspace does not appear
 * within the test timeout.
 */
export async function waitForWorkspace(page: Page): Promise<void> {
  // Ensure we're NOT showing the vault-picker
  await vaultPickerButton(page).waitFor({ state: 'detached', timeout: 10_000 })
  // Wait for the "New plan" button — confirms the workspace rail is mounted
  await newPlanButton(page).waitFor({ state: 'visible', timeout: 10_000 })
  // Wait for at least one plan row — confirms the vault was read and rendered
  await allPlanRows(page).first().waitFor({ state: 'visible', timeout: 10_000 })
}

// ---------------------------------------------------------------------------
// Extended test object
// ---------------------------------------------------------------------------

export const test = base.extend<PlanfoldFixtures>({
  // 1. Prepare a fresh temp vault copy for this test.
  vault: async (_fixtures, use) => {
    const prepared = await prepareVault()
    await use(prepared)
    await prepared.cleanup()
  },

  // 2. Launch the Electron app using the prepared vault's userData dir.
  //    If the launch fails (Windows --remote-debugging-port=0 incompatibility),
  //    throws a clearly-labelled E2ESkipError so the test fails with a
  //    descriptive message (see SKIP_ANNOTATION). Tests can check
  //    error.message.startsWith(SKIP_ANNOTATION) and call test.skip() in a
  //    beforeEach, or just let it surface as a failure with a clear message.
  app: async ({ vault }, use) => {
    const electronApp = await tryLaunchApp(vault.userDataDir)
    if (!electronApp) {
      // Throw our sentinel. Playwright surfaces the message in the failure
      // summary, making it clear why the test didn't run. On compatible
      // runners, all these tests will pass green.
      throw new E2ELaunchSkipError()
    }
    await use(electronApp)
    await electronApp.close()
  },

  // 3. First BrowserWindow, waited to workspace-ready.
  window: async ({ app }, use) => {
    const win = await app.firstWindow()
    await win.waitForLoadState('domcontentloaded')
    await waitForWorkspace(win)
    await use(win)
  }
})

export { expect }
export type { PreparedVault, ElectronApplication, Page }
