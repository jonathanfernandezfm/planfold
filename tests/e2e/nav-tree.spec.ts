/**
 * nav-tree.spec.ts — E2E tests for the VaultTree navigation component.
 *
 * Covers:
 *  1. Tree renders all 6 seeded plans and the Backend folder (folder-count = 2).
 *  2. Clicking a plan-row selects and opens it in the document pane.
 *  3. Folder expand/collapse toggles Backend child plan visibility; state persisted
 *     in localStorage `planfold.collapsedFolders`.
 *  4. Plan context menu (right-click) exposes: Status submenu (To do/Doing/Done),
 *     Duplicate, Copy path, Reveal in file manager, Export…, Rename, Delete.
 *  5. Set status via context-menu → Status submenu → row indicator updates.
 *  6. Duplicate → new "<title> copy" plan-row appears in the tree.
 *  7. Inline rename via context-menu → inline input appears; Enter commits; row
 *     title updates without full tree reload.
 *  8. Delete via context-menu → confirmation dialog; confirming removes the row;
 *     cancelling keeps it.
 *  9. New folder affordance ("New folder" button at tree bottom) → creates folder.
 * 10. Folder context-menu "New plan in this folder" → new plan inside folder.
 * 11. Rail "New plan" button → new-plan screen ("Describe a task below…").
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
  allFolderGroups,
  folderRowByName,
  folderCountByName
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

/** Returns the live page (always set once beforeAll has run). */
function page(): Page {
  return win!
}

// ---------------------------------------------------------------------------
// Scenario 1: Tree renders all 6 seeded plans and the Backend folder
// ---------------------------------------------------------------------------

test('tree renders all 6 seeded plans', async () => {
  // Root-level plans
  await expect(planRowByTitle(page(), 'Migrate auth state to React Context')).toBeVisible()
  await expect(planRowByTitle(page(), 'Design new dashboard layout')).toBeVisible()
  await expect(planRowByTitle(page(), 'Add dark mode support')).toBeVisible()
  await expect(planRowByTitle(page(), 'Refactor API client')).toBeVisible()

  // Backend folder plans
  await expect(planRowByTitle(page(), 'Add Postgres connection pool')).toBeVisible()
  await expect(planRowByTitle(page(), 'Migrate to OpenAPI spec-first development')).toBeVisible()

  // Total plan count = 6
  expect(await allPlanRows(page()).count()).toBe(6)
})

test('Backend folder is present with count of 2', async () => {
  // The folder group is rendered
  await expect(allFolderGroups(page())).toHaveCount(1)
  await expect(folderRowByName(page(), 'Backend')).toBeVisible()

  // The count badge shows 2
  await expect(folderCountByName(page(), 'Backend')).toHaveText('2')
})

// ---------------------------------------------------------------------------
// Scenario 2: Clicking a plan-row selects / opens it
// ---------------------------------------------------------------------------

test('clicking a plan-row opens the plan in the document pane', async () => {
  await planRowByTitle(page(), 'Add dark mode support').click()
  await page().waitForTimeout(400)

  // Document pane should reflect the plan title as an H1
  await expect(page().locator('h1', { hasText: 'Add dark mode support' })).toBeVisible({
    timeout: 5_000
  })
})

test('clicking a different plan switches the document pane', async () => {
  await planRowByTitle(page(), 'Refactor API client').click()
  await page().waitForTimeout(400)

  await expect(page().locator('main')).toContainText('Refactor API client', {
    timeout: 5_000
  })
})

// ---------------------------------------------------------------------------
// Scenario 3: Folder expand/collapse with localStorage persistence
// ---------------------------------------------------------------------------

test('clicking the Backend folder-row collapses and expands its children', async () => {
  // Backend plans are visible before collapse
  await expect(planRowByTitle(page(), 'Add Postgres connection pool')).toBeVisible()

  // Click the folder-row to collapse
  await folderRowByName(page(), 'Backend').click()
  await page().waitForTimeout(300)

  // Backend child plans should no longer be visible
  await expect(planRowByTitle(page(), 'Add Postgres connection pool')).not.toBeVisible({
    timeout: 3_000
  })
  await expect(
    planRowByTitle(page(), 'Migrate to OpenAPI spec-first development')
  ).not.toBeVisible({ timeout: 3_000 })

  // Collapse state is persisted to localStorage
  const collapsed = await page().evaluate(() =>
    JSON.parse(localStorage.getItem('planfold.collapsedFolders') ?? '[]')
  )
  expect(collapsed).toContain('Backend')

  // Click again to expand
  await folderRowByName(page(), 'Backend').click()
  await page().waitForTimeout(300)

  // Backend plans are visible again
  await expect(planRowByTitle(page(), 'Add Postgres connection pool')).toBeVisible({
    timeout: 3_000
  })

  // Collapsed set no longer contains 'Backend'
  const collapsedAfter = await page().evaluate(() =>
    JSON.parse(localStorage.getItem('planfold.collapsedFolders') ?? '[]')
  )
  expect(collapsedAfter).not.toContain('Backend')
})

