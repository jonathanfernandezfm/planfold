# Plan 042: Validate IPC paths and arguments at the trust boundary

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat c7dd24c..HEAD -- src/main/index.ts src/main/vault.ts src/shared/ipc.ts src/shared/agent.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: LOW
- **Depends on**: plans/041-ipc-characterization-tests.md (the characterization tests must land first so this fix is covered)
- **Category**: security
- **Planned at**: commit `c7dd24c`, 2026-06-25

## Why this matters

The `readPlan` and `writePlan` IPC handlers only run `assertInsideVault` when
a vault directory is configured (`if (dir) assertInsideVault(...)`). When no
vault is set — the default first-launch state, and any state where
`planfold.json` is missing — the guard is skipped entirely and the handler
reads/writes whatever absolute path the renderer supplies. The same handlers
do no runtime type validation on their arguments at all. A compromised
renderer (reachable via the remote dev URL in development, or via any future
XSS in the renderer) can read or overwrite arbitrary user files. The fix is
small and the contract already exists (`requireVault()` is used by the
newer handlers).

## Current state

`src/main/index.ts:69-78` — the vulnerable handlers:

```ts
ipcMain.handle(IPC.readPlan, async (_event, path: string) => {
  const dir = await readVaultDir(configPath())
  if (dir) assertInsideVault(dir, path)
  return readPlan(path)
})
ipcMain.handle(IPC.writePlan, async (_event, path: string, raw: string) => {
  const dir = await readVaultDir(configPath())
  if (dir) assertInsideVault(dir, path)
  return writePlan(path, raw)
})
```

Contrast with the already-safe pattern at `src/main/index.ts:114-118`:

```ts
const requireVault = async (): Promise<string> => {
  const dir = await readVaultDir(configPath())
  if (!dir) throw new Error('No vault selected')
  return dir
}
```

and its use, e.g. `src/main/index.ts:120`:
```ts
ipcMain.handle(IPC.createPlan, async (_event, title: string) => createPlan(await requireVault(), title))
```

`src/main/vault.ts:44-50` — `assertInsideVault` is purely lexical (`resolve(filePath).startsWith(base + sep)`); it does not resolve symlinks. This plan adds a `fs.realpath` canonicalization as a defensive hardening step (SEC-03) — see Step 3.

`src/main/agent/runner.ts:51-66` — `buildArgs` pushes renderer-supplied `req.task`, `req.model`, `req.effort`, and `contextDirs[i]` straight into the `claude` argv with no validation.

`src/main/config.ts:9` — `JSON.parse(...) as ConfigShape` trusts persisted JSON.

## Commands you will need

| Purpose   | Command                  | Expected on success |
|-----------|--------------------------|---------------------|
| Install   | `npm install`            | exit 0              |
| Typecheck | `npm run typecheck`      | exit 0              |
| Tests     | `npm test`               | all pass            |

## Suggested executor toolkit

- Run a read-only `npm audit` afterward if you want to confirm runtime deps are clean (the audit findings DEPS-02 are dev-only and out of scope here).

## Scope

**In scope**:
- `src/main/index.ts` — the `readPlan` and `writePlan` handlers, plus a small shared argument validator.
- `src/main/vault.ts` — harden `assertInsideVault` with `fs.realpath` (Step 3).
- `src/main/ipc.test.ts` (from Plan 041) — UPDATE the `// SEE Plan 042` characterization assertions to the new guarded behavior, and add new regression cases.

**Out of scope**:
- Schema-validating EVERY handler with a library (zod, etc.) — this plan validates the specific high-risk handlers (path-bearing + agent args). General schema validation across all 17 handlers is a larger follow-up; do not introduce a new dependency here.
- `contextDirs` allow-listing / UX for approving external directories (SEC-05) — keep the lightweight existence + absolute-path check from Step 4 only; do not build an approval UI.
- Changing the `claude` permission model or tool allowlist.

## Git workflow

- Branch: `advisor/042-ipc-path-validation`
- Commit per step. Conventional messages, e.g. `fix(security): validate IPC paths unconditionally`.
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Guard `readPlan` / `writePlan` unconditionally

Replace both handlers so the vault is always resolved and the path is always checked. Reject (throw) when no vault is configured rather than falling through:

```ts
ipcMain.handle(IPC.readPlan, async (_event, path: string) => {
  assertString(path)
  const dir = await requireVault()
  assertInsideVault(dir, path)
  return readPlan(path)
})
ipcMain.handle(IPC.writePlan, async (_event, path: string, raw: string) => {
  assertString(path)
  assertString(raw)
  const dir = await requireVault()
  assertInsideVault(dir, path)
  return writePlan(path, raw)
})
```

Add a tiny runtime guard near the top of `registerIpc` (no new dependency):

```ts
function assertString(v: unknown): asserts v is string {
  if (typeof v !== 'string' || v.length === 0) throw new Error('Invalid argument')
}
```

Note `requireVault` is already defined at `src/main/index.ts:114-118` — reuse it; do not duplicate. (If `requireVault` is defined AFTER these handlers in source order, hoist it or move it above — it is a function declaration/const that must be in scope.)

**Verify**: `npm run typecheck` → exit 0.

