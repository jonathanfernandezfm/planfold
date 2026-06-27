# Plan 175: Cancel in-flight agent runs when all windows close (macOS lifecycle gap)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, do NOT edit `plans/README.md` — your
> reviewer maintains the index.
>
> **Drift check (run first)**: `git diff --stat e25bc94..HEAD -- src/main/index.ts`
> If the file changed since this plan was written, compare the "Current state"
> excerpt against the live code before proceeding; on a mismatch, treat it as a
> STOP condition.

## Why this matters

Plan 046 wired an agent-run drain to `before-quit` and a null-window guard on
`agent-event` sends. But on macOS, `before-quit` does NOT fire when the user
closes the last window — the app stays alive (`window-all-closed` returns early
on darwin so the dock keeps it resident). So on macOS, closing the window while
a generation is running leaves the CLI/API run continuing to completion in the
background (spending tokens, holding a subprocess). If the user reopens the
window, the orphaned run's `onEvent` closure starts sending events to the new
`mainWindow` under a `runId` the fresh renderer never registered — confusing
and leaky. This plan cancels in-flight runs on `window-all-closed`, while
preserving the macOS "keep app resident in the dock" behavior.

## Current state

`src/main/index.ts:254-268`:

```ts
app.whenReady().then(() => {
  registerIpc()
  createWindow()
  app.on('before-quit', () => {
    for (const handle of runs.values()) handle.cancel()
    runs.clear()
  })
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
```

`runs` (the `Map<string, AgentHandle>` at `index.ts:39`) is only drained by
`before-quit` and the terminal-event handler inside `startGeneration`
(`index.ts:145`). On macOS window-close, neither fires, so the map — and the
live subprocesses/API loops behind each handle — persist.

The `cancel()` on each handle is idempotent (see `runner.ts`'s cancel and the
API backends' `cancel` — they gate on a `cancelled` flag and abort an
`AbortController`).

**Repo conventions** (match these):
- The drain pattern (loop `runs.values()`, call `cancel()`, then `runs.clear()`)
  is already established in `before-quit` — reuse it verbatim (extract a helper
  to avoid duplication).
- Tests for lifecycle live in `src/main/ipc.test.ts` and exercise `registerIpc`
  + the `runs` map with stub backends. There is no existing test for
  `window-all-closed` (the App lifecycle is partially mocked); the test for
  this plan asserts the helper drains `runs`, not that Electron actually fires
  the event.

## Commands you will need

| Purpose   | Command                                   | Expected on success |
|-----------|-------------------------------------------|---------------------|
| Install   | `pnpm install`                            | exit 0              |
| Typecheck | `pnpm typecheck`                          | exit 0, no errors   |
| Tests     | `pnpm test -- src/main/ipc`               | all pass            |
| Lint      | `pnpm lint`                               | exit 0              |

## Scope

**In scope** (the only files you should modify):
- `src/main/index.ts`
- `src/main/ipc.test.ts` (only if a test is added — see Step 3)

**Out of scope** (do NOT touch):
- The backend `cancel()` implementations — they are already idempotent.
- `before-quit` semantics on non-darwin (unchanged — those platforms still
  `app.quit()`, which fires `before-quit`).
- The renderer — it self-resets its generation state when its own runId gets
  no events; this plan only cleans up the main-side orphans.
- `src/main/agent/*` — no change.

## Git workflow

- Branch (already checked out): `advisor/175-macos-window-close-drain-runs`
- Commit per logical unit; conventional commit messages.
- Do NOT push or open a PR — the reviewer does that.

## Steps

### Step 1: Extract a `drainRuns` helper

At module scope in `src/main/index.ts` (near `runs`/`runCounter`), add:

```ts
/** Cancel every in-flight agent run and clear the registry. */
export function drainRuns(): void {
  for (const handle of runs.values()) handle.cancel()
  runs.clear()
}
```

Export it so the lifecycle test can call it directly (the existing
`before-quit` test already imports from this module).

**Verify**: `pnpm typecheck` → exit 0.

### Step 2: Use the helper in both lifecycle spots; cancel runs on window-all-closed

