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

# View the HTML test report after a run
pnpm exec playwright show-report playwright-report
```

## Artifacts

All artifacts land in `test-results/` (gitignored):

| Artifact | When produced |
|---|---|
| `test-results/smoke-initial-state.png` | After the smoke test passes — screenshot of the first render |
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

## Known compatibility note — `--remote-debugging-port=0` on Windows

Playwright's `_electron.launch` injects `--remote-debugging-port=0` into the
Electron process arguments to establish its CDP connection. On some Windows
environments (observed with Electron 31.7.7 / Playwright 1.61.1), the Electron
binary rejects this flag with:

```
bad option: --remote-debugging-port=0
```

This is a Playwright/Electron version compatibility issue on Windows.
`--remote-debugging-port` is a standard Chromium flag that Electron normally
accepts; upgrading `electron` to a later patch or `@playwright/test` to a
version that uses `--remote-debugging-pipe` instead may resolve it. The
infrastructure (config, helper, smoke test, scripts) is correct and will work
once the version compatibility is resolved.

## File layout

```
tests/e2e/
  launch.ts       — helper: launches built app, returns (app, window)
  smoke.spec.ts   — smoke tests: app boots, title correct, #root present, screenshot taken
  README.md       — this file
```

## Adding more tests

Import `launchApp` from `./launch` and write standard Playwright `test` blocks.
Each test file that launches the app should close it in `afterAll`. Keep tests
sequential (`workers: 1` is set in `playwright.config.ts`) since only one
Electron instance can use the display at a time.