### Step 2: Update the characterization tests (from Plan 041)

In `src/main/ipc.test.ts`:

- Remove the `// SEE Plan 042` comment and FLIP the assertion: `IPC.readPlan` / `IPC.writePlan` with an out-of-vault path AND with no vault configured must now THROW (`await expect(invoke(IPC.readPlan, outsidePath)).rejects.toThrow()`).
- Add cases: non-string path (`invoke(IPC.readPlan, 123)`) throws; empty-string path throws.
- Keep the existing in-vault happy-path assertions green.

**Verify**: `npm test -- src/main/ipc.test.ts` → all pass.

### Step 3: Harden `assertInsideVault` against symlinks (SEC-03)

Canonicalize both sides with `fs.realpath` before the prefix check. Because the target file may not exist yet on write, fall back to `resolve` (lexical) when realpath fails for the file path, but still realpath the vault root (which must exist):

```ts
import { promises as fs } from 'fs'
// ...
export async function assertInsideVault(vaultDir: string, filePath: string): Promise<void> {
  const baseReal = await fs.realpath(resolve(vaultDir))
  let fileReal: string
  try {
    fileReal = await fs.realpath(resolve(filePath))
  } catch {
    fileReal = resolve(filePath) // target not created yet (write path)
  }
  if (!fileReal.startsWith(baseReal + sep) && fileReal !== baseReal) {
    throw new Error(`Path "${filePath}" is outside vault "${vaultDir}"`)
  }
}
```

This changes `assertInsideVault` from sync to async. Update ALL call sites (`src/main/index.ts` handlers and `src/main/vault.ts` internal callers: `movePlan`, `renamePlan`, `deletePlan`, `createFolder`, `renameFolder`, `deleteFolder`) to `await` it, and update `src/main/vault.test.ts` accordingly.

**Verify**: `npm run typecheck` → exit 0 (catches any un-awaited call site). `npm test` → existing vault tests pass (adjust sync→async assertions).

### Step 4: Validate agent run arguments (SEC-04, light SEC-05)

In `src/main/index.ts` `startGeneration` handler, validate `req` shape before forwarding to `runAgent`:

```ts
ipcMain.handle(IPC.startGeneration, async (_event, req: GenerateRequest) => {
  assertString(req?.task)
  if (req.model != null) assertString(req.model)
  if (req.effort != null) assertString(req.effort)
  const dirs: string[] = Array.isArray(req.contextDirs) ? req.contextDirs : []
  for (const d of dirs) {
    assertString(d)
    if (!isAbsolute(d)) throw new Error('contextDirs must be absolute')
    // existence check (cheap, also surfaces typos early)
    // (do NOT restrict to vault here — external repos are a legitimate user choice;
    //  an approval UX is a separate, larger follow-up)
  }
  // ...existing runId + runAgent logic
})
```

`isAbsolute` is from `node:path`. Import it.

**Verify**: `npm run typecheck` → exit 0. Add an `ipc.test.ts` case that `startGeneration` with a non-string task / relative context dir rejects.

### Step 5: Full verification

**Verify**:
- `npm run typecheck` → exit 0.
- `npm test` → all pass (existing + updated/new security tests).
- `grep -rn "if (dir) assertInsideVault" src/main/` → no matches (the conditional guard is gone). Use `Select-String -Path src/main/index.ts -Pattern 'if \(dir\) assertInsideVault'` → no matches.

## Test plan

- Update `src/main/ipc.test.ts` (Plan 041) per Step 2 and Step 4.
- Update `src/main/vault.test.ts` for the async `assertInsideVault` (Step 3) — add a symlink case if feasible on the runner OS (skip with `it.skipIf(process.platform === 'win32' && ...)` if symlink creation needs privileges).
- New regression cases: out-of-vault read/write with no vault configured must throw; non-string args throw; relative context dir throws.

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` exits 0 with the new/updated security cases.
- [ ] `Select-String -Path src/main/index.ts -Pattern 'if \(dir\) assertInsideVault'` returns no matches.
- [ ] `readPlan`/`writePlan` throw on out-of-vault paths whether or not a vault is configured (covered by tests).
- [ ] No new dependency added.
- [ ] `docs/plans/README.md` status row updated.

## STOP conditions

Stop and report back (do not improvise) if:

- Making `assertInsideVault` async breaks a call site that cannot be awaited (e.g. a synchronous internal helper) — report and we will scope Step 3 out.
- `requireVault` is not in scope from `readPlan`/`writePlan` after your edit (ordering issue) — do not duplicate it; hoist the existing one.
- Tests from Plan 041 are not present (Plan 041 must land first).

## Maintenance notes

- After this lands, the IPC seam treats the vault as a hard boundary at all times. Any future handler that accepts a file path MUST call `await assertInsideVault(await requireVault(), path)` — add a note near `requireVault`.
- Full per-handler schema validation (zod or similar) remains a worthwhile follow-up but is deliberately out of scope; the highest-risk handlers (path-bearing + agent argv) are covered here.
- `contextDirs` are now validated but NOT restricted to the vault. An approval/allow-list UX is a product decision (see Direction in the index) and is intentionally deferred.
