/**
 * Stable selector helpers for Planfold E2E tests.
 *
 * All selectors are based on:
 * - ARIA roles + labels (preferred)
 * - `data-testid` attributes
 * - Visible text
 *
 * NEVER target Tailwind utility class names — those are implementation details
 * that change freely during styling work.
 *
 * Source references:
 * - `src/renderer/src/App.tsx` — aria-labels: "New plan", "Settings", "Help",
 *   "Account", "Toggle theme"
 * - `src/renderer/src/components/VaultTree.tsx` — data-testids: "plan-row",
 *   "folder-group", "folder-row", "folder-count", "generating-indicator"
 */

import type { Page, Locator } from 'playwright'

// ---------------------------------------------------------------------------
// Rail / navigation sidebar
// ---------------------------------------------------------------------------

/** The "New plan" button in the rail sidebar. */
export const newPlanButton = (page: Page): Locator =>
  page.getByRole('button', { name: 'New plan' })

/** The "Settings" icon button in the rail footer. */
export const settingsButton = (page: Page): Locator =>
  page.getByRole('button', { name: 'Settings' })

/** The "Help" icon button in the rail footer. */
export const helpButton = (page: Page): Locator =>
  page.getByRole('button', { name: 'Help' })

/** The "Account" icon button in the rail footer. */
export const accountButton = (page: Page): Locator =>
  page.getByRole('button', { name: 'Account' })

/** The "Toggle theme" (light/dark) button in the rail header. */
export const toggleThemeButton = (page: Page): Locator =>
  page.getByRole('button', { name: 'Toggle theme' })

// ---------------------------------------------------------------------------
// Vault tree — plan rows
// ---------------------------------------------------------------------------

/** All plan rows visible in the vault tree. */
export const allPlanRows = (page: Page): Locator =>
  page.locator('[data-testid="plan-row"]')

/**
 * A single plan row identified by its visible title text.
 *
 * Example:
 * ```ts
 * await planRowByTitle(page, 'Migrate auth state to React Context').click()
 * ```
 */
export const planRowByTitle = (page: Page, title: string): Locator =>
  page.locator('[data-testid="plan-row"]', { hasText: title })

// ---------------------------------------------------------------------------
// Vault tree — folder rows
// ---------------------------------------------------------------------------

/** All folder group wrappers in the vault tree. */
export const allFolderGroups = (page: Page): Locator =>
  page.locator('[data-testid="folder-group"]')

/**
 * A folder row (the clickable header of a folder) by its name.
 *
 * Example:
 * ```ts
 * await folderRowByName(page, 'Backend').click()  // toggle expand/collapse
 * ```
 */
export const folderRowByName = (page: Page, name: string): Locator =>
  page.locator('[data-testid="folder-row"]', { hasText: name })

/** The plan-count badge inside a folder row, by folder name. */
export const folderCountByName = (page: Page, name: string): Locator =>
  folderRowByName(page, name).locator('[data-testid="folder-count"]')

// ---------------------------------------------------------------------------
// Generation indicator
// ---------------------------------------------------------------------------

/**
 * The animated "Working" star shown on a plan row while generation is in flight.
 * Normally not visible in E2E tests that use the fake agent (which completes
 * immediately), but useful for tests that assert the indicator appears briefly.
 */
export const generatingIndicator = (page: Page): Locator =>
  page.locator('[data-testid="generating-indicator"]')

// ---------------------------------------------------------------------------
// Document pane
// ---------------------------------------------------------------------------

/**
 * The React root element — always present after boot.
 * Useful as a "page is alive" guard before asserting on content.
 */
export const reactRoot = (page: Page): Locator => page.locator('#root')

/**
 * The "Choose a vault folder…" button shown when NO vault is configured.
 * If this is visible, the app is in vault-picker mode (not the workspace).
 */
export const vaultPickerButton = (page: Page): Locator =>
  page.getByRole('button', { name: 'Choose a vault folder…' })

// ---------------------------------------------------------------------------
// Action helpers
// ---------------------------------------------------------------------------

/**
 * Click the Settings button and wait for the Settings view to mount.
 */
export async function openSettings(page: Page): Promise<void> {
  await settingsButton(page).click()
  // Settings renders a back button; wait for it to confirm the view is open.
  await page.getByRole('button', { name: /back/i }).waitFor({ state: 'visible' })
}

/**
 * Click a plan row by its title and wait for the document pane to update.
 * The document pane shows the plan title as the first heading (H1) when a plan
 * is open; we wait for it so callers can assert on content immediately.
 */
export async function openPlanByTitle(page: Page, title: string): Promise<void> {
  await planRowByTitle(page, title).click()
  // Brief wait for the read IPC round-trip to populate the document pane.
  await page.waitForTimeout(300)
}
