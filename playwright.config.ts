import { defineConfig } from '@playwright/test'

/**
 * Playwright configuration for Electron E2E tests.
 *
 * These tests launch the *built* Electron app (out/main/index.js).
 * Run `pnpm build` before `pnpm test:e2e`, or use `pnpm test:e2e` which
 * includes a `pretest:e2e` build step.
 *
 * No browser download is needed — Electron ships its own Chromium.
 * Do NOT run `playwright install` as part of setup.
 */
export default defineConfig({
  testDir: 'tests/e2e',

  /** Maximum time per test (including app launch). */
  timeout: 30_000,

  /** Retry once on CI to handle flaky GPU / display init. */
  retries: process.env.CI ? 1 : 0,

  /** Workers: 1 — Electron tests must run sequentially (single display). */
  workers: 1,

  /** Where to write test artifacts (screenshots, traces, videos). */
  outputDir: 'test-results',

  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }]
  ],

  use: {
    /** Capture a screenshot on every test (pass or fail). */
    screenshot: 'on',

    /** Record a trace on the first retry so failures are replayable. */
    trace: 'on-first-retry'
  }
})
