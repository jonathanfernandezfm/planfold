/**
 * plan-document.spec.ts — E2E tests for plan document rendering and editing.
 *
 * Covers:
 *   1. Block rendering — all block kinds in the richest seed plan
 *   2. WorkspaceHeader — title, status pill, status change
 *   3. Prose editing persistence — type text, navigate away, return, text persists
 *   4. Markdown shortcut — `# ` at line start becomes a heading in Tiptap
 *   5. Tasks block — checkbox states from seed data
 *   6. Ask AI (section scope) — hover a block, open popover, submit, run resolves
 *   7. Ask AI (selection scope) — select text, floating button, submit, run resolves
 */

import path from 'path'
import { promises as fs } from 'fs'
import { createRequire } from 'module'
import { fileURLToPath } from 'url'
import { _electron as electron } from 'playwright'
import type { ElectronApplication, Page } from 'playwright'
import { test, expect } from '@playwright/test'
import { prepareVault } from './support/vault'
import type { PreparedVault } from './support/vault'
import { waitForWorkspace } from './support/fixtures'
import { planRowByTitle } from './support/selectors'
import { launchEnv } from './support/launch-env'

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

function page(): Page {
  return win!
}

/** Open a plan by clicking its row and waiting for the document pane to load. */
async function openPlan(title: string): Promise<void> {
  await planRowByTitle(page(), title).click()
  await page().waitForTimeout(400)
}

// Seed source for the richest plan; used to restore vault state after Ask AI
// submission tests. A section/selection edit run that produces no SEARCH/REPLACE
// markers (as the fake backend does) falls back to a full revise, which writes
// the canned "Fake E2E Plan" over the file. Restoring the seed content keeps the
// plan's title stable so later tests can re-open it by its original title.
const MIGRATE_AUTH_SEED = path.resolve(
  __dirname,
  'fixtures/seed-vault/migrate-auth-to-context.md'
)
const MIGRATE_AUTH_TITLE = 'Migrate auth state to React Context'

/**
 * Rewrite the migrate-auth plan file in the live vault back to its seed content
 * and wait for the app's vault watcher to surface the restored title in the
 * sidebar. Tolerates the file living under either its original or fake name.
 */
async function restoreMigrateAuthPlan(): Promise<void> {
  const seed = await fs.readFile(MIGRATE_AUTH_SEED, 'utf8')
  const target = path.join(prepared!.vaultDir, 'migrate-auth-to-context.md')
  await fs.writeFile(target, seed, 'utf8')
  // The vault watcher refreshes the tree; wait for the original title to return.
  await expect(planRowByTitle(page(), MIGRATE_AUTH_TITLE)).toBeVisible({ timeout: 5_000 })
}

// ---------------------------------------------------------------------------
// 1. Block rendering — all block kinds in "Migrate auth state to React Context"
// ---------------------------------------------------------------------------
//
// Seed plan blocks (from migrate-auth-to-context.md):
//   prose   — intro paragraph
//   fork    — question "Where should auth state live?"
//   diagram — "Router root -> AuthProvider* -> useAuth() -> Components"
//   callout — info about singleton.ts
//   tasks   — 4 task items
//   code    — AuthProvider skeleton

test('document renders all block kinds for the richest seed plan', async () => {
  await openPlan('Migrate auth state to React Context')

  const doc = page().locator('article.doc')
  await expect(doc).toBeVisible({ timeout: 5_000 })

  // -- prose block: intro text --
  await expect(doc).toContainText(
    'Auth state is currently threaded through props and a singleton',
    { timeout: 5_000 }
  )

  // -- fork block: question text is rendered in the Fork header --
  await expect(doc).toContainText('Where should auth state live?', { timeout: 5_000 })
  // fork option labels
  await expect(doc).toContainText('Context + hook', { timeout: 5_000 })
  await expect(doc).toContainText('Store + selector', { timeout: 5_000 })

  // -- diagram block: rendered as a flow diagram; check node labels --
  await expect(doc).toContainText('Router root', { timeout: 5_000 })
  // AuthProvider renders without the trailing * accent marker
  await expect(doc).toContainText('AuthProvider', { timeout: 5_000 })
  await expect(doc).toContainText('useAuth()', { timeout: 5_000 })
  await expect(doc).toContainText('Components', { timeout: 5_000 })

  // -- callout block: info about singleton --
  await expect(doc).toContainText('singleton.ts', { timeout: 5_000 })

  // -- tasks block: at least one task label visible --
  await expect(doc).toContainText('Add AuthProvider + typed context', { timeout: 5_000 })

  // -- code block: title in the header bar --
  await expect(doc).toContainText('AuthProvider skeleton', { timeout: 5_000 })
  // code content: a recognizable symbol from the code block
  await expect(doc).toContainText('AuthContext', { timeout: 5_000 })
})

