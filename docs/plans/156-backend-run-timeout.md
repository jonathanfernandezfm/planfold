# Plan 156 — Honor the run timeout in all backends (API backends + OpenCode CLI)

**Planned at commit:** `e25bc94`
**Priority:** P2 · **Effort:** M · **Risk:** LOW–MED · **Depends on:** — (135 added `timeoutMs`)

## Why this matters

Plan 135 added a per-backend **run timeout** (`GenerateRequest.timeoutMs`) and UI
to set it, but only the **Claude CLI** (`runner.ts`) and **Codex CLI**
(`codex-cli-backend.ts`) actually enforce it. The **OpenCode CLI**, **Anthropic
API**, and **Codex API** backends ignore `req.timeoutMs` entirely — so a hung
model on those transports leaves the run stuck indefinitely with no terminal
event. This plan makes all five backends honor the timeout consistently.

## Current state (verified at `e25bc94`)

- **Claude CLI** (`src/main/agent/runner.ts`) — honors `req.timeoutMs` (the
  reference implementation; read it to copy the pattern).
- **Codex CLI** (`src/main/agent/codex-cli-backend.ts`) — honors it.
- **OpenCode CLI** (`src/main/agent/opencode-cli-backend.ts`) — **no timeout.**
  It has the same `settled`/`settle()` machinery (lines 83-89) and a
  `cancel()`/`child.kill()` handle (lines 131-136) but never sets a timer:

  ```ts
  const buffer = createLineBuffer()
  let settled = false
  let stderrBuf = ''
  const settle = (event: AgentEvent): void => {
    if (settled) return
    settled = true
    onEvent(event)
  }
  // …no setTimeout anywhere…
  return { cancel: () => { settled = true; child.kill() } }
  ```

- **Anthropic API** (`src/main/agent/anthropic-api-backend.ts`) — creates an
  `AbortController` but never times it out.
- **Codex API** (`src/main/agent/codex-api-backend.ts`) — same: no timeout.

## Scope

**In scope:**
- `src/main/agent/opencode-cli-backend.ts` — add a timeout that, after
  `req.timeoutMs`, settles with a timeout `error` event and `child.kill()`s,
  exactly mirroring how `codex-cli-backend.ts` does it.
- `src/main/agent/anthropic-api-backend.ts` and
  `src/main/agent/codex-api-backend.ts` — add a timeout that aborts the in-flight
  request (via the existing `AbortController`) and settles with a timeout `error`
  event.
- The matching `*.test.ts` for each touched backend — add a timeout test.

**Out of scope (do NOT touch):**
- `runner.ts` and `codex-cli-backend.ts` (already correct — read them, don't edit).
- The shared type / IPC (`timeoutMs` already exists).
- The Settings UI (135 already exposes the control).
- Changing the default timeout value or making timeout mandatory. If
  `req.timeoutMs` is undefined/0, behavior is unchanged (no timer).

## Steps

1. **Read the two reference implementations** (`runner.ts`,
   `codex-cli-backend.ts`) to copy the exact timeout shape: guard on a positive
   `req.timeoutMs`, `setTimeout(...)`, clear the timer on settle/close/cancel so
   it never fires after completion, and emit a single terminal `error` event like
   `{ type: 'error', message: 'Timed out after <n>ms' }` then kill/abort.
2. **OpenCode CLI:** add the timer; clear it inside `settle()` (or alongside it)
   and in `cancel()`; on fire, `child.kill()` + `settle({ type: 'error', … })`.
   Preserve the "exactly one terminal event" invariant (the `settled` guard
   already provides idempotency).
3. **Anthropic API + Codex API:** add the timer that calls
   `controller.abort()` and settles with the timeout error; clear it when the
   run completes or errors normally. Make sure an aborted request does not also
   emit a second terminal event (reuse the existing settle/guard pattern in each
   file — read each file to match its exact control flow).
4. **Tests:** for each of the three backends, add a test that injects fake
   deps/timers (follow each backend's existing test file for how it fakes
   `spawn`/the SDK client and how it advances time — use vitest fake timers if
   the existing tests do) asserting that when `timeoutMs` elapses before
   completion, exactly one terminal `error` event with a timeout message is
   emitted and the child/request is killed/aborted.

## Verification (from the worktree root)

```
pnpm install        # first run only
pnpm typecheck
pnpm test
pnpm build
```

## Done criteria

- OpenCode CLI, Anthropic API, and Codex API all emit a single terminal timeout
  `error` event when `req.timeoutMs` elapses, and stop the underlying
  process/request.
- With no `timeoutMs` set, all three behave exactly as before (no timer).
- A timeout test exists and passes for each of the three backends.
- `pnpm typecheck && pnpm test && pnpm build` all green.

## STOP conditions

- If a backend's control flow makes "exactly one terminal event" hard to
  guarantee with a timer (e.g. the SDK stream emits its own terminal after
  abort), STOP and report rather than risk double-settling — describe the race.

## Maintenance note

This is the natural precursor to extracting a shared `CliBackendBase` /
timeout-helper (a known duplication across the CLI backends). Keep the timeout
logic identical across the three so that extraction is a clean later refactor.