// ---------------------------------------------------------------------------
// Scenario 4: Plan context menu items are present
// ---------------------------------------------------------------------------

test('right-clicking a plan-row shows the context menu with expected items', async () => {
  // Ensure the target plan is visible before right-clicking
  const row = planRowByTitle(page(), 'Design new dashboard layout')
  await expect(row).toBeVisible()
  await row.click({ button: 'right' })

  // The context menu should appear — assert on text items
  // Status submenu trigger
  await expect(page().getByText('Status')).toBeVisible({ timeout: 3_000 })
  // Duplicate
  await expect(page().getByText('Duplicate')).toBeVisible()
  // Copy path
  await expect(page().getByText('Copy path')).toBeVisible()
  // Reveal in file manager
  await expect(page().getByText('Reveal in file manager')).toBeVisible()
  // Export…
  await expect(page().getByText('Export…')).toBeVisible()
  // Rename
  await expect(page().getByText('Rename')).toBeVisible()
  // Delete
  await expect(page().getByText('Delete')).toBeVisible()

  // Close the menu by pressing Escape
  await page().keyboard.press('Escape')
  await page().waitForTimeout(200)
})

test('Status submenu contains To do, Doing, Done options', async () => {
  const row = planRowByTitle(page(), 'Design new dashboard layout')
  await expect(row).toBeVisible()
  await row.click({ button: 'right' })

  // Hover over / click the "Status" submenu trigger to open it
  const statusTrigger = page().getByText('Status')
  await expect(statusTrigger).toBeVisible({ timeout: 3_000 })
  await statusTrigger.hover()
  await page().waitForTimeout(300)

  // The submenu should show the three status options. Scope to menuitem roles so
  // we don't also match the document-pane status pill (a button labelled
  // "Status: To do. Change status").
  await expect(page().getByRole('menuitem', { name: 'To do' })).toBeVisible({ timeout: 3_000 })
  await expect(page().getByRole('menuitem', { name: 'Doing' })).toBeVisible()
  await expect(page().getByRole('menuitem', { name: 'Done' })).toBeVisible()

  await page().keyboard.press('Escape')
  await page().waitForTimeout(200)
})

// ---------------------------------------------------------------------------
// Scenario 5: Set status via context-menu
// ---------------------------------------------------------------------------

test('setting status via context-menu updates the plan status indicator', async () => {
  // Use "Refactor API client" (status: todo) — changing to "done" is observable
  const row = planRowByTitle(page(), 'Refactor API client')
  await expect(row).toBeVisible()
  await row.click({ button: 'right' })

  const statusTrigger = page().getByText('Status')
  await expect(statusTrigger).toBeVisible({ timeout: 3_000 })
  await statusTrigger.hover()
  await page().waitForTimeout(300)

  // Select "Done"
  const doneOption = page().getByText('Done').first()
  await expect(doneOption).toBeVisible({ timeout: 3_000 })
  await doneOption.click()
  await page().waitForTimeout(500)

  // The row should still exist and the status indicator should now be "done"
  const updatedRow = planRowByTitle(page(), 'Refactor API client')
  await expect(updatedRow).toBeVisible()
  // The rstat span carries aria-label=<status>
  await expect(updatedRow.locator('[aria-label="done"]')).toBeVisible({ timeout: 3_000 })

  // Restore to "todo" for subsequent tests
  await updatedRow.click({ button: 'right' })
  const statusTrigger2 = page().getByText('Status')
  await expect(statusTrigger2).toBeVisible({ timeout: 3_000 })
  await statusTrigger2.hover()
  await page().waitForTimeout(300)
  const todoOption = page().getByText('To do').first()
  await expect(todoOption).toBeVisible({ timeout: 3_000 })
  await todoOption.click()
  await page().waitForTimeout(500)
})

// ---------------------------------------------------------------------------
// Scenario 6: Duplicate a plan
// ---------------------------------------------------------------------------