// ---------------------------------------------------------------------------
// 2. WorkspaceHeader — title and status pill
// ---------------------------------------------------------------------------

test('WorkspaceHeader shows plan title and "Doing" status pill for the seed plan', async () => {
  await openPlan('Migrate auth state to React Context')

  // The WorkspaceHeader topbar is the direct child of <main>
  const topbar = page().locator('.topbar')
  await expect(topbar).toBeVisible({ timeout: 5_000 })

  // Title is rendered as a <b> inside the topbar breadcrumb span
  await expect(topbar.locator('b', { hasText: 'Migrate auth state to React Context' })).toBeVisible({
    timeout: 5_000
  })

  // Status pill button — aria-label reflects "Doing" for this seed plan
  const statusButton = topbar.getByRole('button', { name: /Status:.*Doing.*Change status/i })
  await expect(statusButton).toBeVisible({ timeout: 5_000 })
  await expect(statusButton).toContainText('Doing')
})

test('WorkspaceHeader status pill changes when a new status is selected', async () => {
  await openPlan('Migrate auth state to React Context')

  const topbar = page().locator('.topbar')
  const statusButton = topbar.getByRole('button', { name: /Status:.*Change status/i })
  await expect(statusButton).toBeVisible({ timeout: 5_000 })

  // Note the current label
  const initialText = await statusButton.textContent()

  // Click to open the dropdown and pick "Done"
  await statusButton.click()
  // The dropdown is a Radix DropdownMenu portal — items have role "menuitem"
  const doneOption = page().getByRole('menuitem', { name: 'Done' })
  await expect(doneOption).toBeVisible({ timeout: 3_000 })
  await doneOption.click()

  // After selection the pill should update
  await expect(statusButton).toContainText('Done', { timeout: 3_000 })

  // Restore to Doing so subsequent tests see consistent state
  await statusButton.click()
  const doingOption = page().getByRole('menuitem', { name: 'Doing' })
  await expect(doingOption).toBeVisible({ timeout: 3_000 })
  await doingOption.click()
  await expect(statusButton).toContainText('Doing', { timeout: 3_000 })

  void initialText // used to confirm it changed; TypeScript satisfaction
})

// ---------------------------------------------------------------------------
// 3. Prose editing — text persists after navigating away and back
// ---------------------------------------------------------------------------

test('typed prose text persists after navigating away and returning', async () => {
  await openPlan('Migrate auth state to React Context')

  // Find the first editable prose block (Tiptap EditorContent)
  // ProseEditable wraps its content in a div.prose > .editable-inline (ProseMirror)
  const proseMirror = page().locator('.prose .editable-inline').first()
  await expect(proseMirror).toBeVisible({ timeout: 5_000 })

  const uniqueMarker = `E2E-PROSE-${Date.now()}`

  // Click to focus, then type at the end of the paragraph
  await proseMirror.click({ position: { x: 10, y: 10 } })
  // Press End to move to end of current line, then type
  await page().keyboard.press('End')
  await page().keyboard.type(` ${uniqueMarker}`)

  // Blur to commit (ProseEditable commits on blur)
  await page().keyboard.press('Escape')

  // Wait for the ~400 ms debounced write to flush
  await page().waitForTimeout(700)

  // Navigate away to another plan
  await openPlan('Design new dashboard layout')
  await page().waitForTimeout(300)

  // Navigate back
  await openPlan('Migrate auth state to React Context')

  // The typed text should be present in the document
  const doc = page().locator('article.doc')
  await expect(doc).toContainText(uniqueMarker, { timeout: 5_000 })
})

// ---------------------------------------------------------------------------
// 4. Markdown shortcut — `# ` at line start becomes a heading in Tiptap
// ---------------------------------------------------------------------------

