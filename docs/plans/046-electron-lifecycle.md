# Plan 046: Fix Electron lifecycle — null the window on close and drain agent runs on quit

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat c7dd24c..HEAD -- src/main/index.ts src/main/agent/runner.ts src/main/agent/runner.test.ts src/main/ipc.test.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: plans/041-ipc-characterization-tests.md (provides the harness to test the quit/window-close behavior)
- **Category**: bug
- **Planned at**: commit `c7dd24c`, 2026-06-25

## Why this matters

Two lifecycle bugs in the main process leak resources and lose events:

1. `mainWindow` is never reset to `null` on close. The `startGeneration`
   event callback uses `mainWindow?.webContents.send(...)` — after the
   window is closed, `mainWindow` is a destroyed object, not null, so the
   optional chaining doesn't protect it; events are dispatched into a
   destroyed `webContents` ("Object has been destroyed"). The
   `if (!mainWindow) return null` guards in `pickVault`/`pickDirectory`
   also never fire after the first close.
2. There is no `before-quit` / `will-quit` handler, so quitting Planfold
   while a generation is running leaves the spawned `claude` child process
   (and any of its own children) running as an orphan. The `runs` Map is
   the only handle on live children and nothing drains it on quit.

## Current state

`src/main/index.ts:24-48` — window setup with no close listener:

```ts
let mainWindow: BrowserWindow | null = null
const runs = new Map<string, AgentHandle>()
let runCounter = 0

function configPath(): string {
  return join(app.getPath('userData'), 'planfold.json')
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 760,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  if (process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}
```

`src/main/index.ts:84-86` — the agent-event send site:

```ts
;(event) => {
  mainWindow?.webContents.send(IPC.agentEvent, { runId, event })
  if (event.type === 'done' || event.type === 'error') runs.delete(runId)
}
```

`src/main/index.ts:139-149` — the entire lifecycle wiring; only `activate` and `window-all-closed`:

```ts
app.whenReady().then(() => {
  registerIpc()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
```

`src/main/agent/runner.ts:122-127` — `cancel` (used to drain runs) uses default `child.kill()`:

```ts
return {
  cancel: () => {
    settled = true
    child.kill()
  }
}
```

`src/main/agent/runner.test.ts:109-117` locks the current cancel behavior (`expect(events).toEqual([])` after cancel — no terminal event is emitted). That is acceptable for the quit path because we are tearing down anyway; do NOT change cancel's emission contract in this plan.

## Commands you will need

| Purpose   | Command             | Expected on success |
| --------- | ------------------- | ------------------- |
| Install   | `npm install`       | exit 0              |
| Typecheck | `npm run typecheck` | exit 0              |
| Tests     | `npm test`          | all pass            |

## Scope

**In scope**:

- `src/main/index.ts` — null `mainWindow` on close; add a `before-quit` handler that drains `runs`; guard the agent-event send against a missing/destroyed window.
- `src/main/ipc.test.ts` (from Plan 041) — add lifecycle characterization tests.

**Out of scope**:

- Do NOT change `cancel()`'s emission contract in `runner.ts` (the renderer-driven cancel path self-resets via `useGeneration.cancel`; that is covered by Plan 044). This plan only ensures runs are cancelled on app quit.
- Do NOT switch to a tree-kill / process-group approach in this plan (that is a follow-up; Windows `child.kill()` default is SIGTERM-equivalent and sufficient for the quit path here). If you find orphaned grandchildren in testing, NOTE it for a follow-up rather than expanding scope.
- Do NOT change the preload or renderer.

## Git workflow

- Branch: `advisor/046-electron-lifecycle`
- Commit per logical unit. Conventional messages:
  `fix(main): null window on close and drain agent runs on quit`
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Null the window reference on close

In `createWindow`, register a `closed` listener:

```ts
function createWindow(): void {
  mainWindow = new BrowserWindow({
    /* unchanged */
  })
  mainWindow.on('closed', () => {
    mainWindow = null
  })
  // unchanged loadURL / loadFile
}
```

