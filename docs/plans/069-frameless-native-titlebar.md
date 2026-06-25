# Plan 069: Make the window frameless with native overlay controls

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 0078a14..HEAD -- src/main/index.ts src/preload/index.ts src/shared/ipc.ts src/shared/ipc.test.ts src/main/ipc.test.ts src/renderer/src/App.tsx src/renderer/src/App.test.tsx src/renderer/src/theme/global.css`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: MED
- **Depends on**: none
- **Category**: direction / dx (native window chrome)
- **Planned at**: commit `0078a14`, 2026-06-25

## Why this matters

Planfold currently ships with the stock Electron OS frame and title bar — a
generic "Windows toolbar" that makes the app feel less like a polished native
product. The maintainer wants the frame gone and a more native feel, **without**
hand-rolling min/max/close buttons.

This plan adopts the modern Electron recommendation (Electron 30+; this repo is
on **31** — see `package.json:49`): `titleBarStyle: 'hidden'` plus
`titleBarOverlay` on Windows/Linux. The OS keeps drawing and handling the real
caption buttons (close / maximize / minimize) as an **overlay on top of the web
content**, so we get native buttons, native snap layouts, native double-click-to-
maximize, and native window drag for free — no IPC for the buttons themselves,
no custom hit-testing. On macOS, `titleBarStyle: 'hidden'` keeps the native
traffic-light buttons. We add a thin draggable strip across the top of the
renderer (so the whole window is draggable outside the caption region) and sync
the overlay's colors to the app theme.

End result: no OS title bar text/toolbar, native caption buttons that match the
active theme, a clean custom chrome — and the close/maximize/minimize question is
answered by "the operating system draws and handles them."

## Current state

The relevant files (confirm against live code after the drift check):

- `src/main/index.ts` — creates the window and registers IPC. The window is
  created with **default framing** (no `frame`/`titleBarStyle` options):

  ```ts
  // src/main/index.ts:33-51
  function createWindow(): void {
    mainWindow = new BrowserWindow({
      width: 1400,
      height: 920,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false
      }
    })
    mainWindow.on('closed', () => {
      mainWindow = null
    })
    if (process.env['ELECTRON_RENDERER_URL']) {
      mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
    } else {
      mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
    }
  }
  ```

  `mainWindow` is a module-level `let mainWindow: BrowserWindow | null = null`
  (line 24). IPC handlers are registered in `registerIpc()` (line 53). `import`
  on line 1 is `import { app, BrowserWindow, ipcMain, dialog } from 'electron'`.

- `src/shared/ipc.ts` — defines the `PlanfoldApi` interface (lines 12-31) and the
  `IPC` channel constant object (lines 33-52). Channels use namespaced strings
  (`config:*`, `vault:*`, `agent:*`, `dialog:*`). Example:

  ```ts
  // src/shared/ipc.ts:33-52
  export const IPC = {
    getVault: 'config:getVault',
    pickVault: 'config:pickVault',
    // … vault:*, agent:*, dialog:* …
    deleteFolder: 'vault:deleteFolder'
  } as const
  ```

- `src/preload/index.ts` — the contextBridge. Each `PlanfoldApi` method is a
  thin `ipcRenderer.invoke(IPC.<channel>, …)` forward (lines 6-29). Pattern:

  ```ts
  // src/preload/index.ts:24-28
  listFolders: () => ipcRenderer.invoke(IPC.listFolders),
  renameFolder: (folder, newName) => ipcRenderer.invoke(IPC.renameFolder, folder, newName),
  deleteFolder: (folder) => ipcRenderer.invoke(IPC.deleteFolder, folder)
  ```

- `src/renderer/src/App.tsx` — the root component. It has **three return paths**,
  each currently a full-height root:

  1. No vault → `<div className="empty">…</div>` (line 274-282)
  2. Settings view → `<SettingsView …/>` (line 288-296)
  3. Workspace → `<div className="app">…</div>` (line 298-423)

  `useTheme()` is called unconditionally near the top: `const { theme, setTheme } = useTheme()` (line 74). All three roots rely on CSS `height: 100vh`
  (`.empty`, `.app`) or `.settings-root` (`height: 100vh`).

- `src/renderer/src/theme/global.css` — the layout CSS. Key rules:

  ```css
  /* global.css:61-65 */
  .app {
    display: flex;
    height: 100vh;
    overflow: hidden;
  }
  /* global.css:66-72 */
  .empty {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 100vh;
    color: var(--ink-soft);
  }
  /* global.css:1235-1240 */
  .settings-root {
    display: flex;
    flex-direction: column;
    height: 100vh;
    background: var(--paper);
  }
  ```

  Theme tokens we must match in the main process (main can't read CSS vars).
  Verified values:

  | token        | light (global.css:4-6) | dark (global.css:1085-1087) |
  | ------------ | ---------------------- | -------------------------- |
  | `--paper`    | `#fcfbf9`              | `#1a1714`                  |
  | `--ink-soft` | `#6b655c`              | `#9b9389`                  |

