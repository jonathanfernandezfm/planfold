/**
 * dialogs-palettes.spec.ts — E2E tests for dialogs and palettes.
 *
 * Covers:
 * 1. Help dropdown — menu opens with expected items and version footer.
 * 2. Quick Open — Cmd/Ctrl-K opens palette; typing filters results; Enter navigates;
 *    Escape closes.
 * 3. Keyboard Shortcuts dialog — opens via Help menu; shows title + shortcut rows.
 * 4. Changelog dialog — opens via Help menu; shows title and the offline empty state.
 * 5. Feedback dialog — opens via Help menu; shows form with category/message fields;
 *    empty submit is blocked by HTML required validation.
 * 6. Exclusive modal coordination (plan 145) — opening Quick Open then Shortcuts
 *    closes Quick Open (only one modal open at a time).
 * 7. Announcement banner — absent in offline/default state (announcement = null).
 *
 * Windows note: Playwright 1.61 + Electron 31 on Windows does not support
 * --remote-debugging-port=0. All tests are statically skipped on this combination;
 * `pnpm test:e2e` exits cleanly. Tests pass on CI runners with Playwright ≥1.62 or
 * on non-Windows runners. See tests/e2e/README.md for the full compatibility note.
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
import { helpButton } from './support/selectors'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const require = createRequire(import.meta.url)
const electronPath = require('electron') as string
const MAIN_ENTRY = path.resolve(__dirname, '../../out/main/index.js')

// ---------------------------------------------------------------------------
// Static launch-compatibility detection (same logic as workspace.spec.ts)
// ---------------------------------------------------------------------------

function isWindowsRemoteDebuggingIncompat(): boolean {
  if (process.platform !== 'win32') return false
  try {
    const pwPkg = require('@playwright/test/package.json') as { version: string }
    const [major, minor] = pwPkg.version.split('.').map(Number)
    if (major > 1 || (major === 1 && minor > 61)) return false
  } catch {
    // If we can't read the version, assume incompatible on Windows
  }
  return true
}

const SKIP_WINDOWS_INCOMPAT = isWindowsRemoteDebuggingIncompat()
const SKIP_REASON =
  'Known incompatibility: Playwright ≤1.61 + Electron 31 on Windows rejects ' +
  '--remote-debugging-port=0. Tests will pass on CI runners with Playwright ≥1.62 ' +
  'or on non-Windows runners. See tests/e2e/README.md.'

// Skip the entire file when the incompatibility is detected.
test.skip(SKIP_WINDOWS_INCOMPAT, SKIP_REASON)

// ---------------------------------------------------------------------------
// Per-file state — one app/window shared across all tests for speed.
// ---------------------------------------------------------------------------

let prepared: PreparedVault | null = null
let electronApp: ElectronApplication | null = null
let win: Page | null = null

test.beforeAll(async () => {
  if (SKIP_WINDOWS_INCOMPAT) return

  prepared = await prepareVault()
  electronApp = await electron.launch({
    executablePath: electronPath,
    args: [MAIN_ENTRY, `--user-data-dir=${prepared.userDataDir}`],
    env: { ...process.env, PLANFOLD_E2E_FAKE_AGENT: '1' }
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

/** Returns the live page; always set when tests execute (file is already skipped otherwise). */
function page(): Page {
  return win!
}

/** Platform modifier key for keyboard shortcuts. */
const mod = process.platform === 'darwin' ? 'Meta' : 'Control'

// ---------------------------------------------------------------------------
// Helper: ensure all exclusive modals are closed before each test.
// ---------------------------------------------------------------------------

async function closeAllModals(): Promise<void> {
  // Dismiss any open dialog/palette by pressing Escape up to 3 times.
  for (let i = 0; i < 3; i++) {
    await page().keyboard.press('Escape')
    await page().waitForTimeout(100)
  }
}

// ---------------------------------------------------------------------------
// 1. Help dropdown — menu items and version footer
// ---------------------------------------------------------------------------

