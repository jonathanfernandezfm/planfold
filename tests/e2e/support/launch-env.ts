/**
 * launch-env.ts — build the environment for launching the Electron app under
 * Playwright.
 *
 * ## Why this exists
 *
 * Electron-based terminals (VS Code, Cursor, the Claude Code desktop app, etc.)
 * export `ELECTRON_RUN_AS_NODE=1` so that invoking the bundled `electron`
 * binary behaves like a plain Node.js runtime. When that variable leaks into a
 * Playwright `_electron.launch`, `electron.exe` parses its launch arguments
 * through Node's CLI parser and rejects every Chromium switch — including the
 * `--remote-debugging-port=0` that Playwright injects to open its CDP
 * connection — with `bad option: --remote-debugging-port=0`. The app never
 * opens a window and the launch fails with "Process failed to launch!".
 *
 * Stripping `ELECTRON_RUN_AS_NODE` lets Electron boot as a normal GUI app, so
 * the E2E suite runs correctly regardless of which terminal it is started from.
 */
export function launchEnv(
  extra: Record<string, string | undefined> = {}
): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = { ...process.env, ...extra }
  delete env.ELECTRON_RUN_AS_NODE
  return env
}