- `src/renderer/src/theme/useTheme.ts` — the shared theme store. `useTheme()`
  returns `{ theme: 'light' | 'dark', setTheme }` (line 48-55). `theme` is the
  right value to drive the overlay sync effect.

### Repo conventions (match these)

- **Path aliases**: `@shared` → `src/shared`, `@ui` → `src/renderer/src/ui`
  (see `electron.vite.config.ts`). Components under `src/renderer/src/components/`.
- **Tests are co-located** as `*.test.ts(x)`. Renderer `.tsx` tests use jsdom +
  `@testing-library/react`. See `App.test.tsx` for the `installApi()` pattern and
  `src/shared/ipc.test.ts` for the IPC channel contract test.
- **Commit style**: conventional prefixes (`feat:`, `fix:`, `chore:`, `test:`,
  `docs:`, `style:`) — see `git log --oneline`.
- **Package manager is npm** (there is a `package-lock.json`; never pnpm).

## Commands you will need

| Purpose   | Command              | Expected on success |
| --------- | -------------------- | ------------------- |
| Typecheck | `npm run typecheck`  | exit 0, no errors   |
| Tests     | `npm test`           | all pass            |
| Build     | `npm run build`      | exit 0              |
| Dev run   | `npm run dev`        | window opens        |

Run from the repo root `E:\development\projects\planfold`.

## Scope

**In scope** (the only files you should modify):

- `src/main/index.ts` — BrowserWindow options + new `window:setControlsTheme` handler
- `src/shared/ipc.ts` — add `PlanfoldApi.setWindowControlsTheme` + `IPC.setWindowControlsTheme`
- `src/shared/ipc.test.ts` — update the channel contract test (new method + `window:` namespace)
- `src/preload/index.ts` — bridge the new method
- `src/renderer/src/components/TitleBar.tsx` — **new** draggable strip component
- `src/renderer/src/components/TitleBar.test.tsx` — **new** test
- `src/renderer/src/App.tsx` — wrap all three returns in a `.shell` with `<TitleBar/>`; add the theme→overlay effect
- `src/renderer/src/App.test.tsx` — add `setWindowControlsTheme` to `installApi()`
- `src/renderer/src/theme/global.css` — add `.shell` + `.titlebar`; switch `.app` / `.empty` / `.settings-root` from `100vh` to fill the shell
- `src/main/ipc.test.ts` — add `setTitleBarOverlay` to `FakeBrowserWindow` + a test for the new handler

**Out of scope** (do NOT touch, even though they look related):

- **Custom caption buttons.** This plan deliberately uses the native overlay.
  Do not add min/max/close `<button>`s to the renderer.
- **macOS `trafficLightPosition` tuning** — the default traffic-light placement
  on `titleBarStyle: 'hidden'` is acceptable for v1.
- **Reading the persisted theme in main** to set the initial overlay color before
  first paint. (The theme lives in `localStorage`, which is renderer-only.) The
  renderer corrects the overlay on mount; a brief flash on cold-start dark mode is
  accepted. See "Maintenance notes" for the optional hardening.
- Any change to `WorkspaceHeader.tsx`, `Composer.tsx`, `SettingsView.tsx`
  internals, plan blocks, the agent runner, or vault code.
- `electron.vite.config.ts`, `vitest.config.ts`, `package.json`.
- The `index.html` inline theme script — leave as-is.

## Git workflow

Per `CLAUDE.md`: when executing a plan, create a worktree and a branch, then
open a PR.

- Branch: `advisor/069-frameless-titlebar`
- Commit per step or logical unit. Conventional messages, e.g.:
  - `feat(window): hide native frame and enable title bar overlay`
  - `feat(ipc): add window:setControlsTheme handler + preload bridge`
  - `feat(ui): add draggable TitleBar strip and wrap app shell`
  - `test(window): cover titlebar overlay theme sync`
- Open a PR when the done criteria pass.

## Steps

