# Plan 172: `assertInsideVault` — harden against symlinked parent paths for not-yet-existing targets

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, do NOT edit `plans/README.md` — your
> reviewer maintains the index.
>
> **Drift check (run first)**: `git diff --stat e25bc94..HEAD -- src/main/vault.ts`
> If the file changed since this plan was written, compare the "Current state"
> excerpt against the live code before proceeding; on a mismatch, treat it as a
> STOP condition.

## Why this matters

`assertInsideVault` is the IPC trust boundary that confirms a renderer-supplied
path stays inside the vault before any read/write/move/create reaches disk.
Today it resolves the **file** path with `fs.realpath`, but if the file does
not yet exist (every create/move/rename-into-a-new-folder write), the `catch`
falls back to plain `resolve(filePath)` — which does NOT resolve symlinks in
the existing parent segments. A vault that contains a symlinked subfolder
(`vault/link -> <dir outside vault>`) therefore passes
`assertInsideVault(vault, 'vault/link/newfile.md')`, and the subsequent write
lands outside the vault. This defeats the boundary for the create/move flows
on any vault that legitimately contains a symlink (common for cross-device or
shared notes folders).

## Current state

`src/main/vault.ts:45-56`:

```ts
export async function assertInsideVault(vaultDir: string, filePath: string): Promise<void> {
  const baseReal = await fs.realpath(resolve(vaultDir))
  let fileReal: string
  try {
    fileReal = await fs.realpath(resolve(filePath))
  } catch {
    fileReal = resolve(filePath)          // <-- BUG: doesn't resolve existing symlinked parents
  }
  if (!fileReal.startsWith(baseReal + sep) && fileReal !== baseReal) {
    throw new Error(`Path "${filePath}" is outside vault "${vaultDir}"`)
  }
}
```

The `baseReal` is correctly `realpath`-ed. The leak is the fallback branch: for
a path whose tail doesn't exist but whose parent segments are symlinked out of
the vault, `resolve(filePath)` keeps the symlink literally, so the
`startsWith(baseReal + sep)` check passes even though the real destination is
outside.

Callers that hit the not-yet-existing path (all in this same file):
`createPlan` (`:126-132`), `createFolder` (`:172-176`), `movePlan`
(`:136-150`, destination), `renameFolder` (`:195-205`, destination), and
`writePlan`/`savePlan` when the file is new.

**Repo conventions** (match these):
- The module imports `{ promises as fs } from 'fs'` and path helpers from
  `'path'` (`resolve`, `sep` are already imported at `:2`).
- Error message style: `throw new Error(\`Path "${filePath}" is outside vault "${vaultDir}"\`)`
  — keep the existing message verbatim so the IPC characterization tests
  (`src/main/ipc.test.ts`) that assert on it still pass.
- Tests live in `src/main/vault.test.ts` and create a temp vault with
  `fs.mkdtemp`. Model new tests on the existing `assertInsideVault` cases.

## Commands you will need

| Purpose   | Command                                   | Expected on success |
|-----------|-------------------------------------------|---------------------|
| Install   | `pnpm install`                            | exit 0              |
| Typecheck | `pnpm typecheck`                          | exit 0, no errors   |
| Tests     | `pnpm test -- src/main/vault src/main/ipc`| all pass            |
| Lint      | `pnpm lint`                               | exit 0              |

## Scope

**In scope** (the only files you should modify):
- `src/main/vault.ts`
- `src/main/vault.test.ts`

**Out of scope** (do NOT touch):
- `src/main/index.ts` (IPC handlers) — behavior change is entirely inside
  `assertInsideVault`.
- The IPC characterization tests in `src/main/ipc.test.ts` — they assert the
  existing outside-vault error message; keep that message identical so they
  pass unchanged.
- `assertInsideDirs` in `src/main/agent/anthropic-tools.ts` — separate boundary.

## Git workflow

- Branch (already checked out): `advisor/172-vault-symlink-hardening`
- Commit per logical unit; conventional commit messages.
- Do NOT push or open a PR — the reviewer does that.

## Steps

### Step 1: Resolve the longest existing ancestor before comparing

Replace the fallback branch so it walks up to the deepest existing ancestor,
`realpath`s THAT (symlinks resolve because the ancestor exists), then re-appends
the non-existent tail:

```ts
import { basename, dirname, extname, join, relative, resolve, sep } from 'path'
// (dirname is already imported above; confirm and add if missing.)

export async function assertInsideVault(vaultDir: string, filePath: string): Promise<void> {
  const baseReal = await fs.realpath(resolve(vaultDir))
  let fileReal: string
  try {
    fileReal = await fs.realpath(resolve(filePath))
  } catch {
    // File (or some trailing segment) does not exist yet. Resolve symlinks on
    // the longest existing ancestor so a symlinked folder can't escape the
    // vault for new-file writes. Walk up until a parent exists.
    let existing = resolve(filePath)
    let tail: string[] = []
    // eslint-disable-next-line no-constant-condition
    while (true) {
      try {
        existing = await fs.realpath(existing)
        break
      } catch {
        tail.unshift(basename(existing))
        const parent = dirname(existing)
        if (parent === existing) {
          // Reached the fs root without an existing dir; use the literal root.
          existing = parent
          break
        }
        existing = parent
      }
    }
    fileReal = tail.length ? join(existing, ...tail) : existing
  }
  if (!fileReal.startsWith(baseReal + sep) && fileReal !== baseReal) {
    throw new Error(`Path "${filePath}" is outside vault "${vaultDir}"`)
  }
}
```