- Replace the `before-quit` body (`index.ts:257-260`) with `drainRuns()`.
- Update `window-all-closed` (`index.ts:266-268`) so that on darwin it cancels
  in-flight runs WITHOUT quitting (preserving dock-resident behavior):

```ts
app.on('window-all-closed', () => {
  drainRuns()
  if (process.platform !== 'darwin') app.quit()
})
```

Rationale: cancelling on every platform's `window-all-closed` is safe — on
non-darwin the app quits immediately after anyway, and any in-flight run is
already being drained by `before-quit`; calling `cancel()` twice is idempotent.
On darwin it's the new fix. There is no scenario where the user closes all
windows and expects a background generation to keep running.

**Verify**: `pnpm typecheck` → exit 0.

### Step 3: Test — `drainRuns` cancels and clears

In `src/main/ipc.test.ts`, add a test (model on the existing `runs`-map tests;
they register a stub backend whose `cancel` is a spy):

- Register a stub backend (or reuse the test's existing stub-backend harness)
  whose `start` returns a handle with a `cancel` spy (e.g.
  `cancel: vi.fn()`).
- Drive `startGeneration` (or push directly into the exported `runs` map if the
  test already does that) so `runs.size` is ≥ 1.
- Call `drainRuns()`.
- Assert the stub's `cancel` was called once AND `runs.size === 0`.
- Assert a second `drainRuns()` is a no-op (no throw, `runs` still empty).

If the existing test harness does NOT expose a way to register a stub backend
for this assertion, then instead assert at the unit level: construct a fake
`runs`-shaped map with a `{ cancel: vi.fn() }` handle, temporarily rebind the
imported `runs` (only if the test infra supports it), OR — simplest and
preferred — refactor `drainRuns` to take the map as an optional parameter so it
is directly unit-testable:

```ts
export function drainRuns(registry: Map<string, AgentHandle> = runs): void {
  for (const handle of registry.values()) handle.cancel()
  registry.clear()
}
```

Then the test builds a `new Map([['run-1', { cancel: vi.fn() }]])`, calls
`drainRuns(map)`, and asserts. The lifecycle call sites pass no argument
(defaulting to the module `runs`). Prefer this approach if direct registration
is awkward.

**Verify**: `pnpm test -- src/main/ipc` → all pass, including the new test.

### Step 4: Final verification

**Verify**:
- `pnpm typecheck` → exit 0
- `pnpm lint` → exit 0
- `pnpm test` → all pass (full suite).

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `pnpm typecheck` exits 0
- [ ] `pnpm test` exits 0; a test for `drainRuns` exists and passes
- [ ] `grep -n "drainRuns()" src/main/index.ts` returns at least TWO matches
      (the `before-quit` handler and the `window-all-closed` handler)
- [ ] The `window-all-closed` handler still calls `app.quit()` only on
      non-darwin (`grep -n "process.platform !== 'darwin'" src/main/index.ts`
      returns the preserved condition)
- [ ] No files outside the in-scope list are modified (`git status`)

## STOP conditions

Stop and report back (do not improvise) if:

- The `index.ts` lifecycle excerpt doesn't match (someone already changed
  `window-all-closed` or `before-quit`).
- The existing `before-quit` drain test in `ipc.test.ts` asserts the inline
  `for ... runs.clear()` shape (rather than the behavior) and would break on
  the helper extraction — if so, update that test to assert behavior (cancel
  called + map cleared), but STOP if the test asserts something more specific
  you can't satisfy.
- A backend's `cancel()` is NOT idempotent (double-call throws) — in that case,
  guard `window-all-closed` so darwin-only calls `drainRuns()` before `quit`,
  and report the non-idempotent backend as a separate bug. (Today all backends
  gate on a `cancelled` flag, so this should not happen.)

## Maintenance notes

- This plan deliberately does NOT add a "quiescence grace period" before
  cancel — closing the window cancels immediately, matching `before-quit`.
- If a future plan adds a "minimize to tray / background generation" feature,
  the `window-all-closed` → `drainRuns()` call becomes the contention point:
  that feature would need to suppress the drain for opted-in runs.
- `drainRuns(map)` taking the registry as a parameter is intentional for
  testability — keep it that way; do not "simplify" by closing over `runs`
  inside the lifecycle handlers.