### Step 1: Configure the frameless window in main

Edit `src/main/index.ts`. In `createWindow()` (currently lines 33-42), add
`titleBarStyle` and a platform-conditional `titleBarOverlay` to the
`BrowserWindow` options. Replace the `new BrowserWindow({ … })` call's option
object so it reads:

```ts
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 920,
    titleBarStyle: 'hidden',
    ...(process.platform === 'win32' || process.platform === 'linux'
      ? {
          titleBarOverlay: {
            color: '#fcfbf9',
            symbolColor: '#6b655c',
            height: 32
          }
        }
      : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })
```

Notes:
- `titleBarStyle: 'hidden'` applies on all platforms: macOS keeps native traffic
  lights, Windows/Linux hide the title bar.
- `titleBarOverlay` is Windows/Linux only; on macOS Electron ignores it, but we
  gate it by platform anyway to be explicit. The initial light-theme colors are
  corrected by the renderer on mount (Step 6).
- `height: 32` matches the renderer strip height set in Step 7, so the OS caption
  buttons vertically center in our strip.

**Verify**: `npm run typecheck` → exit 0.

### Step 2: Add the IPC channel + API method (shared contract)

Edit `src/shared/ipc.ts`.

1. Add to the `PlanfoldApi` interface (after `deleteFolder` at line 30):

   ```ts
   setWindowControlsTheme(theme: 'light' | 'dark'): Promise<void>
   ```

2. Add to the `IPC` constant object (after `deleteFolder: 'vault:deleteFolder'`
   at line 51):

   ```ts
   setWindowControlsTheme: 'window:setControlsTheme'
   ```

**Verify**: `npm run typecheck` → exit 0 (will likely show preload/index.ts and
App.tsx errors about the missing method — that's expected; the next steps fix
them).

### Step 3: Bridge the new method in preload

Edit `src/preload/index.ts`. Add to the `api` object (after the `deleteFolder`
line, line 28):

```ts
  setWindowControlsTheme: (theme) => ipcRenderer.invoke(IPC.setWindowControlsTheme, theme)
```

**Verify**: `npm run typecheck` → exit 0.

### Step 4: Register the handler in main + update its characterization test

#### 4a. Register the handler

Edit `src/main/index.ts`. Inside `registerIpc()` (the function starting line 53),
add a handler that maps the theme to the overlay colors and applies it to the
current window. Add it near the other simple handlers (e.g. after the
`IPC.listFolders` handler, ~line 143):

```ts
  ipcMain.handle(
    IPC.setWindowControlsTheme,
    async (_event, theme: 'light' | 'dark') => {
      if (!mainWindow || mainWindow.isDestroyed()) return
      const colors =
        theme === 'dark'
          ? { color: '#1a1714', symbolColor: '#9b9389' }
          : { color: '#fcfbf9', symbolColor: '#6b655c' }
      mainWindow.setTitleBarOverlay(colors)
    }
  )
```

Notes:
- `setTitleBarOverlay` is a no-op on macOS; calling it unconditionally is safe.
- The destroyed/null guard mirrors the existing send-guard pattern (index.ts:88).

#### 4b. Update `src/main/ipc.test.ts`

The characterization test mocks `electron` with a `FakeBrowserWindow` (lines
44-69) that lacks `setTitleBarOverlay`. Add the method to the class so the new
handler doesn't throw when tested. In the `FakeBrowserWindow` class body, add
alongside the other `vi.fn()` members (e.g. after `isDestroyed`, line 64-66):

```ts
  setTitleBarOverlay = vi.fn()
```

Then add a new `describe` block at the end of the file (after the Lifecycle
block, ~line 517) characterizing the new handler. Use the existing `invoke()`
helper and `browserWindowInstances`:

```ts
describe('IPC.setWindowControlsTheme', () => {
  it('applies dark overlay colors to the active window', async () => {
    const win = browserWindowInstances[0]
    win.setTitleBarOverlay.mockClear()
    await invoke('window:setControlsTheme', 'dark')
    expect(win.setTitleBarOverlay).toHaveBeenCalledWith({
      color: '#1a1714',
      symbolColor: '#9b9389'
    })
  })

  it('applies light overlay colors to the active window', async () => {
    const win = browserWindowInstances[0]
    win.setTitleBarOverlay.mockClear()
    await invoke('window:setControlsTheme', 'light')
    expect(win.setTitleBarOverlay).toHaveBeenCalledWith({
      color: '#fcfbf9',
      symbolColor: '#6b655c'
    })
  })
})
```

