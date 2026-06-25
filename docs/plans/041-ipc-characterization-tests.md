# Plan 041: Add characterization tests for the main↔renderer IPC seam

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat c7dd24c..HEAD -- src/main/index.ts src/preload/index.ts src/shared/ipc.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: LOW
- **Depends on**: none (but should land before 042, 046, and any Electron bump)
- **Category**: tests
- **Planned at**: commit `c7dd24c`, 2026-06-25

## Why this matters

`src/main/index.ts` registers 17 `ipcMain.handle` handlers and is the app's
security/correctness boundary (path-traversal guards, agent-run lifecycle,
channel-name contract shared with the preload bridge). It has **zero** test
coverage today — no test imports `preload`, `ipcMain`, or `registerIpc`, and
`App.test.tsx` stubs the whole `window.planfold` API. This plan establishes
a characterization baseline so the security guards (Plan 042), the Electron
lifecycle fixes (Plan 046), and a future Electron major bump can land safely.
Per the audit rubric this is the prerequisite that floats above dependent
findings.

## Current state

- `src/main/index.ts:50-137` — `registerIpc()` wires every handler inline against module-level `ipcMain`. It is NOT exported, so it cannot be tested without refactor or without faking Electron's `ipcMain`/`ipcRenderer`.
- `src/shared/ipc.ts:33-52` — the `IPC` constant holds the channel-name strings that MUST match between main and preload; nothing asserts they do.
- `src/preload/index.ts:6-31` — bridges every `ipcRenderer.invoke(IPC.*)` to `window.planfold.*`.
- `src/main/vault.ts` — real filesystem functions (`listPlans`, `readPlan`, `writePlan`, `assertInsideVault`, etc.), already unit-tested in `vault.test.ts`.
- `vitest.config.ts` — Vitest 2.x, `globals: true`, jsdom for `*.tsx`, Node env for `*.ts`.
- Test files are co-located as `*.test.ts(x)` next to source. `src/main/vault.test.ts` and `src/main/agent/runner.test.ts` are the structural patterns to model after.

The IPC handlers fall into three groups:

1. **Vault/config** (no Electron deps beyond `ipcMain`): `getVault`, `listPlans`, `readPlan`, `writePlan`, `savePlan`, `createPlan`, `movePlan`, `renamePlan`, `deletePlan`, `createFolder`, `listFolders`, `renameFolder`, `deleteFolder`.
2. **Dialog** (uses `dialog` + `mainWindow`): `pickVault`, `pickDirectory`.
3. **Agent** (uses `runs` Map + spawns child): `startGeneration`, `cancelGeneration`, `agentEvent`.

## Commands you will need

| Purpose   | Command                            | Expected on success |
| --------- | ---------------------------------- | ------------------- |
| Install   | `npm install`                      | exit 0              |
| Typecheck | `npm run typecheck`                | exit 0              |
| Tests     | `npm test`                         | all pass            |
| One suite | `npm test -- src/main/ipc.test.ts` | passes              |

## Scope

**In scope**:

- `src/main/index.ts` — ONLY to export `registerIpc` (and the `runs` map accessor if needed) for testability. No behavior change.
- `src/main/ipc.test.ts` (create) — characterization tests.
- `src/shared/ipc.test.ts` (create) — contract test that preload API surface matches the `IPC` channels and `PlanfoldApi`.

**Out of scope**:

- Do NOT change handler behavior or fix bugs here. Security hardening is Plan 042; lifecycle fixes are Plan 046. This plan ONLY adds tests + the minimal export.
- Do NOT test the real `claude` subprocess (that is the separate TESTCOV-02 gap; out of scope here — keep using the existing `deps.spawn` seam in `runner.test.ts`).
- Do NOT add an Electron test runner or `spectron`/`playwright-electron`. Fake the channels in-process.

## Git workflow

- Branch: `advisor/041-ipc-characterization-tests`
- Commit per logical unit (export, then tests). Conventional messages:
  `test(ipc): add characterization tests for vault handlers`
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Make `registerIpc` testable without pulling in Electron

The handlers reference `ipcMain`, `dialog`, `app`, `BrowserWindow` from `electron`. Importing `electron` outside a runtime Electron context fails. Two viable approaches — pick ONE and stay consistent:

**Approach A (recommended): dependency injection of the channel registry.**
Refactor `registerIpc()` to accept an optional deps object defaulting to the real Electron modules:

```ts
export interface IpcDeps {
  ipcMain: typeof import('electron').ipcMain
  dialog: typeof import('electron').dialog
  // called by startGeneration to push events to the renderer
  send?: (channel: string, payload: unknown) => void
  spawnAgent?: typeof runAgent
  configPath: () => string
}

export function registerIpc(deps: IpcDeps): void {
  /* ... */
}
```

Then the default wiring at the `app.whenReady()` call site builds `deps` from the real `electron` import. Move the `mainWindow` capture and `runs` map conceptually into `deps` or closure scope as needed.

**Approach B (smaller diff): module mocks.** Use `vi.mock('electron', ...)` to provide fake `ipcMain.handle`/`ipcMain.on` that store handlers in a Map, fake `dialog`, etc. Keep `registerIpc()` signature as-is.

Prefer Approach A only if Approach B proves brittle; Approach B is less invasive and matches the existing `deps.spawn` injection pattern in `runner.ts:38-42`. **If you choose B, you do not need to change the `app.whenReady()` call site.**

