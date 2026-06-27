# E2E Tests — Playwright + Electron

This directory holds end-to-end tests that launch the real Planfold Electron
binary and drive it via Playwright. Tests can take screenshots and inspect the
live DOM, giving automated agents the ability to SEE the UI.

## Prerequisites

- Node.js + pnpm installed
- The app built: `out/main/index.js` must exist

No extra browser download is needed — Playwright drives Electron's own bundled
Chromium via the `_electron` API.

## Running

```sh
# Build the app then run all E2E tests (recommended)
pnpm test:e2e

# Run in headed mode (opens a real window, useful for local debugging)
pnpm test:e2e:headed

# Run only E2E tests without rebuilding (if out/ is already up-to-date)
pnpm exec playwright test

# List all specs (proves all files compile; no launch required)
pnpm exec playwright test --list

# View the HTML test report after a run
pnpm exec playwright show-report playwright-report
```

## Artifacts

All artifacts land in `test-results/` (gitignored):

| Artifact | When produced |
|---|---|
| `test-results/smoke-initial-state.png` | After the smoke test passes |
| `test-results/workspace-seed-vault.png` | After the workspace proof spec passes |
| `test-results/<test>/*.png` | Per-test screenshots (`screenshot: 'on'` in config) |
| `test-results/<test>/trace.zip` | Playwright trace on first retry (`trace: 'on-first-retry'`) |
| `playwright-report/` | HTML report (open with `playwright show-report`) |

Replay a trace with:

```sh
pnpm exec playwright show-trace test-results/<test>/trace.zip
```

## Headless / CI environment caveat

Electron requires a display server. In a headless environment (e.g. a Docker
container or a GitHub Actions Linux runner without a virtual framebuffer) the
app launch will fail with a GPU / display error. This is expected; the config
and test files are the deliverable.

**Workarounds:**

| Environment | Fix |
|---|---|
| Linux headless | `xvfb-run --auto-servernum pnpm test:e2e` |
| GitHub Actions (Linux) | Add `xvfb-run` prefix or use `runs-on: ubuntu-latest` with the `Xvfb` action |
| GitHub Actions (Windows/macOS) | No extra setup — headed runners have a display |
| Local macOS/Windows | No extra setup |

## Known gotcha — `ELECTRON_RUN_AS_NODE` and `bad option` launch failures

If a launch fails with an error like:

```
bad option: --remote-debugging-port=0
electron.launch: Process failed to launch!
```

the cause is the `ELECTRON_RUN_AS_NODE=1` environment variable leaking into the
launch. Electron-based terminals (VS Code, Cursor, the Claude Code desktop app,
etc.) export this var so that running the bundled `electron` binary behaves like
plain Node.js. When it reaches `_electron.launch`, `electron.exe` parses its
launch arguments through Node's CLI parser and rejects **every** Chromium switch
— including Playwright's `--remote-debugging-port=0` — as a "bad option", so no
window ever opens.

> Note: this is NOT a Windows-only or Playwright-version issue. Earlier versions
> of these tests misdiagnosed it as a `--remote-debugging-port=0` /
> Playwright ≤1.61 incompatibility and statically skipped the whole suite on
> Windows. That was wrong.

**The fix** (already in place): every launch routes its environment through
`launchEnv()` in `support/launch-env.ts`, which strips `ELECTRON_RUN_AS_NODE`
before handing the env to `electron.launch`. The suite therefore runs correctly
regardless of which terminal it is started from. If you add a new launch site,
use `launchEnv(...)` for its `env` rather than spreading `process.env` directly.

---

## Seed vault contents

The committed seed vault lives at `tests/e2e/fixtures/seed-vault/`. Each test
run gets a fresh temp-dir copy so tests can mutate the vault without dirtying
the repo.

### Root-level plans

| Title | File | Status |
|---|---|---|
| Migrate auth state to React Context | `migrate-auth-to-context.md` | doing |
| Design new dashboard layout | `design-new-dashboard-layout.md` | todo |
| Add dark mode support | `add-dark-mode-support.md` | done |
| Refactor API client | `refactor-api-client.md` | todo |

### Backend/ subfolder plans

| Title | File | Status |
|---|---|---|
| Add Postgres connection pool | `Backend/add-postgres-connection-pool.md` | doing |
| Migrate to OpenAPI spec-first development | `Backend/migrate-to-openapi-spec.md` | done |

The "Migrate auth state to React Context" plan exercises the most block kinds
(fork, diagram, callout, tasks, code) and is the best one to open in
document-rendering tests.

---

## Fixtures API

Import from `./support/fixtures` (not from `@playwright/test`):

```ts
import { test, expect, waitForWorkspace } from './support/fixtures'
```

### Available fixtures