test('typing "# " at the start of a prose block line creates a heading', async () => {
  await openPlan('Design new dashboard layout')

  // Find a prose editable block
  const proseMirror = page().locator('.prose .editable-inline').first()
  await expect(proseMirror).toBeVisible({ timeout: 5_000 })

  // Click to focus, then move to the very end of the editor. We append the
  // heading at the END rather than the top: the first heading in a plan body is
  // its title, so prepending an h1 would rename the plan and break the re-open
  // by title below. Appending creates a genuine body heading via the input rule.
  await proseMirror.click()
  await page().keyboard.press('Control+End')
  // Start a fresh empty line, then type the heading shortcut at its start.
  await page().keyboard.press('Enter')

  // Type the heading shortcut: "# " triggers an h1 input rule in Tiptap
  await page().keyboard.type('# ')
  const headingText = `H1-${Date.now()}`
  await page().keyboard.type(headingText)

  // Tiptap's StarterKit input rule should have converted `# ` to an h1 node.
  // The heading renders as an <h1> inside the ProseMirror content.
  const h1 = proseMirror.locator('h1', { hasText: headingText })
  await expect(h1).toBeVisible({ timeout: 3_000 })

  // Blur to commit the change; then check persistence across a re-open.
  await page().keyboard.press('Escape')
  await page().waitForTimeout(700)

  await openPlan('Migrate auth state to React Context')
  await openPlan('Design new dashboard layout')

  // After persistence round-trip the h1 should still be there
  const docH1 = page().locator('article.doc h1', { hasText: headingText })
  await expect(docH1).toBeVisible({ timeout: 5_000 })
})

// ---------------------------------------------------------------------------
// 5. Tasks block — checkbox states match the seed data
// ---------------------------------------------------------------------------
//
// Seed tasks in migrate-auth-to-context.md:
//   [x] Add AuthProvider + typed context       → done     (checked)
//   [/] Write useAuth() + shim                  → doing    (indeterminate)
//   [ ] Migrate call-sites, delete singleton    → todo     (unchecked)
//   [ ] Add unit tests for useAuth hook         → todo     (unchecked)

test('tasks block renders correct checked/indeterminate/unchecked states', async () => {
  await openPlan('Migrate auth state to React Context')

  const doc = page().locator('article.doc')
  await expect(doc).toBeVisible({ timeout: 5_000 })

  // Done task → checked checkbox (aria-checked="true")
  const doneCheckbox = page().getByRole('checkbox', { name: 'Add AuthProvider + typed context' })
  await expect(doneCheckbox).toBeVisible({ timeout: 5_000 })
  await expect(doneCheckbox).toHaveAttribute('data-state', 'checked')

  // Doing task → indeterminate (Radix Checkbox maps indeterminate to data-state="indeterminate")
  const doingCheckbox = page().getByRole('checkbox', { name: 'Write useAuth() + shim' })
  await expect(doingCheckbox).toBeVisible({ timeout: 5_000 })
  await expect(doingCheckbox).toHaveAttribute('data-state', 'indeterminate')

  // Todo task → unchecked
  const todoCheckbox = page().getByRole('checkbox', { name: 'Migrate call-sites, delete singleton' })
  await expect(todoCheckbox).toBeVisible({ timeout: 5_000 })
  await expect(todoCheckbox).toHaveAttribute('data-state', 'unchecked')
})

test('clicking a task checkbox toggles its state', async () => {
  await openPlan('Migrate auth state to React Context')

  // Click a todo checkbox (unchecked → doing = indeterminate)
  const todoCheckbox = page().getByRole('checkbox', { name: 'Add unit tests for useAuth hook' })
  await expect(todoCheckbox).toBeVisible({ timeout: 5_000 })
  await expect(todoCheckbox).toHaveAttribute('data-state', 'unchecked')

  await todoCheckbox.click()

  // After toggle: todo → doing → indeterminate
  await expect(todoCheckbox).toHaveAttribute('data-state', 'indeterminate', { timeout: 3_000 })
})

// ---------------------------------------------------------------------------
// 6. Ask AI — section scope
// ---------------------------------------------------------------------------
//
// BlockShell wraps every block in a group. On hover, the "Ask AI to change
// this section" button fades in (opacity-0 → opacity-100 via group-hover).
// We hover the block shell, click the button, fill in the popover, submit.

test('hovering a block reveals the Ask AI button and opens the popover', async () => {
  await openPlan('Migrate auth state to React Context')

  // Target the first block-shell in the document
  const blockShell = page().locator('.block-shell').first()
  await expect(blockShell).toBeVisible({ timeout: 5_000 })

  // Hover to reveal the Ask AI button (group-hover makes it pointer-events-auto)
  await blockShell.hover()

  const askBtn = blockShell.getByRole('button', { name: 'Ask AI to change this section' })
  await expect(askBtn).toBeVisible({ timeout: 3_000 })
})

