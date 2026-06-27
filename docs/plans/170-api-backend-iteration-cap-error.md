# Plan 170: API backends emit a terminal error when the agent loop hits its iteration cap

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, do NOT edit `plans/README.md` — your
> reviewer maintains the index.
>
> **Drift check (run first)**: `git diff --stat e25bc94..HEAD -- src/main/agent/anthropic-api-backend.ts src/main/agent/codex-api-backend.ts src/main/secrets.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: bug
- **Planned at**: commit `e25bc94`, 2026-06-27

## Why this matters

Both in-process API backends (`AnthropicApiBackend`, `CodexApiBackend`) loop up
to `MAX_ITERATIONS` (20) executing tool calls. If the model never produces a
natural `end_turn` / empty-tool-call turn, the `for` loop simply exits and the
backend calls `settle({ type: 'done', ok: true })`. The renderer treats this as
a successful run, but no plan fence was ever emitted — so the run silently
produces nothing. The user sees a "completed" generation with empty output and
no error to retry from. Hitting the cap is a failure mode and must be reported
as one.

This plan also folds in a smaller correctness fix in the same two files: the
`status()` methods report `ready: true` whenever a key blob is present
(`hasSecret`), but `getSecret` returns `null` if the blob is undecryptable
(corrupted, OS keyring rotated). After a keyring rotation Settings shows "API
key set" (green) while every run immediately fails. Surfacing the corrupt state
makes the failure self-diagnosing.

## Current state

`src/main/agent/anthropic-api-backend.ts:76-116` — the loop:

```ts
for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
  if (cancelled) return
  // ... stream + execute tools ...
  if (final.stop_reason !== 'tool_use' || toolUses.length === 0) {
    settle({ type: 'done', ok: true })
    return
  }
  // ... push tool results, continue ...
}
// Hit the iteration cap without a natural end_turn.
settle({ type: 'done', ok: true })   // <-- BUG: reports success on failure
```

`src/main/agent/codex-api-backend.ts:93-145` — same shape; the natural-end
branch is `if (calls.length === 0) { settle({ type: 'done', ok: true }); return }`
at line 118, and the post-loop fallthrough at **line 144** is also
`settle({ type: 'done', ok: true })`.

`src/main/agent/anthropic-api-backend.ts:131-138` and
`src/main/agent/codex-api-backend.ts:160-167` — the `status()` methods:

```ts
async status(): Promise<BackendStatus> {
  const has = this.deps.hasKey ? await this.deps.hasKey() : await hasSecret(ANTHROPIC_KEY_ID)
  return { id: this.id, ready: has, detail: has ? 'API key set' : 'No API key — add one in Settings → Developer' }
}
```

`src/main/secrets.ts:39-42` — `hasSecret` only checks the blob is a non-empty
string. `getSecret` (lines 57-66) returns `null` on decrypt failure. There is
no function that tells callers "present but undecryptable".

The `settle` helper (anthropic `:52-56`, codex `:71-75`) already gates on
`cancelled || settled` and is the single terminal-event emitter.

**Repo conventions** (match these):
- Error events use the shape `{ type: 'error', message: string }` — see
  `anthropic-api-backend.ts:66` ("No Anthropic API key configured. Add one in Settings.").
- `BackendStatus` is imported from `'../../shared/agent'`; the `detail` string
  is shown verbatim in the Settings → Providers card.
- Tests inject fakes via the `AnthropicBackendDeps` / `CodexBackendDeps`
  constructor arg (`transport`, `getKey`, `hasKey`). Model new tests on the
  existing `fakeTransport` in `src/main/agent/anthropic-api-backend.test.ts`
  (lines ~15-50) and the codex equivalent in `codex-api-backend.test.ts`.

## Commands you will need

| Purpose   | Command                                            | Expected on success |
|-----------|----------------------------------------------------|---------------------|
| Install   | `pnpm install`                                     | exit 0              |
| Typecheck | `pnpm typecheck`                                   | exit 0, no errors   |
| Tests     | `pnpm test -- src/main/agent/anthropic-api-backend src/main/agent/codex-api-backend` | all pass |
| Lint      | `pnpm lint`                                        | exit 0              |

(Run from the worktree root. `pnpm test -- <filter>` passes the rest as a vitest filter.)

## Scope

**In scope** (the only files you should modify):
- `src/main/agent/anthropic-api-backend.ts`
- `src/main/agent/anthropic-api-backend.test.ts`
- `src/main/agent/codex-api-backend.ts`
- `src/main/agent/codex-api-backend.test.ts`
- `src/main/secrets.ts`
- `src/main/secrets.test.ts`

**Out of scope** (do NOT touch, even though they look related):
- The CLI backends (`claude-cli-backend.ts`, `codex-cli-backend.ts`,
  `opencode-cli-backend.ts`) — they don't have an iteration loop.
- The renderer, the IPC layer, and `src/shared/agent.ts` — `BackendStatus` and
  `AgentEvent` shapes are unchanged.
- `assertInsideDirs` / tool execution — covered by a separate plan.

## Git workflow

- Branch (already checked out): `advisor/170-api-backend-iteration-cap-error`
- Commit per logical unit; message style: conventional commits (see `git log --oneline -5`).
- Do NOT push or open a PR — the reviewer does that.

## Steps

### Step 1: Add a decrypt-validating secret status to `secrets.ts`

Add a new export alongside the existing ones:

```ts
export type SecretStatus = 'absent' | 'corrupt' | 'ready'