> If the `win` reference is null/undefined at test time, the module's
> `app.whenReady().then(createWindow)` may not have run during import — the
> existing lifecycle tests already rely on `browserWindowInstances[0]` existing
> (see `ipc.test.ts:437`), so it is populated. If `browserWindowInstances[0]` is
> somehow a *different* instance than the one the handler closes over
> (`mainWindow`), treat that as a STOP condition and report — do not rewire the
> handler to use a captured local instead of the module-level `mainWindow`.

**Verify**: `npm test -- src/main/ipc.test.ts` → the two new tests pass and
nothing in that file regresses.

### Step 5: Create the TitleBar component

Create `src/renderer/src/components/TitleBar.tsx`:

```tsx
export function TitleBar(): JSX.Element {
  return <div className="titlebar" role="separator" aria-label="Window drag region" />
}
```

Notes:
- It is a deliberately **empty** draggable strip. App identity ("● Planfold")
  already lives in the rail's `.brand`, so we do not duplicate a wordmark here.
  The OS caption buttons (Win/Linux overlay, macOS traffic lights) render on top
  at the corners and are handled natively; the empty strip gives the user a drag
  surface across the full window width.
- The drag behavior comes from the `.titlebar` CSS class (`-webkit-app-region: drag`, added in Step 7), not from inline style, so the test can assert on the class.

Create `src/renderer/src/components/TitleBar.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { TitleBar } from './TitleBar'

describe('TitleBar', () => {
  it('renders the draggable strip with an accessible label', () => {
    render(<TitleBar />)
    const bar = screen.getByRole('separator', { name: 'Window drag region' })
    expect(bar).toHaveClass('titlebar')
  })
})
```

(Use `@testing-library/jest-dom` matchers — already configured; see
`Button.test.tsx` / `vitest.config.ts`.)

**Verify**: `npm test -- src/renderer/src/components/TitleBar.test.tsx` → passes.

### Step 6: Wrap the app shell + add the theme→overlay effect

Edit `src/renderer/src/App.tsx`.

1. Add the import near the other component imports (after the `WorkspaceHeader`
   import, line 8):

   ```tsx
   import { TitleBar } from './components/TitleBar'
   ```

2. Add an effect that syncs the overlay colors whenever the theme changes. Place
   it after `const { theme, setTheme } = useTheme()` (line 74) and the existing
   effects — anywhere in the top-level of `App` is fine, e.g. right after the
   `gen = useGeneration()` line (~line 73):

   ```tsx
   useEffect(() => {
     window.planfold.setWindowControlsTheme(theme)
   }, [theme])
   ```

   (`useEffect` is already imported on line 1.)

3. Wrap each of the three return paths so the `<TitleBar/>` always renders above
   the body. Introduce a `.shell` wrapper:

   - **No-vault path** (lines 274-282) — change from:

     ```tsx
       return (
         <div className="empty">
           <Button variant="ghost" onClick={pickVault}>
             Choose a vault folder…
           </Button>
         </div>
       )
     ```

     to:

     ```tsx
       return (
         <div className="shell">
           <TitleBar />
           <div className="empty">
             <Button variant="ghost" onClick={pickVault}>
               Choose a vault folder…
             </Button>
           </div>
         </div>
       )
     ```

   - **Settings path** (lines 288-296) — wrap the returned `<SettingsView …/>`
     the same way:

     ```tsx
       return (
         <div className="shell">
           <TitleBar />
           <SettingsView
             vaultDir={vaultDir}
             onChangeVault={pickVault}
             onBack={() => setView('workspace')}
           />
         </div>
       )
     ```

   - **Workspace path** (lines 298-423) — wrap the existing `<div className="app">…</div>`
     so the return becomes:

     ```tsx
       return (
         <div className="shell">
           <TitleBar />
           <div className="app">
         {/* …existing aside.rail / .rail-resizer / main.stage, unchanged… */}
           </div>
         </div>
       )
     ```

     Only the two wrapper lines (`<div className="shell">`, `<TitleBar />`, and
     the matching closing `</div>`) are added — do **not** modify any child of
     `.app`.

**Verify**: `npm run typecheck` → exit 0.

### Step 7: Update `App.test.tsx` for the new API method

Edit `src/renderer/src/App.test.tsx`. The `installApi()` helper (lines 41-74)
builds the `PlanfoldApi` object; it must now include `setWindowControlsTheme` or
the new effect throws on undefined. Add it to the `api` object (e.g. after
`deleteFolder` at line 69):