test('Help dropdown opens with expected menu items and version footer', async () => {
  await closeAllModals()

  // Open the Help dropdown via the rail Help button.
  await helpButton(page()).click()

  // The menu should contain the four expected items.
  const menu = page().getByRole('menu')
  await expect(menu).toBeVisible({ timeout: 5_000 })

  // Check expected items by visible text.
  await expect(menu.getByRole('menuitem', { name: /keyboard shortcuts/i })).toBeVisible()
  await expect(menu.getByRole('menuitem', { name: /documentation/i })).toBeVisible()
  await expect(menu.getByRole('menuitem', { name: /changelog/i })).toBeVisible()
  await expect(menu.getByRole('menuitem', { name: /feedback/i })).toBeVisible()

  // The version footer "Planfold v…" appears below the separator.
  await expect(menu.getByText(/Planfold v/)).toBeVisible()

  // Close menu
  await page().keyboard.press('Escape')
})

// ---------------------------------------------------------------------------
// 2. Quick Open palette — open, filter, navigate, close
// ---------------------------------------------------------------------------

test('Quick Open opens on Ctrl/Cmd+K', async () => {
  await closeAllModals()

  await page().keyboard.press(`${mod}+K`)

  // The Quick Open input ("Search plans…") should appear.
  const input = page().getByPlaceholder('Search plans…')
  await expect(input).toBeVisible({ timeout: 5_000 })

  // The listbox should be present.
  await expect(page().getByRole('listbox', { name: 'Plans' })).toBeVisible()

  // Close
  await page().keyboard.press('Escape')
  await expect(input).not.toBeVisible({ timeout: 3_000 })
})

test('Quick Open filters results when the user types a query', async () => {
  await closeAllModals()

  await page().keyboard.press(`${mod}+K`)
  const input = page().getByPlaceholder('Search plans…')
  await expect(input).toBeVisible({ timeout: 5_000 })

  // Type part of a seed-vault plan title that matches only a subset.
  await input.type('dark mode')

  // The list should now show "Add dark mode support" but not, for example,
  // "Refactor API client".
  const listbox = page().getByRole('listbox', { name: 'Plans' })
  const options = listbox.getByRole('option')

  // At least one result matches our query.
  const matchingOption = listbox.getByText('Add dark mode support', { exact: false })
  await expect(matchingOption).toBeVisible({ timeout: 3_000 })

  // Results count is reduced (not all seed plans visible).
  const count = await options.count()
  expect(count).toBeGreaterThanOrEqual(1)
  // All six seed titles are NOT all shown when we've filtered down.
  expect(count).toBeLessThan(6)

  // Close
  await page().keyboard.press('Escape')
})

test('Quick Open navigates to the selected plan on Enter', async () => {
  await closeAllModals()

  await page().keyboard.press(`${mod}+K`)
  const input = page().getByPlaceholder('Search plans…')
  await expect(input).toBeVisible({ timeout: 5_000 })

  // Type enough to isolate "Migrate auth state to React Context".
  await input.type('Migrate auth')

  // Wait for the filtered result to appear.
  const listbox = page().getByRole('listbox', { name: 'Plans' })
  const targetOption = listbox.getByText('Migrate auth state to React Context', { exact: false })
  await expect(targetOption).toBeVisible({ timeout: 3_000 })

  // Press Enter to navigate.
  await page().keyboard.press('Enter')

  // Quick Open should be gone.
  await expect(input).not.toBeVisible({ timeout: 3_000 })

  // The document pane should now show the plan title (after IPC round-trip).
  const docPane = page().locator('main')
  await expect(docPane).toContainText('Migrate auth state to React Context', { timeout: 5_000 })
})

test('Quick Open closes on Escape without navigating', async () => {
  await closeAllModals()

  await page().keyboard.press(`${mod}+K`)
  const input = page().getByPlaceholder('Search plans…')
  await expect(input).toBeVisible({ timeout: 5_000 })

  await page().keyboard.press('Escape')

  // Palette must be gone.
  await expect(input).not.toBeVisible({ timeout: 3_000 })
})

test('Quick Open first result is clickable and navigates', async () => {
  await closeAllModals()

  await page().keyboard.press(`${mod}+K`)
  const input = page().getByPlaceholder('Search plans…')
  await expect(input).toBeVisible({ timeout: 5_000 })

  // Type to isolate one result.
  await input.type('Design new dashboard')

  const listbox = page().getByRole('listbox', { name: 'Plans' })
  const firstOption = listbox.getByRole('option').first()
  await expect(firstOption).toBeVisible({ timeout: 3_000 })

  // Click the result.
  await firstOption.click()

  // Palette must close.
  await expect(input).not.toBeVisible({ timeout: 3_000 })

  // Document pane should reflect the clicked plan.
  const docPane = page().locator('main')
  await expect(docPane).toContainText('Design new dashboard', { timeout: 5_000 })
})

