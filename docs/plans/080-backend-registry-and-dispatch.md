# Plan 080: Dispatch generation through a backend registry (behavior-preserving)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan in
> `docs/plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat c49af80..HEAD -- src/main/agent/backend.ts src/main/agent/claude-cli-backend.ts src/main/index.ts src/shared/agent.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none (the `AgentBackend` interface already exists)
- **Category**: tech-debt / migration
- **Planned at**: commit `c49af80`, 2026-06-26

## Why this matters

The spike `docs/specs/2026-06-25-multi-backend-agent-design.md` (§2b, §2d)
designed a backend registry so the app can run more than one agent source
(today only the `claude` CLI). The interface (`AgentBackend`) and the default
implementation (`ClaudeCliBackend`) already exist, but nothing uses them:
`startGeneration` still calls `runAgent` directly. This plan inserts the
registry indirection **without changing behavior** — `claude-cli` stays the
only registered backend and the only one selected. It is the foundation the
Anthropic API backend (Plan 082) plugs into. Doing this as its own small,
behavior-preserving step keeps the risky API-backend work (Plan 082) from also
having to re-wire the IPC handler.

## Current state

- `src/main/agent/backend.ts` — defines `AgentHandle { cancel() }` and the
  `AgentBackend` interface (`id`, `label`, `start(req, onEvent)`). Already
  committed. Excerpt:

  ```ts
  export interface AgentBackend {
    readonly id: string
    readonly label: string
    start(req: GenerateRequest, onEvent: (event: AgentEvent) => void): AgentHandle
  }
  ```

- `src/main/agent/claude-cli-backend.ts` — `ClaudeCliBackend implements
  AgentBackend` with `id = 'claude-cli'`, `label = 'Claude CLI'`, wrapping
  `runAgent(req, onEvent, deps)`. Already committed.

- `src/main/index.ts:93-107` — the handler that must change. Today:

  ```ts
  ipcMain.handle(IPC.startGeneration, async (_event, req: GenerateRequest) => {
    const runId = `run-${++runCounter}`
    const handle = runAgent(
      req,
      (event) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send(IPC.agentEvent, { runId, event })
        }
        if (event.type === 'done' || event.type === 'error') runs.delete(runId)
      },
      { log: createFileLogger(app.getPath('logs')) }
    )
    runs.set(runId, handle)
    return runId
  })
  ```

  Note `index.ts:19` imports `{ runAgent, type AgentHandle } from './agent/runner'`.

- `src/shared/agent.ts:20-27` — `GenerateRequest` has no backend selector field:

  ```ts
  export interface GenerateRequest {
    task: string
    mode?: GenerationMode
    currentPlan?: string
    model?: string
    effort?: Effort
    contextDirs?: string[]
  }
  ```

**Repo conventions to match:**

- Co-located tests `*.test.ts` next to source, Vitest, `describe/it/expect`
  (see `src/main/agent/runner.test.ts` for the style and the `vi.fn()` /
  fake-child pattern). Node-target tests run in the default (node) env.
- Path alias `@shared` → `src/shared` exists but main-process code imports
  shared via relative paths (`../../shared/agent`) — match the file you edit.

**Reconciliation note (read before starting):** A separate, in-flux planning
batch has a plan slugged `*-provider-registry-and-codex-runner` that proposes a
`Provider` registry in `src/shared/providers.ts` keyed by a `provider` field on
`GenerateRequest`. That code is **not present** at commit `c49af80` (verified:
no `src/shared/providers.ts`, no `provider`/`registry` symbols). This plan
builds on the `AgentBackend` seam that **does** exist in the repo, and adds a
`backendId` field rather than `provider`. If the provider-registry plan has
landed by the time you execute this, **STOP and report** — the two registries
must be merged by the maintainer, not duplicated (see STOP conditions).

## Commands you will need

| Purpose   | Command                                   | Expected on success    |
| --------- | ----------------------------------------- | ---------------------- |
| Typecheck | `npm run typecheck`                       | exit 0, no errors      |
| Tests     | `npm test`                                | all pass               |
| One file  | `npx vitest run src/main/agent/registry.test.ts` | new tests pass  |
| Build     | `npm run build`                           | exit 0                 |

Run from repo root `E:\development\projects\planfold`. Package manager is
**npm** (lockfile `package-lock.json`); do not use pnpm.

## Scope

**In scope** (the only files you should modify or create):

- `src/main/agent/registry.ts` (create)
- `src/main/agent/registry.test.ts` (create)
- `src/main/index.ts` (modify the `startGeneration` handler + startup registration)
- `src/shared/agent.ts` (add one optional field)

**Out of scope** (do NOT touch):

- `src/main/agent/runner.ts`, `claude-cli-backend.ts`, `backend.ts`, `map.ts`
  — no behavior change needed; `ClaudeCliBackend` already wraps `runAgent`.
- The renderer. Selecting a non-default backend from the UI is Plan 083. This
  plan only adds the *field* and the dispatch; the field stays `undefined` in
  practice, so the default path is unchanged.
- Any `src/shared/providers.ts` / `provider` concept (see reconciliation note).

## Git workflow

- Branch: `advisor/080-backend-registry`.
- Conventional commits (see `git log --oneline`), e.g.
  `refactor(agent): dispatch generation through a backend registry`.
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Add the `backendId` selector field to `GenerateRequest`

In `src/shared/agent.ts`, add one optional field to `GenerateRequest`:

```ts
export interface GenerateRequest {
  task: string
  mode?: GenerationMode
  currentPlan?: string
  model?: string
  effort?: Effort
  contextDirs?: string[]
  /** Which agent backend to run. Defaults to 'claude-cli' when omitted. */
  backendId?: string
}
```

**Verify**: `npm run typecheck` → exit 0 (the field is optional, so no caller breaks).

### Step 2: Create the backend registry

Create `src/main/agent/registry.ts`:

```ts
import type { AgentBackend } from './backend'