test('Duplicate creates a new copy plan-row in the tree', async () => {
  const sourceTitle = 'Design new dashboard layout'

  // The duplicate copies the file but keeps the source content (and therefore the
  // same H1 title), so the new row shows the SAME visible title as the source.
  // Only one such row exists before duplicating.
  await expect(planRowByTitle(page(), sourceTitle)).toHaveCount(1)

  // Right-click → Duplicate. Right-click the (single) existing row.
  const row = planRowByTitle(page(), sourceTitle)
  await expect(row).toBeVisible()
  await row.click({ button: 'right' })

  const duplicateItem = page().getByRole('menuitem', { name: 'Duplicate' })
  await expect(duplicateItem).toBeVisible({ timeout: 3_000 })
  await duplicateItem.click()

  // A second row with the same title should now appear (the duplicate).
  await expect(planRowByTitle(page(), sourceTitle)).toHaveCount(2, { timeout: 5_000 })

  // Total plan count is now 7 (6 seed + 1 copy)
  await expect(allPlanRows(page())).toHaveCount(7)
})

// ---------------------------------------------------------------------------
// Scenario 7: Inline rename via context-menu
// ---------------------------------------------------------------------------

test('Rename via context-menu shows inline input; committing updates the row title', async () => {
  // Two rows titled "Design new dashboard layout" exist after the duplicate in
  // scenario 6 (the duplicate keeps the source's title). Rename one of them to a
  // distinct title so it no longer clashes with the seed plan.
  const originalTitle = 'Design new dashboard layout'
  const newTitle = 'Renamed dashboard plan'

  // Both rows share the title; target the last one (the duplicate) to leave the
  // original seed plan untouched.
  await expect(planRowByTitle(page(), originalTitle)).toHaveCount(2)
  const row = planRowByTitle(page(), originalTitle).last()
  await expect(row).toBeVisible()
  await row.click({ button: 'right' })

  const renameItem = page().getByRole('menuitem', { name: 'Rename' })
  await expect(renameItem).toBeVisible({ timeout: 3_000 })
  await renameItem.click()
  await page().waitForTimeout(300)

  // An input element should appear inside the plan-row (AutoFocusInput)
  const inlineInput = page().locator('[data-testid="plan-row"] input').first()
  await expect(inlineInput).toBeVisible({ timeout: 3_000 })
  await expect(inlineInput).toBeFocused({ timeout: 3_000 })

  // Clear and type the new title
  await inlineInput.fill(newTitle)
  await inlineInput.press('Enter')
  await page().waitForTimeout(500)

  // The renamed row should now show the new title; the duplicate's old title is
  // gone, leaving only the original seed plan with that title.
  await expect(planRowByTitle(page(), newTitle)).toBeVisible({ timeout: 5_000 })
  await expect(planRowByTitle(page(), originalTitle)).toHaveCount(1)
})

// ---------------------------------------------------------------------------
// Scenario 8: Delete via context-menu — confirm removes; cancel keeps
// ---------------------------------------------------------------------------

test('Delete → cancel keeps the plan row', async () => {
  // Use the renamed copy from scenario 7
  const title = 'Renamed dashboard plan'

  const row = planRowByTitle(page(), title)
  await expect(row).toBeVisible()
  await row.click({ button: 'right' })

  const deleteItem = page().getByRole('menuitem', { name: 'Delete' })
  await expect(deleteItem).toBeVisible({ timeout: 3_000 })
  await deleteItem.click()
  await page().waitForTimeout(300)

  // Confirmation dialog should appear (plan 153 feature)
  await expect(page().getByRole('dialog')).toBeVisible({ timeout: 3_000 })
  await expect(page().getByText(`Delete "${title}"?`)).toBeVisible()

  // Click Cancel
  await page().getByRole('button', { name: 'Cancel' }).click()
  await page().waitForTimeout(300)

  // Dialog is dismissed; plan row still exists
  await expect(page().getByRole('dialog')).not.toBeVisible()
  await expect(planRowByTitle(page(), title)).toBeVisible()
})

test('Delete → confirm removes the plan row', async () => {
  // Delete the copy created in scenario 6/7
  const title = 'Renamed dashboard plan'

  const row = planRowByTitle(page(), title)
  await expect(row).toBeVisible()
  await row.click({ button: 'right' })

  const deleteItem = page().getByRole('menuitem', { name: 'Delete' })
  await expect(deleteItem).toBeVisible({ timeout: 3_000 })
  await deleteItem.click()
  await page().waitForTimeout(300)

  // Confirmation dialog appears
  await expect(page().getByRole('dialog')).toBeVisible({ timeout: 3_000 })

  // Click the destructive Delete button inside the dialog
  await page().getByRole('button', { name: 'Delete' }).click()
  await page().waitForTimeout(600)

  // Dialog dismissed; plan row is gone
  await expect(page().getByRole('dialog')).not.toBeVisible()
  await expect(planRowByTitle(page(), title)).not.toBeVisible({ timeout: 5_000 })

  // Plan count is back to 6
  expect(await allPlanRows(page()).count()).toBe(6)
})