// ---------------------------------------------------------------------------
// 3. Keyboard Shortcuts dialog — open via Help menu, assert title + rows
// ---------------------------------------------------------------------------

test('Keyboard Shortcuts dialog opens from Help menu and shows shortcut rows', async () => {
  await closeAllModals()

  // Open Help menu and click "Keyboard shortcuts".
  await helpButton(page()).click()
  const menu = page().getByRole('menu')
  await expect(menu).toBeVisible({ timeout: 5_000 })
  await menu.getByRole('menuitem', { name: /keyboard shortcuts/i }).click()

  // Dialog should be open.
  const dialog = page().getByRole('dialog')
  await expect(dialog).toBeVisible({ timeout: 5_000 })

  // The DialogTitle says "Keyboard shortcuts".
  await expect(dialog.getByRole('heading', { name: /keyboard shortcuts/i })).toBeVisible()

  // At least a few shortcut rows with <kbd> elements should render.
  // We check for visible text from known shortcuts (from registry.ts).
  await expect(dialog.getByText('Quick-open a plan', { exact: false })).toBeVisible()
  await expect(dialog.getByText('New plan', { exact: false })).toBeVisible()
  await expect(dialog.getByText('Show keyboard shortcuts', { exact: false })).toBeVisible()

  // kbd tokens should be present (Ctrl/⌘ shown as text in a <kbd>).
  const kbdElements = dialog.locator('kbd')
  expect(await kbdElements.count()).toBeGreaterThan(0)

  // Close with Escape.
  await page().keyboard.press('Escape')
  await expect(dialog).not.toBeVisible({ timeout: 3_000 })
})

test('Keyboard Shortcuts dialog opens via keyboard shortcut Ctrl/Cmd+/', async () => {
  await closeAllModals()

  await page().keyboard.press(`${mod}+/`)

  const dialog = page().getByRole('dialog')
  await expect(dialog).toBeVisible({ timeout: 5_000 })
  await expect(dialog.getByRole('heading', { name: /keyboard shortcuts/i })).toBeVisible()

  // Dismiss.
  await page().keyboard.press('Escape')
  await expect(dialog).not.toBeVisible({ timeout: 3_000 })
})

// ---------------------------------------------------------------------------
// 4. Changelog dialog — open via Help menu; offline empty state
// ---------------------------------------------------------------------------

test('Changelog dialog opens from Help menu and shows offline empty state', async () => {
  await closeAllModals()

  await helpButton(page()).click()
  const menu = page().getByRole('menu')
  await expect(menu).toBeVisible({ timeout: 5_000 })
  await menu.getByRole('menuitem', { name: /changelog/i }).click()

  const dialog = page().getByRole('dialog')
  await expect(dialog).toBeVisible({ timeout: 5_000 })

  // Dialog title is "Changelog".
  await expect(dialog.getByRole('heading', { name: /^Changelog$/i })).toBeVisible()

  // Offline: the IPC returns an empty array → "No changelog available offline" message.
  // (ChangelogDialog.tsx line 34-37 shows this text when entries.length === 0 and not loading.)
  // We wait up to 5s for either the offline message or a loading state to settle.
  await expect(
    dialog.getByText(/no changelog available offline|loading changelog/i)
  ).toBeVisible({ timeout: 5_000 })

  // Close dialog using Escape.
  await page().keyboard.press('Escape')
  await expect(dialog).not.toBeVisible({ timeout: 3_000 })
})

// ---------------------------------------------------------------------------
// 5. Feedback dialog — form fields render; empty submit is blocked
// ---------------------------------------------------------------------------