Notes:
- Keep the error message byte-for-byte identical to today.
- The existing-path `realpath` loop terminates because `dirname` walks to the
  fs root, which always exists.

**Verify**: `pnpm typecheck` → exit 0.

### Step 2: Tests — symlinked parent escapes are rejected

In `src/main/vault.test.ts`, add (model on the existing `assertInsideVault`
temp-vault cases; create symlinks with `fs.symlink`):

1. **Existing-file symlink inside vault → still validated** (regression guard
   for the existing-path branch): create `vault/real.txt`, then
   `vault/link.txt -> ../outside.txt` is NOT what we want here — instead create
   a file inside the vault and assert `assertInsideVault` accepts it; create a
   file outside the vault and assert it rejects. (These likely already exist —
   if so, skip.)
2. **NEW bug case — symlinked folder escapes for a not-yet-existing target**:
   - `tmpVault = await fs.mkdtemp(...)`
   - `outside = await fs.mkdtemp(...)` (a second temp dir, outside the vault)
   - `await fs.symlink(outside, join(tmpVault, 'link'))`
   - `await expect(assertInsideVault(tmpVault, join(tmpVault, 'link', 'newfile.md'))).rejects.toThrow(/outside vault/)`
3. **Symlinked folder that points back inside the vault is allowed** (ensures
   we don't over-reject legitimate in-vault symlinks):
   - create `vault/sub/`, symlink `vault/link -> sub`, then
     `assertInsideVault(tmpVault, join(tmpVault, 'link', 'newfile.md'))` must
     NOT throw.
4. **Deeply nested non-existent tail under a real vault dir is allowed**:
   `assertInsideVault(tmpVault, join(tmpVault, 'a', 'b', 'c', 'new.md'))` must
   not throw (no part of `a/b/c` exists yet, but the vault root does).

Skip any of 1 that already exist verbatim. Cases 2–4 are the new regressions.

On Windows, symlink creation may require elevated permissions or developer mode.
If `fs.symlink` throws `EPERM` in the test environment, wrap cases 2 and 3 in a
guard: catch the symlink-creation error and `console.warn` + `.skip` only those
two cases, leaving case 4 (no symlink) to run. Do NOT weaken the implementation
if symlinks can't be created in CI — the implementation is still correct.

**Verify**: `pnpm test -- src/main/vault` → all pass (or the two symlink cases
are `.skip`-ed on a platform that can't create symlinks, with case 4 still green).

### Step 3: Confirm IPC characterization tests still pass

The outside-vault error message is unchanged, so the IPC tests should pass as-is.

**Verify**: `pnpm test -- src/main/ipc` → all pass.

### Step 4: Final verification

**Verify**:
- `pnpm typecheck` → exit 0
- `pnpm lint` → exit 0
- `pnpm test` → all pass (full suite).

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `pnpm typecheck` exits 0
- [ ] `pnpm test` exits 0; new symlink-escape regression tests exist (case 2 at
      minimum, unless `.skip`-ed on a no-symlink platform) and pass
- [ ] The error message in `assertInsideVault` is byte-identical to today
      (`grep -n 'is outside vault' src/main/vault.ts` returns the unchanged line)
- [ ] No files outside the in-scope list are modified (`git status`)

## STOP conditions

Stop and report back (do not improvise) if:

- The `assertInsideVault` excerpt doesn't match (someone already changed it).
- The walk-up loop would change behavior for the vault root itself being a
  symlink (the vault root is the `baseReal` — `realpath` is already applied to
  it on line 46; confirm `baseReal` is still `realpath`-ed before comparing. If
  it isn't, STOP — that's a different, larger change).
- A pre-existing `vault.test.ts` or `ipc.test.ts` case fails for a reason other
  than your own edits.

## Maintenance notes

- This is defense-in-depth for the local single-user tool. Symlink attacks
  require a compromised renderer (or a deliberately hostile vault) — low
  likelihood, but the boundary's whole job is to hold under those assumptions.
- A future `fs.realpath` on the BASE (`baseReal`) walking a vault root that is
  itself a symlink is intentional (we resolve it once, then compare). Don't
  "optimize" by caching `baseReal` across calls unless vault-root mutation is
  also handled.
- `assertInsideDirs` (the agent-tool boundary in `anthropic-tools.ts`) has the
  same shape but resolves existing paths only; a similar hardening could be
  applied there in a follow-up if tool calls ever target not-yet-existing
  paths (today they don't).