**Verify**: `npm run typecheck` → exit 0. `npm test` → existing tests pass.

### Step 2: Guard the agent-event send against a missing/destroyed window

In the `startGeneration` handler's callback (`src/main/index.ts:84-86`), make the send a no-op when the window is gone. The robust check is `mainWindow && !mainWindow.isDestroyed()`:

```ts
;(event) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(IPC.agentEvent, { runId, event })
  }
  if (event.type === 'done' || event.type === 'error') runs.delete(runId)
}
```

(Step 1 already prevents the most common case; this adds defense for the macOS reactivate window where a destroyed reference can still exist briefly.)

**Verify**: `npm run typecheck` → exit 0. `npm test` → existing tests pass.

### Step 3: Drain active runs on quit

Add a `before-quit` handler inside the `app.whenReady().then(...)` block (after `registerIpc()` / `createWindow()`). Cancel every outstanding run:

```ts
app.on('before-quit', () => {
  for (const handle of runs.values()) handle.cancel()
  runs.clear()
})
```

Place this BEFORE the `activate`/`window-all-closed` handlers or alongside them — order among `app.on` handlers does not matter here.

**Verify**: `npm run typecheck` → exit 0. `npm test` → existing tests pass.

### Step 4: Tests in `src/main/ipc.test.ts`

(These require Plan 041's harness. If `registerIpc` was made injectable via Approach A, drive `send` through a captured callback; if Approach B with `vi.mock('electron', ...)`, extend the fake `BrowserWindow` to track `isDestroyed`/`on('closed')`.)

Add:

- **Window-close**: simulate closing the window (emit `closed` on the fake `BrowserWindow` instance or null the captured reference), then assert that a subsequent agent event from the runner does NOT call the fake `webContents.send` (and does not throw "Object has been destroyed").
- **Quit drain**: start a generation with the fake runner (model on `runner.test.ts:6-20`), so `runs` contains one handle; assert `handle.cancel` is a `vi.fn()`. Emit the app `before-quit` (call the registered handler directly via the fake `app.on` registry), then assert every `handle.cancel` was called and `runs` is empty.
- **Existing behavior preserved**: a `done`/`error` event still deletes the run from `runs` (guard against regression from Step 2's edit).

**Verify**: `npm test -- src/main/ipc.test.ts` → all pass.

### Step 5: Full verification

**Verify**:

- `npm run typecheck` → exit 0.
- `npm test` → all pass.

## Test plan

- New lifecycle cases in `src/main/ipc.test.ts` (Step 4): window-close suppresses send; before-quit cancels all runs; done/error still cleans the map.
- Existing tests remain green.

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` exits 0 including the new lifecycle tests.
- [ ] `Select-String -Path src/main/index.ts -Pattern "mainWindow.on\('closed'"` returns a match.
- [ ] `Select-String -Path src/main/index.ts -Pattern "before-quit"` returns a match.
- [ ] The agent-event send is guarded by `mainWindow && !mainWindow.isDestroyed()`.
- [ ] `docs/plans/README.md` status row updated.

## STOP conditions

Stop and report back (do not improvise) if:

- The fake `BrowserWindow` from Plan 041 cannot emulate `isDestroyed` / `closed` (report the harness shape; rescope the test to at least assert the `before-quit` drain).
- `registerIpc` is not exported/reachable (Plan 041 must land first).
- Adding `before-quit` interferes with `window-all-closed` on the test platform (report the symptom).

## Maintenance notes

- After this lands, the agent-event send is safe across window recreation (macOS reactivate) and the app no longer orphans `claude` processes on quit.
- If a future change makes the agent a long-lived pooled process (not one-shot per generation), revisit the `runs` drain — a pool needs explicit teardown, not just Map iteration.
- A tree-kill approach for cancellation (to reap grandchildren of `claude`) remains a worthwhile follow-up on Windows; not in scope here.