Either way: export `registerIpc` (and, if needed, a `__runs` test helper or a `listActiveRuns()` function) so the test can drive it.

**Verify**: `npm run typecheck` → exit 0. `npm test` → existing tests still pass.

### Step 2: Build the fake channel harness (in `src/main/ipc.test.ts`)

Create an in-memory fake that pairs `ipcMain.handle` registrations with an `invoke(channel, ...args)` driver, mirroring the contract in `src/shared/ipc.ts`. Sketch (Approach B style):

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Handler = (event: unknown, ...args: unknown[]) => unknown
const handlers = new Map<string, Handler>()
const sent: { channel: string; payload: unknown }[] = []

vi.mock('electron', () => ({
  ipcMain: {
    handle: (ch: string, h: Handler) => handlers.set(ch, h)
  },
  dialog: { showOpenDialog: vi.fn() },
  app: { getPath: () => '<tmp>' },
  BrowserWindow: { getAllWindows: () => [] }
}))

const invoke = (ch: string, ...args: unknown[]) => handlers.get(ch)!(undefined, ...args)
```

If you used Approach A, instead construct `registerIpc({ ipcMain: fake, dialog: fake, send: (c,p) => sent.push({channel:c, payload:p}), spawnAgent: fakeRunner, configPath: () => tmpConfigPath })`.

Use `os.tmpdir()` + `fs.mkdtemp` (or Vitest's per-test temp dir) for a real vault directory so the real `vault.ts` functions run against real files.

**Verify**: `npm test -- src/main/ipc.test.ts` → the describe block runs (even if empty assertions initially) with no "electron not found" errors.

### Step 3: Characterize the vault/config handlers

For each vault handler, assert the round-trip behavior against a real temp vault. Cover at minimum:

- `IPC.listPlans` returns entries seeded on disk (create a `.md` file with frontmatter + H1 first).
- `IPC.readPlan` returns file contents for an in-vault path.
- `IPC.writePlan` then `IPC.readPlan` round-trips.
- `IPC.createPlan` creates a unique file and returns its path.
- `IPC.movePlan` / `renamePlan` / `deletePlan` / `createFolder` / `listFolders` / `renameFolder` / `deleteFolder` each move/rename/delete the expected files.
- **Characterization, not fix**: `IPC.readPlan` / `IPC.writePlan` with an out-of-vault path while a vault IS configured — assert they throw (the existing `assertInsideVault` guard). This locks current good behavior.
- **Characterization of the known gap (do NOT fix here)**: `IPC.readPlan`/`IPC.writePlan` when NO vault is configured (config returns null) currently does NOT guard — assert the CURRENT behavior (it reads/writes the raw path) with a comment `// SEE Plan 042: this gap is fixed there`. This makes Plan 042's test delta obvious.

**Verify**: `npm test -- src/main/ipc.test.ts` → all vault cases pass.

### Step 4: Characterize the agent handlers

- `IPC.startGeneration` returns a `run-1` id and stores a handle; inject a fake `spawnAgent` (model after the `deps.spawn` fake in `src/main/agent/runner.test.ts:6-20`) so no real process starts.
- Assert the fake runner's `onEvent` callback, when called with `{ type: 'done', ok: true }`, causes the handle to be removed from the active-runs map (and that `IPC.cancelGeneration` on the runId calls the fake's `cancel`).

**Verify**: `npm test -- src/main/ipc.test.ts` → agent cases pass.

### Step 5: Contract test for preload↔main channel names

In `src/shared/ipc.test.ts`, assert that every method on `PlanfoldApi` has a matching `IPC[<channel>]` entry and that `preload/index.ts` forwards each — a lightweight static check that the three layers agree. You can introspect `Object.keys(IPC)` and `Object.keys(api)` shapes, or simply assert a fixed expected channel set. This catches drift introduced by future plans.

**Verify**: `npm test -- src/shared/ipc.test.ts` → passes.

### Step 6: Full suite

**Verify**: `npm run typecheck` → exit 0. `npm test` → all pass (existing 155 + new tests).

## Test plan

- New tests live in `src/main/ipc.test.ts` and `src/shared/ipc.test.ts`.
- Model the vault-against-temp-dir style on `src/main/vault.test.ts` and the fake-runner style on `src/main/agent/runner.test.ts:6-20`.
- Cases enumerated in Steps 3–5.

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` exits 0 with new tests in `src/main/ipc.test.ts` and `src/shared/ipc.test.ts`.
- [ ] No production behavior change: diff to `src/main/index.ts` is only the testability export (or none, under Approach B).
- [ ] The known path-validation gap is characterized with a `// SEE Plan 042` comment (NOT fixed here).
- [ ] `docs/plans/README.md` status row updated.

## STOP conditions

Stop and report back (do not improvise) if:

- Importing `electron` in the test cannot be faked cleanly with either approach (report what blocked both A and B).
- `registerIpc` cannot be exported/reached without changing handler behavior.
- A handler's current behavior contradicts the "Current state" description (the codebase has drifted).

## Maintenance notes

- These tests are the safety net for Plan 042 (security) and Plan 046 (Electron lifecycle). When those plans change handler behavior, they UPDATE the characterization assertions locked here (and remove the `// SEE Plan 042` comment).
- If a new IPC handler is added in future, add a characterization case here in the same PR.
