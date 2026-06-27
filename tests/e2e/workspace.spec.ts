/**
 * workspace.spec.ts — Proof spec for the E2E foundation.
 *
 * Verifies that:
 * 1. The app boots into the full workspace (not the vault-picker) when a
 *    pre-configured userData dir is supplied.
 * 2. All seed-vault plans appear in the nav-tree.
 * 3. Clicking a plan shows its title/content in the document pane.
 *
 * This is the template spec that section agents copy to build feature tests.
 */

import path from 'path'
import { createRequire } from 'module'
import { fileURLToPath } from 'url'
import { _electron as electron } from 'playwright'
import type { ElectronApplication, Page } from 'playwright'
import { test, expect } from '@playwright/test'
import { prepareVault } from './support/vault'
import type { PreparedVault } from './support/vault'
import { waitForWorkspace } from './support/fixtures'
import { launchEnv } from './support/launch-env'
import {
  newPlanButton,
  allPlanRows,
  planRowByTitle,
  folderRowByName,
  vaultPickerButton
} from './support/selectors'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const require = createRequire(import.meta.url)
const electronPath = require('electron') as string
const MAIN_ENTRY = path.resolve(__dirname, '../../out/main/index.js')

// ---------------------------------------------------------------------------
// Per-file state — one app/window shared across all tests for speed.
// ---------------------------------------------------------------------------

let prepared: PreparedVault | null = null
let electronApp: ElectronApplication | null = null
let win: Page | null = null

test.beforeAll(async () => {
  prepared = await prepareVault()
  electronApp = await electron.launch({
    executablePath: electronPath,
    args: [MAIN_ENTRY, `--user-data-dir=${prepared.userDataDir}`],
    env: launchEnv({ PLANFOLD_E2E_FAKE_AGENT: '1' })
  })
  win = await electronApp.firstWindow()
  await win.waitForLoadState('domcontentloaded')
  await waitForWorkspace(win)
})

test.afterAll(async () => {
  await electronApp?.close()
  electronApp = null
  win = null
  await prepared?.cleanup()
  prepared = null
})

// ---------------------------------------------------------------------------
// Helper to get the window (always set when tests run, since file is skipped otherwise)
// ---------------------------------------------------------------------------
function page(): Page {
  // win is always set after beforeAll succeeds.
  return win!
}

// ---------------------------------------------------------------------------
// Workspace boot
// ---------------------------------------------------------------------------

test('app boots into the workspace, not the vault-picker', async () => {
  // The vault-picker ("Choose a vault folder…") must NOT be present.
  await expect(vaultPickerButton(page())).not.toBeVisible()

  // The workspace rail "New plan" button must be visible.
  await expect(newPlanButton(page())).toBeVisible()

  // React root is mounted.
  await expect(page().locator('#root')).toBeAttached()
})

// ---------------------------------------------------------------------------
// Seed-vault plan list
// ---------------------------------------------------------------------------

test('seed-vault plans appear in the nav tree', async () => {
  // Root-level plans (4 total)
  await expect(planRowByTitle(page(), 'Migrate auth state to React Context')).toBeVisible()
  await expect(planRowByTitle(page(), 'Design new dashboard layout')).toBeVisible()
  await expect(planRowByTitle(page(), 'Add dark mode support')).toBeVisible()
  await expect(planRowByTitle(page(), 'Refactor API client')).toBeVisible()

  // The total plan count should be at least 4 visible in the root
  const rootRows = allPlanRows(page())
  expect(await rootRows.count()).toBeGreaterThanOrEqual(4)
})

test('Backend folder is present in the nav tree', async () => {
  const backendFolder = folderRowByName(page(), 'Backend')
  await expect(backendFolder).toBeVisible()
})

// ---------------------------------------------------------------------------
// Opening a plan
// ---------------------------------------------------------------------------

test('clicking a plan row opens it in the document pane', async () => {
  // Click the "Add dark mode support" plan (status: done — easy to verify)
  await planRowByTitle(page(), 'Add dark mode support').click()

  // Give the IPC read a moment to complete and the pane to render
  await page().waitForTimeout(500)

  // The document pane should now contain the plan title as an H1
  const h1 = page().locator('h1', { hasText: 'Add dark mode support' })
  await expect(h1).toBeVisible({ timeout: 5_000 })
})

test('opening a plan shows its content in the document pane', async () => {
  await planRowByTitle(page(), 'Migrate auth state to React Context').click()
  await page().waitForTimeout(500)

  // The document body should include prose from the plan
  const docPane = page().locator('main')
  await expect(docPane).toContainText('Migrate auth state to React Context', {
    timeout: 5_000
  })
})

// ---------------------------------------------------------------------------
// Screenshot (artifact for visual review)
// ---------------------------------------------------------------------------

test('workspace screenshot', async () => {
  await page().screenshot({ path: 'test-results/workspace-seed-vault.png' })
})
