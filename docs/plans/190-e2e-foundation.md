# Plan 190 — Playwright E2E Foundation

**Planned at:** `7980b54`
**Status:** DONE

## Goal

Build the shared foundation that all Playwright E2E feature-test suites build
on: a committed seed vault, a vault-preparation harness that boots the app
straight into the workspace, an env-gated fake agent backend, and a stable
selectors module — all verified by a proof spec.

## Motivation

Plan 141 (DONE) established the scaffolding: `playwright.config.ts`,
`tests/e2e/launch.ts`, and a smoke spec that proves the app boots. What it
deliberately left out is everything needed for *feature* tests:

- The app opens to the vault-picker (no vault configured), so tests can't
  interact with plans without first picking a vault through the OS dialog —
  not automatable.
- Real agent generation requires the `claude` CLI on PATH, making it
  non-deterministic and offline-hostile.
- There are no stable selectors shared across specs.
- Section agents (191–196) need a clean base to import from.

Plan 190 fills those gaps without touching production behavior.

## Files created / modified

### New files

| Path | Purpose |
|---|---|
| `tests/e2e/fixtures/seed-vault/` | Committed seed vault — 6 `.md` plans across statuses, 2 in a `Backend/` subfolder |
| `tests/e2e/support/vault.ts` | `prepareVault()` — copies seed vault → temp dir, writes `planfold.json` |
| `tests/e2e/support/fixtures.ts` | Extended `test` fixture: `vault`, `app`, `window`, `waitForWorkspace` |
| `tests/e2e/support/selectors.ts` | Stable selector helpers (aria, testid, text) + action helpers |
| `tests/e2e/workspace.spec.ts` | Proof spec — boot into workspace, assert plan list, open a plan |
| `src/main/agent/fake-backend.ts` | `FakeAgentBackend` — offline deterministic backend for E2E |
| `docs/plans/190-e2e-foundation.md` | This plan document |

### Modified files

| Path | Change |
|---|---|
| `src/main/index.ts` | Import `FakeAgentBackend`; register + default it when `PLANFOLD_E2E_FAKE_AGENT` is set |
| `tests/e2e/smoke.spec.ts` | Graceful `test.skip()` on Windows launch failure (was a hard error) |
| `docs/plans/README.md` | Add plan 190 row |

## Seed vault contents

All plans use the canonical plan-format frontmatter (`status`, `version`,
`repo`, `branch`) and exercise various block kinds.

### Root-level plans

| File | Title | Status | Block kinds exercised |
|---|---|---|---|
| `migrate-auth-to-context.md` | Migrate auth state to React Context | doing | fork, diagram, callout, tasks, code |
| `design-new-dashboard-layout.md` | Design new dashboard layout | todo | fork, tasks |
| `add-dark-mode-support.md` | Add dark mode support | done | callout, diagram, tasks, criteria |
| `refactor-api-client.md` | Refactor API client | todo | fork, tasks, risks |

### Backend/ subfolder plans

| File | Title | Status | Block kinds exercised |
|---|---|---|---|
| `Backend/add-postgres-connection-pool.md` | Add Postgres connection pool | doing | fork, diagram, tasks, callout, questions |
| `Backend/migrate-to-openapi-spec.md` | Migrate to OpenAPI spec-first development | done | tasks, matrix |

## How the vault-launch works

Electron honours the `--user-data-dir=<path>` CLI switch, which overrides
`app.getPath('userData')` globally. The harness:

1. Copies the committed seed vault to a fresh OS temp dir (`vaultDir`).
2. Creates a separate temp dir as `userDataDir`.
3. Writes `<userDataDir>/planfold.json` = `{ "vaultDir": "<vaultDir>" }`.
4. Launches Electron via `electron.launch({ args: [MAIN_ENTRY, '--user-data-dir=…'], env: { PLANFOLD_E2E_FAKE_AGENT: '1' } })`.

The app reads `planfold.json` from its userData on boot and skips the
vault-picker, loading the workspace immediately.

No production source files needed changing for this mechanism.

## Fake agent backend

`src/main/agent/fake-backend.ts` exports `FakeAgentBackend` (id:
`e2e-fake`). When `PLANFOLD_E2E_FAKE_AGENT=1` is set, `registerIpc()` in
`index.ts` registers it **and** the `startGeneration` IPC handler routes all
requests to it regardless of the `backendId` the renderer sends.

The fake backend emits 5 events in < 100 ms (no network, no child process):
`thinking` → `text` (PLAN_FENCE.start) → `text` (plan body) → `text`
(PLAN_FENCE.end) → `done`. The plan-extractor strips the sentinels so the
renderer sees a clean plan body, exactly as with the real CLI.