const registry = new Map<string, AgentBackend>()

/** Register a backend implementation. A second registration with the same id replaces the first. */
export function registerBackend(b: AgentBackend): void {
  registry.set(b.id, b)
}

/** Look up a backend by id. Throws if no backend is registered under that id. */
export function getBackend(id: string): AgentBackend {
  const b = registry.get(id)
  if (!b) throw new Error(`Unknown agent backend: ${id}`)
  return b
}

/** List registered backends (id + label) — for diagnostics / future settings UI. */
export function listBackends(): { id: string; label: string }[] {
  return [...registry.values()].map((b) => ({ id: b.id, label: b.label }))
}

/** @internal — test helper only; clears all registrations. */
export function _resetRegistry(): void {
  registry.clear()
}

export const DEFAULT_BACKEND_ID = 'claude-cli'
```

**Verify**: `npm run typecheck` → exit 0.

### Step 3: Register `ClaudeCliBackend` at startup and dispatch through the registry

In `src/main/index.ts`:

1. Change the import on line 19 from
   `import { runAgent, type AgentHandle } from './agent/runner'`
   to:
   ```ts
   import type { AgentHandle } from './agent/runner'
   import { ClaudeCliBackend } from './agent/claude-cli-backend'
   import { registerBackend, getBackend, DEFAULT_BACKEND_ID } from './agent/registry'
   ```

2. Register the default backend once, at module load (top level, after the
   imports, near the `runs`/`runCounter` declarations around line 26):
   ```ts
   registerBackend(new ClaudeCliBackend({ log: createFileLogger(app.getPath('logs')) }))
   ```
   `createFileLogger` is already imported at `index.ts:22`. `ClaudeCliBackend`'s
   constructor takes `RunnerDeps` (`{ log?, spawn?, contractContent? }`) and
   forwards them to `runAgent`, so the file logger is preserved.

   > NOTE: `app.getPath('logs')` must be called after `app` is ready. It is
   > called today inside the handler (lazy). To stay safe, register the backend
   > **inside `registerIpc()`** (which runs in `app.whenReady().then(...)` at
   > `index.ts:173-174`) at the very top of that function instead of at module
   > top level. Put the `registerBackend(...)` line as the first statement in
   > `registerIpc()`.

3. Replace the `startGeneration` handler body (`index.ts:93-107`) with registry
   dispatch:
   ```ts
   ipcMain.handle(IPC.startGeneration, async (_event, req: GenerateRequest) => {
     const backend = getBackend(req.backendId ?? DEFAULT_BACKEND_ID)
     const runId = `run-${++runCounter}`
     const handle = backend.start(req, (event) => {
       if (mainWindow && !mainWindow.isDestroyed()) {
         mainWindow.webContents.send(IPC.agentEvent, { runId, event })
       }
       if (event.type === 'done' || event.type === 'error') runs.delete(runId)
     })
     runs.set(runId, handle)
     return runId
   })
   ```
   The file logger now lives in the `ClaudeCliBackend` instance (step 2), so it
   is no longer passed here. The `runs` Map, `runCounter`, the destroyed-window
   guard (Plan 046), and `before-quit` drain are all unchanged.

**Verify**:
- `npm run typecheck` → exit 0.
- `npm test` → all pass (the Plan 041 IPC characterization tests in
  `src/main/ipc.test.ts` and `src/main/agent/runner.test.ts` must stay green —
  if any fails, the dispatch changed observable behavior and you must STOP).

### Step 4: Test the registry

Create `src/main/agent/registry.test.ts`, modeled structurally on
`src/main/agent/runner.test.ts` (same imports style, `describe/it/expect`):

```ts
import { describe, it, expect, beforeEach } from 'vitest'
import { registerBackend, getBackend, listBackends, _resetRegistry } from './registry'
import type { AgentBackend } from './backend'