```ts
    setWindowControlsTheme: vi.fn().mockResolvedValue(undefined),
```

Optionally add a focused assertion in the existing "opens the Settings page…"
test (or a new test) that it is called on mount, e.g.:

```ts
  it('syncs window control theme on mount', async () => {
    const api = installApi()
    render(<App />)
    await screen.findByPlaceholderText(/Describe the task/)
    expect(api.setWindowControlsTheme).toHaveBeenCalled()
  })
```

**Verify**: `npm test -- src/renderer/src/App.test.tsx` → all pass.

### Step 8: Add the shell + titlebar CSS

Edit `src/renderer/src/theme/global.css`.

1. Add the new shell + titlebar rules. Place them just before the existing
   `.app` rule (line 61), since `.shell` is the new outer container:

   ```css
   .shell {
     display: flex;
     flex-direction: column;
     height: 100vh;
     overflow: hidden;
   }
   .titlebar {
     flex: 0 0 32px;
     width: 100%;
     -webkit-app-region: drag;
     app-region: drag;
     background: var(--paper);
     border-bottom: 1px solid var(--line);
   }
   ```

   Notes:
   - `-webkit-app-region: drag` makes the strip a native drag handle. The
     standard `app-region` is included for forward-compat.
   - `background: var(--paper)` makes the strip match the app surface under the
     transparent OS caption buttons (Win/Linux overlay uses `color` for the
     button background, but the strip paints the area around them).
   - `border-bottom` gives a clean separation from the body (matches the rail's
     border-right visual weight, `--line`).

2. Change the three roots so they fill the shell instead of using `100vh`:

   - `.app` (line 61-65): change `height: 100vh;` → `flex: 1; min-height: 0;`
     (keep `display: flex; overflow: hidden;`).
   - `.empty` (line 66-72): change `min-height: 100vh;` → `flex: 1; min-height: 0;`
   - `.settings-root` (line 1235-1240): change `height: 100vh;` → `flex: 1; min-height: 0;`

**Verify**: `npm run typecheck` → exit 0. `npm test` → all pass.

### Step 9: Update the shared IPC channel-contract test

Edit `src/shared/ipc.test.ts`. The contract test enforces three things this plan
changes — failing to update it will break the suite.

1. Add the new method to `EXPECTED_API_METHODS` (after `deleteFolder`, line 41):

   ```ts
     'setWindowControlsTheme'
   ```

2. Add the new channel key to the "expected set of channel keys" assertion
   (after `expect(keys).toContain('deleteFolder')`, line 73):

   ```ts
     expect(keys).toContain('setWindowControlsTheme')
   ```

3. Add `'window:'` to the valid namespace prefixes (line 113), since our channel
   is `window:setControlsTheme`:

   ```ts
     const validPrefixes = ['config:', 'vault:', 'agent:', 'dialog:', 'window:']
   ```

   (Without this, the "IPC channel namespaces follow the established naming
   patterns" test at line 111-118 fails. The count test at line 105-109 derives
   dynamically from `IPC`, so it stays in sync automatically.)

**Verify**: `npm test -- src/shared/ipc.test.ts` → all pass.

### Step 10: Final verification + visual confirmation

```bash
npm run typecheck
npm test
npm run build
```

All three must exit 0.

Then `npm run dev` and confirm on the running window:

1. The OS title-bar text/toolbar is gone on every view (vault picker, workspace,
   settings).
2. Windows/Linux: native close / maximize / minimize caption buttons appear at
   the top-right and are fully functional; maximize reflects state; double-click
   the strip toggles maximize; Aero/Snap layouts (Win+Arrow, snap zones) work.
3. macOS: native traffic-light buttons appear at the top-left and work.
4. Dragging the top strip moves the window.
5. Toggle the theme (rail theme button or Settings → Appearance): the caption
   buttons' background/symbol color on Windows/Linux updates to match.
6. No layout regression: the rail resizer still works, the Composer still pins
   to the bottom, the WorkspaceHeader still sits at the top of the stage below
   the new strip.
7. The vault-picker (`.empty`) and Settings views still fill the window below the
   strip.

## Test plan

- **New**: `src/renderer/src/components/TitleBar.test.tsx` — asserts the strip
  renders with `className="titlebar"` and an accessible name. Pattern model:
  `Button.test.tsx`.