test('Feedback dialog opens from Help menu and shows category and message fields', async () => {
  await closeAllModals()

  await helpButton(page()).click()
  const menu = page().getByRole('menu')
  await expect(menu).toBeVisible({ timeout: 5_000 })
  await menu.getByRole('menuitem', { name: /feedback/i }).click()

  const dialog = page().getByRole('dialog')
  await expect(dialog).toBeVisible({ timeout: 5_000 })

  // Dialog title is "Send feedback".
  await expect(dialog.getByRole('heading', { name: /send feedback/i })).toBeVisible()

  // Category selector is present and shows "Bug report" as default.
  const categorySelect = dialog.locator('#fb-category')
  await expect(categorySelect).toBeVisible()
  await expect(categorySelect).toHaveValue('bug')

  // Message textarea is present (id="fb-message").
  const messageArea = dialog.locator('#fb-message')
  await expect(messageArea).toBeVisible()

  // Send feedback button is present but disabled when message is empty.
  const submitBtn = dialog.getByRole('button', { name: /send feedback/i })
  await expect(submitBtn).toBeVisible()
  await expect(submitBtn).toBeDisabled()

  // Typing a message enables the button.
  await messageArea.fill('This is a test message')
  await expect(submitBtn).toBeEnabled()

  // Close via Cancel.
  const cancelBtn = dialog.getByRole('button', { name: /cancel/i })
  await cancelBtn.click()
  await expect(dialog).not.toBeVisible({ timeout: 3_000 })
})

// ---------------------------------------------------------------------------
// 6. Exclusive modal coordination — Quick Open then Shortcuts (plan 145)
// ---------------------------------------------------------------------------

test('Opening Shortcuts dialog while Quick Open is active closes Quick Open', async () => {
  await closeAllModals()

  // 1. Open Quick Open.
  await page().keyboard.press(`${mod}+K`)
  const quickOpenInput = page().getByPlaceholder('Search plans…')
  await expect(quickOpenInput).toBeVisible({ timeout: 5_000 })

  // 2. Open Shortcuts dialog (via keyboard shortcut — this calls openModal('shortcuts')
  //    which sets quickOpen=false and shortcutsOpen=true).
  await page().keyboard.press(`${mod}+/`)

  // Quick Open must be gone.
  await expect(quickOpenInput).not.toBeVisible({ timeout: 3_000 })

  // Shortcuts dialog must be visible.
  const dialog = page().getByRole('dialog')
  await expect(dialog).toBeVisible({ timeout: 5_000 })
  await expect(dialog.getByRole('heading', { name: /keyboard shortcuts/i })).toBeVisible()

  // Close.
  await page().keyboard.press('Escape')
  await expect(dialog).not.toBeVisible({ timeout: 3_000 })
})

test('Opening Quick Open while Shortcuts dialog is active closes Shortcuts dialog', async () => {
  await closeAllModals()

  // 1. Open Shortcuts first.
  await page().keyboard.press(`${mod}+/`)
  const dialog = page().getByRole('dialog')
  await expect(dialog).toBeVisible({ timeout: 5_000 })

  // 2. Open Quick Open (calls openModal('quick') which sets shortcutsOpen=false).
  await page().keyboard.press(`${mod}+K`)

  // Shortcuts dialog must be gone (Quick Open took its slot).
  // The dialog element may remount as QuickOpen, so check the input specifically.
  const quickOpenInput = page().getByPlaceholder('Search plans…')
  await expect(quickOpenInput).toBeVisible({ timeout: 5_000 })

  // Only one "dialog" may contain a heading matching shortcuts — it must not.
  // (Quick Open uses sr-only DialogTitle, so there is no visible shortcuts heading.)
  const shortcutsHeading = page().getByRole('heading', { name: /keyboard shortcuts/i })
  await expect(shortcutsHeading).not.toBeVisible()

  // Close.
  await page().keyboard.press('Escape')
  await expect(quickOpenInput).not.toBeVisible({ timeout: 3_000 })
})

// ---------------------------------------------------------------------------
// 7. Announcement banner — absent in offline/default state
// ---------------------------------------------------------------------------

test('Announcement banner is absent when there is no remote announcement', async () => {
  // useRemoteConfig returns announcement=null in the offline/fake-agent environment.
  // AnnouncementBanner is only rendered when announcement is non-null (App.tsx:841).
  // So the role="status" aria-live="polite" banner element must not exist.
  const banner = page().locator('[role="status"][aria-live="polite"]')
  // Give the remote config IPC a moment to resolve.
  await page().waitForTimeout(500)
  await expect(banner).not.toBeVisible()
})
