import path from 'path'
import { createRequire } from 'module'
import { fileURLToPath } from 'url'
import { _electron as electron } from 'playwright'
import type { ElectronApplication, Page } from 'playwright'
import { launchEnv } from './support/launch-env'

// ESM-compatible __dirname equivalent.
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Resolve the Electron executable from the local node_modules.
// Using createRequire so we can require() a CJS module path from ESM.
const require = createRequire(import.meta.url)
const electronPath = require('electron') as string

/** Absolute path to the built main-process entry point. */
const MAIN_ENTRY = path.resolve(__dirname, '../../out/main/index.js')

export interface LaunchedApp {
  app: ElectronApplication
  window: Page
}

/**
 * Launch the built Planfold Electron app and return the app handle and the
 * first `BrowserWindow` as a Playwright `Page`.
 *
 * Prerequisites:
 *   - The app must be built first: `pnpm build` (or `pnpm test:e2e` which
 *     runs the `pretest:e2e` build step automatically).
 *
 * Headless caveat:
 *   On Linux without a virtual framebuffer Electron will fail to open a
 *   display. Run with `xvfb-run` or on a headed runner (see tests/e2e/README.md).
 */
export async function launchApp(): Promise<LaunchedApp> {
  const app = await electron.launch({
    // Point Playwright at the local Electron binary so it uses the exact
    // version the project depends on (Electron 31).
    executablePath: electronPath,
    args: [MAIN_ENTRY],
    // Strip ELECTRON_RUN_AS_NODE so Electron boots as a GUI app (see
    // support/launch-env.ts).
    env: launchEnv()
  })

  const window = await app.firstWindow()

  // Give the renderer time to load its initial HTML.
  await window.waitForLoadState('domcontentloaded')

  return { app, window }
}