// ---------------------------------------------------------------------------
// Scenario 9: New folder affordance
// ---------------------------------------------------------------------------

test('New folder button creates a folder and it appears in the tree', async () => {
  const folderName = 'E2ETestFolder'

  // The "New folder" button is at the bottom of the VaultTree nav
  const newFolderButton = page().getByRole('button', { name: 'New folder' })
  await expect(newFolderButton).toBeVisible()
  await newFolderButton.click()
  await page().waitForTimeout(200)

  // An inline input should appear for the folder name
  // The AutoFocusInput in VaultTree for new folder has placeholder "Folder name"
  const folderInput = page().getByPlaceholder('Folder name')
  await expect(folderInput).toBeVisible({ timeout: 3_000 })
  await expect(folderInput).toBeFocused({ timeout: 3_000 })

  await folderInput.fill(folderName)
  await folderInput.press('Enter')
  await page().waitForTimeout(500)

  // The new folder row should appear in the tree
  await expect(folderRowByName(page(), folderName)).toBeVisible({ timeout: 5_000 })

  // Total folder groups = 2 (Backend + E2ETestFolder)
  expect(await allFolderGroups(page()).count()).toBe(2)
})

// ---------------------------------------------------------------------------
// Scenario 10: New plan in folder via folder context-menu
// ---------------------------------------------------------------------------

test('folder context-menu "New plan in this folder" creates a plan inside the folder', async () => {
  // Right-click the Backend folder row to open the folder context menu
  const backendFolderRow = folderRowByName(page(), 'Backend')
  await expect(backendFolderRow).toBeVisible()
  await backendFolderRow.click({ button: 'right' })

  // "New plan in this folder" should be in the context menu
  const newPlanInFolderItem = page().getByText('New plan in this folder')
  await expect(newPlanInFolderItem).toBeVisible({ timeout: 3_000 })
  await newPlanInFolderItem.click()
  await page().waitForTimeout(600)

  // A new "Untitled plan" should appear in the Backend folder
  // Backend folder count badge should now be 3
  await expect(folderCountByName(page(), 'Backend')).toHaveText('3', { timeout: 5_000 })

  // There should be a new plan row with title "Untitled plan" visible
  await expect(planRowByTitle(page(), 'Untitled plan')).toBeVisible({ timeout: 5_000 })

  // The new plan should be opened in the document pane
  await expect(page().locator('main')).toContainText('Untitled plan', { timeout: 5_000 })
})

// ---------------------------------------------------------------------------
// Scenario 11: Rail "New plan" button clears selection → new-plan screen
// ---------------------------------------------------------------------------

test('New plan button shows the new-plan screen ("Describe a task below…")', async () => {
  // First open a plan so there is something to clear
  await planRowByTitle(page(), 'Add dark mode support').click()
  await page().waitForTimeout(400)
  await expect(page().locator('h1', { hasText: 'Add dark mode support' })).toBeVisible({
    timeout: 5_000
  })

  // Click the rail "New plan" button
  const npButton = newPlanButton(page())
  await expect(npButton).toBeVisible()
  await npButton.click()
  await page().waitForTimeout(300)

  // The document pane should now show the empty-selection placeholder
  await expect(
    page().getByText('Describe a task below to start a new plan.')
  ).toBeVisible({ timeout: 3_000 })

  // No plan is selected — the H1 for "Add dark mode support" should be gone
  await expect(page().locator('h1', { hasText: 'Add dark mode support' })).not.toBeVisible()
})

// ---------------------------------------------------------------------------
// Drag-and-drop move — note
// ---------------------------------------------------------------------------
//
// Scenario: drag a plan-row to a different folder (onMove handler).
// This scenario is NOT tested here. HTML5 drag-and-drop via Playwright's
// dragTo() is unreliable in Electron/WebView contexts — synthetic drag events
// are not honoured by all browser engines for dataTransfer.getData().
// The onMove handler itself is covered by VaultTree's unit tests (via
// co-located *.test.tsx) which fire synthetic drag/drop events directly on
// the component. This note documents the deliberate omission.