function fakeBackend(id: string, label = id): AgentBackend {
  return { id, label, start: () => ({ cancel: () => {} }) }
}

describe('backend registry', () => {
  beforeEach(() => _resetRegistry())

  it('returns a registered backend by id', () => {
    const b = fakeBackend('claude-cli', 'Claude CLI')
    registerBackend(b)
    expect(getBackend('claude-cli')).toBe(b)
  })

  it('throws on an unknown backend id', () => {
    expect(() => getBackend('nope')).toThrow(/Unknown agent backend: nope/)
  })

  it('a second registration with the same id replaces the first', () => {
    const a = fakeBackend('x', 'A')
    const b = fakeBackend('x', 'B')
    registerBackend(a)
    registerBackend(b)
    expect(getBackend('x')).toBe(b)
  })

  it('listBackends reports id + label', () => {
    registerBackend(fakeBackend('claude-cli', 'Claude CLI'))
    expect(listBackends()).toEqual([{ id: 'claude-cli', label: 'Claude CLI' }])
  })
})
```

**Verify**: `npx vitest run src/main/agent/registry.test.ts` → 4 tests pass.

## Test plan

- New file `src/main/agent/registry.test.ts` covering: lookup by id, unknown-id
  throw, replace-on-duplicate, `listBackends`. Pattern: `runner.test.ts`.
- No new test for `index.ts` dispatch itself beyond the existing Plan 041 IPC
  characterization suite (`src/main/ipc.test.ts`), which must remain green —
  that is the behavior-preservation guard.
- Verification: `npm test` → all pass, including the 4 new registry tests.

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0
- [ ] `npm test` exits 0; `src/main/agent/registry.test.ts` exists with 4 passing tests; `runner.test.ts` and `ipc.test.ts` still pass unchanged
- [ ] `npm run build` exits 0
- [ ] `grep -rn "runAgent(" src/main/index.ts` returns no matches (dispatch goes through `backend.start`)
- [ ] `GenerateRequest` in `src/shared/agent.ts` has an optional `backendId` field
- [ ] No files outside the in-scope list are modified (`git status`)
- [ ] `docs/plans/README.md` status row for 080 updated

## STOP conditions

Stop and report back (do not improvise) if:

- The drift check shows `src/shared/providers.ts` now exists or `GenerateRequest`
  already has a `provider`/`backendId` field — the provider-registry batch has
  landed and the two registries must be reconciled by the maintainer first.
- `src/main/index.ts` no longer matches the `index.ts:93-107` excerpt (e.g.
  the handler signature or the `runs` Map changed).
- Any existing test in `runner.test.ts` or `ipc.test.ts` fails after step 3 —
  that means the dispatch changed behavior; do not "fix" the test.

## Maintenance notes

- The Anthropic API backend (Plan 082) registers itself the same way
  (`registerBackend(new AnthropicApiBackend(...))`) inside `registerIpc()`.
- A reviewer should confirm the file logger is still attached (now via the
  `ClaudeCliBackend` constructor, not the handler) — check the app's log
  directory still receives `spawn`/`event`/`close` lines on a real run.
- Deferred out of this plan: exposing backend choice in the UI (Plan 083) and
  any `provider` ↔ `backendId` reconciliation with the concurrent batch.