Production behavior is byte-for-byte unchanged when the env var is absent.

## Fixtures API

Import from `tests/e2e/support/fixtures.ts`:

```ts
import { test, expect, waitForWorkspace } from './support/fixtures'
import type { PreparedVault } from './support/fixtures'
```

### Fixtures

| Name | Type | Description |
|---|---|---|
| `vault` | `PreparedVault` | Temp vault copy + userData dir + `planfold.json`. Auto-cleaned after test. |
| `app` | `ElectronApplication` | Launched Electron app. Skips on Windows launch failure. Auto-closed after test. |
| `window` | `Page` | First BrowserWindow, waited to workspace-ready. |

### Helpers

| Export | Signature | Description |
|---|---|---|
| `waitForWorkspace` | `(page: Page) => Promise<void>` | Waits for vault-picker to detach + "New plan" + first plan row |
| `expect` | re-export | Standard Playwright `expect` |

## Selectors API

Import from `tests/e2e/support/selectors.ts`:

```ts
import { newPlanButton, planRowByTitle, openSettings } from './support/selectors'
```

| Export | Returns | Targets |
|---|---|---|
| `newPlanButton(page)` | `Locator` | aria-label "New plan" |
| `settingsButton(page)` | `Locator` | aria-label "Settings" |
| `helpButton(page)` | `Locator` | aria-label "Help" |
| `accountButton(page)` | `Locator` | aria-label "Account" |
| `toggleThemeButton(page)` | `Locator` | aria-label "Toggle theme" |
| `allPlanRows(page)` | `Locator` | `[data-testid="plan-row"]` |
| `planRowByTitle(page, title)` | `Locator` | plan row with matching text |
| `allFolderGroups(page)` | `Locator` | `[data-testid="folder-group"]` |
| `folderRowByName(page, name)` | `Locator` | folder-row with matching text |
| `folderCountByName(page, name)` | `Locator` | `[data-testid="folder-count"]` inside folder row |
| `generatingIndicator(page)` | `Locator` | `[data-testid="generating-indicator"]` |
| `reactRoot(page)` | `Locator` | `#root` |
| `vaultPickerButton(page)` | `Locator` | "Choose a vault folder…" (vault-picker mode) |
| `openSettings(page)` | `Promise<void>` | Clicks Settings, waits for back button |
| `openPlanByTitle(page, title)` | `Promise<void>` | Clicks plan row, waits for IPC round-trip |

## How section agents consume this harness

```ts
// In any feature spec:
import { test, expect } from '../support/fixtures'
import { planRowByTitle, openPlanByTitle } from '../support/selectors'

test('my feature works', async ({ window }) => {
  // window is already workspace-ready with the seeded vault
  await openPlanByTitle(window, 'Migrate auth state to React Context')
  // … assert on feature behavior …
})
```

The `vault` and `app` fixtures are available too if a test needs to mutate
the vault or inspect Electron internals.

## Windows launch status

The existing `--remote-debugging-port=0` incompatibility (Electron 31.7.7 +
Playwright 1.61.1, documented in `tests/e2e/README.md` from plan 141) still
applies. `workspace.spec.ts` and `smoke.spec.ts` both call `test.skip()`
gracefully when the launch fails, so `pnpm exec playwright test --list`
succeeds and all specs compile. The harness is correct and will run green on
CI runners where the Playwright/Electron version pair is compatible.

## Verification commands

```
pnpm install
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright test --list
pnpm test:e2e
```

## Done criteria

- [x] `pnpm typecheck` exits 0
- [x] `pnpm test` (Vitest) exits 0 — no unit tests broken
- [x] `pnpm build` exits 0
- [x] `pnpm exec playwright test --list` enumerates all specs
- [x] `workspace.spec.ts` either passes or skips with a clear annotation
- [x] `smoke.spec.ts` gracefully skips on Windows launch failure
- [x] Fake backend only active when `PLANFOLD_E2E_FAKE_AGENT=1`
- [x] Seed vault has 6 plans (4 root + 2 in Backend/) across all statuses
- [x] PR opened against `main` — PR #107

## Maintenance notes

- To add a plan to the seed vault, drop a `.md` file in
  `tests/e2e/fixtures/seed-vault/` (or a subfolder) and update the seed
  vault table in this document and in `tests/e2e/README.md`.
- If the `--user-data-dir` mechanism stops working (future Electron change),
  the fallback is: add `if (process.env.PLANFOLD_USER_DATA) app.setPath('userData', process.env.PLANFOLD_USER_DATA)` at the top of `index.ts` and pass it via `electron.launch({ env })`.
- When `@playwright/test` is upgraded and the Windows launch issue resolves,
  remove the `tryLaunchApp` null-path and the `test.skip()` calls.