test('clicking the section Ask AI button opens the popover and allows submission', async () => {
  await openPlan('Migrate auth state to React Context')

  const blockShell = page().locator('.block-shell').first()
  await blockShell.hover()

  const askBtn = blockShell.getByRole('button', { name: 'Ask AI to change this section' })
  await expect(askBtn).toBeVisible({ timeout: 3_000 })
  await askBtn.click()

  // The AskAiPopover opens — scope to the popover dialog
  const popover = page().getByRole('dialog')
  const textarea = popover.getByPlaceholder('Ask AI to change this…')
  await expect(textarea).toBeVisible({ timeout: 3_000 })

  // Type an instruction
  await textarea.fill('Make this section more concise')

  // Submit via the Send button (scoped to the popover dialog)
  const sendBtn = popover.getByRole('button', { name: 'Send' })
  await expect(sendBtn).toBeEnabled({ timeout: 1_000 })
  await sendBtn.click()

  // Popover closes after submit — the section edit run is now in flight.
  await expect(textarea).not.toBeVisible({ timeout: 3_000 })

  // The fake backend streams a canned plan; for a section EDIT it carries no
  // SEARCH/REPLACE markers, so the edit can't apply and the app falls back to a
  // full revise that writes the canned "Fake E2E Plan" over the file. Wait for
  // the run to resolve by observing the plan title flip in the sidebar. This is a
  // two-stage chain (edit run → fallback revise → write → list refresh), so it
  // needs generous headroom on a loaded CI runner.
  await expect(planRowByTitle(page(), 'Fake E2E Plan')).toBeVisible({ timeout: 15_000 })

  // Restore the seed plan content so subsequent tests can re-open it by title.
  await restoreMigrateAuthPlan()
  await openPlan(MIGRATE_AUTH_TITLE)
})

// ---------------------------------------------------------------------------
// 7. Ask AI — selection scope
// ---------------------------------------------------------------------------
//
// SelectionAsk listens for `selectionchange`. When text is selected inside the
// article.doc container, it renders a floating button with
// aria-label="Ask AI to change selection".

test('selecting text in a prose block shows the selection Ask AI button', async () => {
  await openPlan('Migrate auth state to React Context')

  // Select text inside the first prose editable block
  const proseMirror = page().locator('.prose .editable-inline').first()
  await expect(proseMirror).toBeVisible({ timeout: 5_000 })

  // Triple-click to select the whole paragraph
  await proseMirror.click({ clickCount: 3 })

  // The SelectionAsk component renders a button when selection is non-empty
  const selectionAskBtn = page().getByRole('button', { name: 'Ask AI to change selection' })
  await expect(selectionAskBtn).toBeVisible({ timeout: 3_000 })
})

test('submitting a selection Ask AI instruction triggers a generation run', async () => {
  await openPlan('Migrate auth state to React Context')

  const proseMirror = page().locator('.prose .editable-inline').first()
  await expect(proseMirror).toBeVisible({ timeout: 5_000 })

  // Select text
  await proseMirror.click({ clickCount: 3 })

  const selectionAskBtn = page().getByRole('button', { name: 'Ask AI to change selection' })
  await expect(selectionAskBtn).toBeVisible({ timeout: 3_000 })
  await selectionAskBtn.click()

  // The popover opens — scope to the popover dialog, fill in and submit. The
  // FAKE_HANG_SENTINEL keeps the resulting edit run in flight (it never emits a
  // terminal `done`), so the RunStatusBar stays up deterministically and we can
  // assert the run was triggered without racing the fast fake backend or relying
  // on the multi-stage fallback-revise→write→refresh chain. (Kept in sync with
  // FAKE_HANG_SENTINEL in src/main/agent/fake-backend.ts.)
  const FAKE_HANG_SENTINEL = '[[E2E_HANG]]'
  const popover = page().getByRole('dialog')
  const textarea = popover.getByPlaceholder('Ask AI to change this…')
  await expect(textarea).toBeVisible({ timeout: 3_000 })
  await textarea.fill(`Rewrite this paragraph to be more concise ${FAKE_HANG_SENTINEL}`)

  const sendBtn = popover.getByRole('button', { name: 'Send' })
  await expect(sendBtn).toBeEnabled({ timeout: 1_000 })
  await sendBtn.click()

  // Popover closes after submit — the selection edit run is now in flight.
  await expect(textarea).not.toBeVisible({ timeout: 3_000 })

  // The run is triggered: the RunStatusBar shows its Stop control while the
  // (hung) edit run streams. This is the direct signal that submitting from a
  // selection started a generation run.
  const stopBtn = page().getByRole('button', { name: 'Stop' })
  await expect(stopBtn).toBeVisible({ timeout: 10_000 })

  // Cancel to return the workspace to a stable, editable state. Hang mode writes
  // nothing, so the plan file is left untouched — no restore needed.
  await stopBtn.click()
  await expect(stopBtn).not.toBeVisible({ timeout: 5_000 })
})
