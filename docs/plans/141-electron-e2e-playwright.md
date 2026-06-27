# Plan 141 — Playwright Electron E2E / UI Testing Setup

**Planned at:** `3eb62b3`
**Status:** DONE

## Goal

Add an end-to-end / UI testing harness so automated agents (and humans) can
drive the Planfold Electron app, capture screenshots, and inspect the live DOM
— giving confidence that the assembled main + preload + renderer actually boots
and renders.

## Motivation

The existing Vitest suite covers unit and integration logic in isolation (jsdom
for renderer components, mocked IPC for the main process). There is no test that
actually launches the Electron binary, loads the full preload bridge, and
verifies the renderer paints. Without that layer, a wiring mistake in
`electron.vite.config.ts`, a broken contextBridge exposure, or a crash in
`src/main/index.ts` can go undetected until a human runs `pnpm dev`.

Playwright's official Electron support (`import { _electron as electron } from
'playwright'`) drives the app's own Electron binary (no extra browser download
needed) and gives access to both `BrowserWindow.webContents` and the Chromium
DevTools Protocol, enabling:

- screenshot capture → agents can SEE the UI
- DOM queries → agents can assert structure / accessibility
- trace files → replay on failure

## Files in scope

**New files:**

| Path | Purpose |
|---|---|
| `playwright.config.ts` | Playwright project config (testDir, timeout, screenshots, traces, reporter) |
| `tests/e2e/launch.ts` | Helper — launches built app, returns `(app, window)` pair |
| `tests/e2e/smoke.spec.ts` | Smoke test — app boots, first window visible, root `#root` present, screenshot taken |
| `tests/e2e/README.md` | How to run + env caveats + artifact locations |
| `docs/plans/141-electron-e2e-playwright.md` | This plan doc |

**Modified files:**

| Path | Change |
|---|---|
| `package.json` | Add `test:e2e`, `test:e2e:headed`, `pretest:e2e` scripts |
| `vitest.config.ts` | Exclude `tests/e2e/**` so Vitest doesn't pick up Playwright specs |
| `docs/plans/README.md` | Add plan 141 row (DONE) |

**Not touched:**

- `tsconfig.web.json` and `tsconfig.node.json` — e2e files are excluded from
  both (their `include` arrays scope to `src/`); no changes needed.
- All application source files — this plan is infra-only.

## Steps

1. **Add devDependencies** — `pnpm add -D @playwright/test playwright`.
   Electron ships its own Chromium, so no `playwright install` step needed.

2. **Create `playwright.config.ts`** — point `testDir` at `tests/e2e/`;
   set `timeout: 30_000`; `use: { screenshot: 'on', trace: 'on-first-retry' }`;
   output to `test-results/`; reporters `list` + `html`. Do NOT add a
   `webServer` block (this is an Electron app, not a web server).

3. **Create `tests/e2e/launch.ts`** — exports a `launchApp()` helper that:
   - calls `electron.launch({ args: [path.join(__dirname, '../../out/main/index.js')] })`
   - waits for and returns the first `BrowserWindow` via `app.firstWindow()`
   - returns `{ app, window }` for teardown in tests

4. **Create `tests/e2e/smoke.spec.ts`** — one `test`:
   - calls `launchApp()`
   - `await expect(window).toHaveTitle(/Planfold/i)` (the `<title>` in `index.html`)
   - `await page.waitForSelector('#root', { state: 'attached' })` (always present)
   - takes a screenshot to document the initial state
   - closes the app in `afterAll`

5. **Update `package.json` scripts**:
   - `"pretest:e2e": "electron-vite build"` — ensures `out/` is fresh before the test
   - `"test:e2e": "playwright test"`
   - `"test:e2e:headed": "playwright test --headed"`

6. **Update `vitest.config.ts`** — add `'tests/e2e/**'` to the `exclude` array.

7. **Create `tests/e2e/README.md`** — usage, prerequisites, artifact paths, and
   headless-environment caveat.

## Verification

```
pnpm typecheck   # must still pass — e2e files are outside include paths
pnpm test        # Vitest suite unchanged, green
pnpm build       # electron-vite build completes, out/main/index.js produced
pnpm test:e2e    # build then playwright test (may be blocked in headless CI)
```

## Done criteria

- [ ] `pnpm typecheck` exits 0 (no regressions, e2e files not included)
- [ ] `pnpm test` exits 0 (Vitest suite unchanged)
- [ ] `pnpm build` exits 0 and produces `out/main/index.js`
- [ ] `pnpm test:e2e` exits 0 when run in a headed / display environment
- [ ] `test-results/` contains a screenshot after a successful run
- [ ] `tests/e2e/README.md` documents how to run and the headless caveat
- [ ] PR opened on branch `advisor/141-electron-e2e-playwright`

## Headless environment caveat

Electron requires a display server (X11 / Wayland on Linux; a real display on
Windows/macOS). In a headless CI environment without a virtual framebuffer (e.g.
`Xvfb`), the launch will fail with a "no display" or "GPU process" error. This
is expected and not a defect in the test setup. To run in CI:

- **Linux**: prefix with `xvfb-run --auto-servernum playwright test`
- **macOS/Windows headed runners**: no extra setup needed
- **GitHub Actions**: use `ubuntu-latest` + `xvfb-run`, or a
  `windows-latest` runner

The configuration and test files are the deliverable; the CI launch gate is
a follow-up.
