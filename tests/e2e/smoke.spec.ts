import { test, expect } from '@playwright/test'
import type { ElectronApplication } from 'playwright'
import { launchApp } from './launch'

/**
 * Smoke tests — verifies that the Electron app launches, opens a window, and
 * renders the React root element.
 *
 * These tests assume the app has already been built (`out/main/index.js` must
 * exist). The `pretest:e2e` npm script in package.json runs `electron-vite build`
 * automatically before `pnpm test:e2e`.
 *
 * Headless note: if the test fails with a GPU / display error, see
 * tests/e2e/README.md for instructions on running with a virtual framebuffer.
 *
 * Windows note: Playwright 1.61 + Electron 31 on Windows rejects
 * --remote-debugging-port=0. All tests in this file are statically skipped
 * when this combination is detected. See tests/e2e/README.md.
 */

// ---------------------------------------------------------------------------
// Static launch-compatibility detection (same logic as workspace.spec.ts)
// ---------------------------------------------------------------------------

const require2 = (await import('module')).createRequire(import.meta.url)

function isWindowsRemoteDebuggingIncompat(): boolean {
  if (process.platform !== 'win32') return false
  try {
    const pwPkg = require2('@playwright/test/package.json') as { version: string }
    const [major, minor] = pwPkg.version.split('.').map(Number)
    if (major > 1 || (major === 1 && minor > 61)) return false
  } catch {
    // assume incompatible on Windows if we can't read version
  }
  return true
}

const SKIP_WINDOWS_INCOMPAT = isWindowsRemoteDebuggingIncompat()
const SKIP_REASON =
  'Known incompatibility: Playwright ≤1.61 + Electron 31 on Windows rejects ' +
  '--remote-debugging-port=0. Tests will pass on CI runners with Playwright ≥1.62 ' +
  'or on non-Windows runners. See tests/e2e/README.md.'

test.skip(SKIP_WINDOWS_INCOMPAT, SKIP_REASON)

// ---------------------------------------------------------------------------

let electronApp: ElectronApplication | undefined

test.afterAll(async () => {
  if (electronApp) {
    await electronApp.close()
    electronApp = undefined
  }
})

test('app launches and the first window is visible', async () => {
  const { app, window } = await launchApp()
  electronApp = app

  // The window should be visible (not minimized / hidden).
  expect(await window.isVisible('body')).toBe(true)
})

test('renderer document has correct title', async () => {
  if (!electronApp) return
  const windows = electronApp.windows()
  const window = windows[0]

  // src/renderer/index.html sets <title>Planfold</title>.
  await expect(window).toHaveTitle('Planfold')
})

test('React root element is present on first paint', async () => {
  if (!electronApp) return
  const windows = electronApp.windows()
  const window = windows[0]

  // <div id="root"> is the React mount point in src/renderer/index.html.
  // We only assert it is attached to the DOM — not that it has content — so
  // the test is robust whether the app shows the vault-picker (no vault
  // configured) or the full workspace.
  const root = window.locator('#root')
  await expect(root).toBeAttached()

  // Take a screenshot so agents / reviewers can see what the UI looks like.
  // The file lands in test-results/ (configured in playwright.config.ts).
  await window.screenshot({ path: 'test-results/smoke-initial-state.png' })
})