| Fixture | Type | Description |
|---|---|---|
| `vault` | `PreparedVault` | Temp copy of the seed vault + userData dir. Auto-cleaned. |
| `app` | `ElectronApplication` | Launched Electron app pointed at the prepared vault. Auto-closed. Skips on Windows launch failure. |
| `window` | `Page` | First BrowserWindow, waited until workspace is ready (vault-picker gone, "New plan" visible, first plan row present). |

### waitForWorkspace

```ts
waitForWorkspace(page: Page): Promise<void>
```

Waits until:
1. The vault-picker button (`"Choose a vault folder..."`) is detached.
2. The `"New plan"` button is visible.
3. At least one `[data-testid="plan-row"]` is visible.

Call this manually if you need to re-wait after an action that triggers a
vault reload.

### PreparedVault

```ts
interface PreparedVault {
  vaultDir: string    // temp dir containing the seed vault copy
  userDataDir: string // temp dir with planfold.json pointing at vaultDir
  cleanup(): Promise<void>  // removes both dirs (idempotent)
}
```

---

## Selectors module

Import from `./support/selectors`:

```ts
import { planRowByTitle, openPlanByTitle, folderRowByName } from './support/selectors'
```

### Locators (return `Locator`)

| Function | Selector |
|---|---|
| `newPlanButton(page)` | `role=button[name="New plan"]` |
| `settingsButton(page)` | `role=button[name="Settings"]` |
| `helpButton(page)` | `role=button[name="Help"]` |
| `accountButton(page)` | `role=button[name="Account"]` |
| `toggleThemeButton(page)` | `role=button[name="Toggle theme"]` |
| `allPlanRows(page)` | `[data-testid="plan-row"]` |
| `planRowByTitle(page, title)` | `[data-testid="plan-row"]:has-text(title)` |
| `allFolderGroups(page)` | `[data-testid="folder-group"]` |
| `folderRowByName(page, name)` | `[data-testid="folder-row"]:has-text(name)` |
| `folderCountByName(page, name)` | folder-count badge inside named folder row |
| `generatingIndicator(page)` | `[data-testid="generating-indicator"]` |
| `reactRoot(page)` | `#root` |
| `vaultPickerButton(page)` | `role=button[name="Choose a vault folder..."]` |

### Action helpers (return `Promise<void>`)

| Function | What it does |
|---|---|
| `openSettings(page)` | Clicks Settings, waits for back button |
| `openPlanByTitle(page, title)` | Clicks plan row, waits 300 ms for IPC round-trip |

---

## PLANFOLD_E2E_FAKE_AGENT env var

When `PLANFOLD_E2E_FAKE_AGENT=1` is set, the app registers `FakeAgentBackend`
(id: `e2e-fake`) and routes ALL generation requests to it, regardless of what
`backendId` the renderer sends.

The fake backend emits:
1. A `thinking` event (scratch commentary)
2. The plan-fence start sentinel
3. A minimal valid plan body
4. The plan-fence end sentinel
5. A `done` event

The whole sequence completes in < 100 ms with no network or child-process
involvement. The plan-extractor strips the sentinels so the renderer receives
only the plan body, exactly as with the real CLI.

The `app` fixture in `support/fixtures.ts` automatically sets this env var,
so section agents do not need to set it manually.

**Production behavior is unchanged when the env var is absent.**

---

## File layout

```
tests/e2e/
  fixtures/
    seed-vault/            -- committed seed vault (4 root plans + Backend/ subfolder)
      migrate-auth-to-context.md
      design-new-dashboard-layout.md
      add-dark-mode-support.md
      refactor-api-client.md
      Backend/
        add-postgres-connection-pool.md
        migrate-to-openapi-spec.md
  support/
    vault.ts               -- prepareVault(): copies seed vault to temp, writes planfold.json
    fixtures.ts            -- extended test/expect with vault+app+window fixtures
    selectors.ts           -- stable aria/testid selector helpers + action helpers
  launch.ts               -- low-level launchApp() used by smoke.spec.ts
  smoke.spec.ts           -- smoke tests: app boots, title, #root (graceful skip on Windows)
  workspace.spec.ts       -- proof spec: seeded vault loads, plans visible, open a plan
  README.md               -- this file
```

## Adding more tests

Import from `./support/fixtures` and write standard Playwright `test` blocks.
The `window` fixture gives you a workspace-ready app every time.

```ts
import { test, expect } from './support/fixtures'
import { planRowByTitle } from './support/selectors'

test('my feature', async ({ window }) => {
  await planRowByTitle(window, 'Add dark mode support').click()
  // ... assert on behavior ...
})
```

Each test file that launches the app should not close it manually -- the `app`
fixture handles cleanup in teardown. Keep tests sequential (`workers: 1` is set
in `playwright.config.ts`) since only one Electron instance can use the display
at a time.