/** Decrypt-validate the stored secret: ready / corrupt (stored but undecryptable) / absent. */
export async function getSecretStatus(id: string): Promise<SecretStatus> {
  const store = await readStore()
  const cipher = store[id]
  if (!cipher) return 'absent'
  try {
    safeStorage.decryptString(Buffer.from(cipher, 'base64'))
    return 'ready'
  } catch {
    return 'corrupt'
  }
}
```

Do not change `hasSecret` (other callers rely on blob-presence semantics).

**Verify**: `pnpm typecheck` → exit 0.

### Step 2: Add a `secrets.test.ts` case for `getSecretStatus`

Model on the existing `secrets.test.ts` cases. Add cases for: absent (no blob →
`'absent'`), ready (set then status → `'ready'`), and corrupt (write a garbage
base64 string directly to the store file, then assert `'corrupt'`). For the
corrupt case, if the test environment cannot make `safeStorage.decryptString`
throw (e.g. it's stubbed), stub `safeStorage` via the same pattern the existing
corrupt-path test for `getSecret` uses — if no such harness exists in
`secrets.test.ts`, skip the corrupt assertion with a `.skip` and a comment
rather than inventing a new harness.

**Verify**: `pnpm test -- src/main/secrets` → all pass.

### Step 3: Anthropic backend — emit `error` on iteration cap; use `getSecretStatus` in `status()`

In `src/main/agent/anthropic-api-backend.ts`:

1. Change the post-loop fallthrough (line ~115) from
   `settle({ type: 'done', ok: true })` to
   `settle({ type: 'error', message: 'Agent exceeded the maximum tool iterations without finishing.' })`.
2. Import `getSecretStatus` from `'../secrets'` (keep the existing `hasSecret`
   import only if still used elsewhere in the file; otherwise drop it).
3. Add a `statusKind` dep override to `AnthropicBackendDeps` mirroring the
   existing `hasKey` pattern, so tests can inject the status result:
   ```ts
   /** Override status lookup (tests). Default: getSecretStatus(ANTHROPIC_KEY_ID). */
   statusKind?: () => Promise<SecretStatus>
   ```
4. Rewrite `status()`:
   ```ts
   async status(): Promise<BackendStatus> {
     const kind = this.deps.statusKind ? await this.deps.statusKind() : await getSecretStatus(ANTHROPIC_KEY_ID)
     if (kind === 'ready') return { id: this.id, ready: true, detail: 'API key set' }
     if (kind === 'corrupt') return { id: this.id, ready: false, detail: 'Stored API key is unreadable — re-enter it in Settings → Developer' }
     return { id: this.id, ready: false, detail: 'No API key — add one in Settings → Developer' }
   }
   ```
5. Import `SecretStatus` (type-only) from `'../secrets'`.

Leave the existing `hasKey`/`getKey` dep fields intact (the `start()` path still
uses `getKey`/`getSecret`).

**Verify**: `pnpm typecheck` → exit 0.

### Step 4: Codex backend — identical changes (cap → error + `getSecretStatus`)

Apply the exact same edits to `src/main/agent/codex-api-backend.ts`:
post-loop fallthrough line ~144 → `settle({ type: 'error', message: 'Agent exceeded the maximum tool iterations without finishing.' })`;
rewrite `status()` with the `ready`/`corrupt`/absent arms using
`getSecretStatus(OPENAI_KEY_ID)`; add the `statusKind` dep field.

**Verify**: `pnpm typecheck` → exit 0.

### Step 5: Tests — iteration cap emits an error terminal event

For BOTH `anthropic-api-backend.test.ts` and `codex-api-backend.test.ts`, add a
test "emits an error terminal event when the tool loop hits the iteration cap":

- Build a fake transport whose `finalMessage()` / `finalResponse()` ALWAYS
  returns a tool-call turn (Anthropic: `stop_reason: 'tool_use'` with one
  `tool_use` block whose `name` is `'Glob'` and `input` is `{ pattern: '*' }`;
  Codex: `output` containing one `function_call` with `name: 'Glob'`,
  `arguments: '{"pattern":"*"}'`). The streaming iterator can yield nothing.
  The tool execution path (`executeTool`) must not throw on a `Glob` with
  pattern `*` against an empty/temp cwd (it returns `'(no matches)'`).
- Subscribe to events by passing a collector to `backend.start(req, collector)`.
- `await` a microtask/timeout loop until the collector has seen a terminal
  event (`type: 'done'` or `'error'`) or until `MAX_ITERATIONS + 2` turns have
  been streamed (guard against infinite loops — fail the test if it exceeds
  that). The existing tests await via a `Promise` that resolves on the
  collector seeing the terminal event; reuse that pattern.
- Assert the terminal event is `{ type: 'error', ... }` (NOT `done` with
  `ok: true`). Also assert at least `MAX_ITERATIONS` (20) tool-`activity`
  events were emitted (proving the loop actually ran to the cap).

Model the await/collector pattern on the existing "streams a tool turn then
end_turn" test in the same file.

**Verify**: `pnpm test -- src/main/agent/anthropic-api-backend src/main/agent/codex-api-backend` → all pass, including the 2 new tests.

### Step 6: Tests — `status()` reflects corrupt key

In each backend test file, add a test "status() reports not-ready with a
re-enter hint when the stored key is corrupt" that constructs the backend with
`statusKind: async () => 'corrupt'` and asserts `status()` returns
`{ ready: false, detail: /re-enter/ }`. Also add a `'ready'` and `'absent'`
variant if not already covered.

**Verify**: `pnpm test -- src/main/agent/anthropic-api-backend src/main/agent/codex-api-backend` → all pass.

### Step 7: Final verification

**Verify**:
- `pnpm typecheck` → exit 0
- `pnpm lint` → exit 0
- `pnpm test` → all pass (full suite, including pre-existing tests — the
  happy-path `done: ok:true` tests must still pass because the natural-end
  branch is unchanged).

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `pnpm typecheck` exits 0
- [ ] `pnpm test` exits 0; new tests for the iteration-cap error event exist in
      both backend test files and pass
- [ ] `grep -n "settle({ type: 'done', ok: true })" src/main/agent/anthropic-api-backend.ts src/main/agent/codex-api-backend.ts`
      returns exactly ONE match in EACH file (the natural-end branch only — the
      post-loop fallthrough must now be the `error` settle)
- [ ] `getSecretStatus` is exported from `src/main/secrets.ts` and used in both
      backends' `status()`
- [ ] No files outside the in-scope list are modified (`git status`)

## STOP conditions

Stop and report back (do not improvise) if:

- The code at the locations in "Current state" doesn't match the excerpts (the
  codebase has drifted since this plan was written — e.g. someone already
  changed the post-loop settle).
- A fake-transport iteration-cap test would need to actually execute `Read`/
  `Grep` against the real filesystem (it should not — use a `Glob` tool call
  whose `executeTool` result is `'(no matches)'` without touching disk, or stub
  `executeTool`). If the only way to drive 20 turns is a real tool call, STOP.
- The existing happy-path `done` tests start failing for a reason other than
  your own edits.
- `MAX_ITERATIONS` is no longer `20` (the plan assumes the constant exists and
  is 20; if it was renamed/changed, re-anchor the test on the actual constant).

## Maintenance notes

- The iteration-cap message string is user-visible (it surfaces in the run
  status bar / inline activity). If a future plan localizes messages, this
  string joins the localization set.
- `getSecretStatus` performs a decrypt on every `backendStatus` IPC. If that
  becomes a hot path, add a short TTL cache. Today it runs only when Settings
  (or the providers card) is opened.
- A future "concurrency cap on `startGeneration`" plan is orthogonal; this plan
  does not touch the `runs` map.