- **New characterization**: `src/main/ipc.test.ts` `IPC.setWindowControlsTheme`
  block — asserts `setTitleBarOverlay` receives dark vs. light color maps.
- **Updated**: `src/shared/ipc.test.ts` — new method in `EXPECTED_API_METHODS`,
  new channel key, `'window:'` in `validPrefixes`.
- **Updated**: `src/renderer/src/App.test.tsx` — `installApi()` adds
  `setWindowControlsTheme`; optional mount-call assertion.
- **Regression**: `npm test` (full suite) — all green. The renderer DOM now
  contains a `.titlebar` div above `.app`/`.empty`/`.settings-root`; none of the
  existing tests query by container/tagName in a way this breaks (they use role
  / placeholder / label queries — confirmed in `App.test.tsx`). If any test
  breaks due to the extra wrapper, fix the assertion to be role/label-based
  rather than reverting the shell.

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0
- [ ] `npm test` exits 0; new tests for `TitleBar` and the `setControlsTheme`
      handler exist and pass
- [ ] `npm run build` exits 0
- [ ] `src/main/index.ts` creates the `BrowserWindow` with `titleBarStyle: 'hidden'` and a platform-gated `titleBarOverlay`
- [ ] `src/shared/ipc.test.ts` includes `'window:'` in `validPrefixes` and the new method/key in the contract assertions
- [ ] All three App return paths render `<TitleBar/>` inside a `.shell` wrapper
- [ ] No files outside the in-scope list are modified (`git status`)
- [ ] `docs/plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- The drift check shows an in-scope file changed since `0078a14` and the
  "Current state" excerpts no longer match the live code.
- `new BrowserWindow({ titleBarStyle: 'hidden', titleBarOverlay: {…} })` produces
  a TypeScript error against the installed `@types/electron` / Electron 31 (e.g.
  a rejected `titleBarOverlay` shape) — report the exact error; do not loosen
  types or cast to `any` silently.
- `browserWindowInstances[0]` in `src/main/ipc.test.ts` is not the same instance
  the new handler closes over (i.e. `mainWindow`), so the `setTitleBarOverlay`
  assertion can't observe the call — report rather than rewiring `mainWindow`.
- A step's verification fails twice after a reasonable fix attempt.
- The change appears to require touching an out-of-scope file.
- On the dev run, native caption buttons are missing or non-functional on the
  target platform (Windows) — this is the core deliverable; if the overlay
  doesn't render, STOP and report (likely a platform/Electron-version issue to
  triage, not something to paper over with custom buttons, which is explicitly
  out of scope).

## Maintenance notes

- **Overlay colors are hardcoded in two places** that must stay in sync with the
  theme tokens: the initial values in `createWindow()` (`src/main/index.ts`) and
  the map in the `setWindowControlsTheme` handler. Both read the literal hex from
  `global.css` (`--paper`, `--ink-soft` for light and dark). If those tokens ever
  change, update both. (The `@theme inline` work in plan 061 only affects
  Tailwind's mirror of these vars; the main-process literals are separate.)
- **Cold-start dark-mode flash**: the window opens with light overlay colors
  until React mounts and the `useEffect` fires. If this becomes visible, the
  hardening is to persist the chosen theme to a main-readable file (e.g. extend
  `src/main/config.ts`'s `planfold.json` with a `theme` field written by the
  renderer) and read it in `createWindow()` before first paint. Out of scope here.
- **No custom caption buttons by design.** If a future design wants themed
  custom buttons instead of the OS overlay, that is a different plan: switch to
  `frame: false` (or drop the overlay), render buttons in `TitleBar`, add IPC for
  `window:minimize` / `window:maximizeToggle` / `window:close`, and implement
  drag via the same `-webkit-app-region: drag` (still needed). The current
  `TitleBar` component is the natural place for those buttons.
- **TitleBar content**: today it is intentionally empty. If a wordmark, search
  field, or tabs are added later, mark those interactive elements
  `-webkit-app-region: no-drag` (and position them clear of the caption overlay
  using `env(titlebar-area-x)` / `env(titlebar-area-width)` on Win/Linux, and a
  ~78px left padding on macOS to clear the traffic lights).
- **Reviewer focus**: (1) the `titleBarOverlay` platform gate; (2) the destroyed/
  null guard in the handler; (3) that all three App return paths wrap correctly
  and no `.app` child was perturbed; (4) the `validPrefixes` test update; (5) the
  `100vh → flex:1; min-height:0` changes on the three roots (a missed one causes
  a 100vh body to overflow under the strip).
