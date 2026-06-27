# Plan 174: Remove the dead `useGeneration` hook (re-point its only live import to `generationStore`)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, do NOT edit `plans/README.md` — your
> reviewer maintains the index.
>
> **Drift check (run first)**: `git diff --stat e25bc94..HEAD -- src/renderer/src/streaming/useGeneration.ts src/renderer/src/streaming/useGeneration.test.ts src/renderer/src/components/RunStatusBar.tsx src/renderer/src/components/StreamingPlanView.tsx`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Why this matters

`useGeneration` (`src/renderer/src/streaming/useGeneration.ts`) is dead code.
`App.tsx` was migrated to the multi-run `generationStore` (plan 119), so no
component calls `useGeneration` anymore. The ONLY live references to the module
are:

1. A **type-only** import of `GenStatus` in
   `src/renderer/src/components/RunStatusBar.tsx:3`.
2. A **type-only** import of `GenStatus` in
   `src/renderer/src/components/StreamingPlanView.tsx:2`.
3. The hook's own test file `useGeneration.test.ts`.

`GenStatus` is **already exported** from `src/renderer/src/streaming/generationStore.ts:17`.
So the two consumers can re-point at the real store, and the dead hook + its
test can be deleted. This removes ~96 lines of maintained, tested, but
unreachable stateful code (including its own IPC subscription/cleanup logic)
that misleads readers and risks diverging from the real store.

## Current state

`src/renderer/src/components/RunStatusBar.tsx:3`:
```ts
import type { GenStatus } from '../streaming/useGeneration'
```

`src/renderer/src/components/StreamingPlanView.tsx:2`:
```ts
import type { GenStatus } from '../streaming/useGeneration'
```

`src/renderer/src/streaming/generationStore.ts:17`:
```ts
export type GenStatus = 'idle' | 'drafting' | 'done' | 'error'
```

(`useGeneration.ts:4` exports the identical `GenStatus` type — they are
interchangeable; `generationStore` is the live source.)

`src/renderer/src/streaming/useGeneration.ts` — the whole 96-line file exports
`useGeneration`, `GenStatus`, `GenerationState`. Nothing imports the hook or
`GenerationState`.

Confirm there are no other importers before deleting — the executor runs the
grep in Step 1.

**Repo conventions** (match these):
- Type-only imports use the `import type { … }` syntax (see the two sites).
- The streaming folder houses the live store (`generationStore.ts`), the
  perf-test (`stable-pending.ts`), and (currently) this dead hook.

## Commands you will need

| Purpose   | Command                                            | Expected on success |
|-----------|----------------------------------------------------|---------------------|
| Install   | `pnpm install`                                     | exit 0              |
| Typecheck | `pnpm typecheck`                                   | exit 0, no errors   |
| Tests     | `pnpm test`                                        | all pass            |
| Lint      | `pnpm lint`                                        | exit 0              |

## Scope

**In scope** (the only files you should modify):
- `src/renderer/src/streaming/useGeneration.ts` (DELETE)
- `src/renderer/src/streaming/useGeneration.test.ts` (DELETE)
- `src/renderer/src/components/RunStatusBar.tsx` (one import line)
- `src/renderer/src/components/StreamingPlanView.tsx` (one import line)

**Out of scope** (do NOT touch):
- `generationStore.ts` — `GenStatus` is already exported; no change needed.
- `App.tsx`, `InlineActivity.tsx`, the streaming-perf test, and everything else.
- The docblock comments in `useGeneration.ts` (deleting the file removes them).

## Git workflow

- Branch (already checked out): `advisor/174-remove-dead-usegeneration`
- Commit per logical unit; conventional commit messages (e.g.
  `refactor(streaming): remove dead useGeneration hook`).
- Use `git rm` to delete the two files so the deletion is staged.
- Do NOT push or open a PR — the reviewer does that.

## Steps

### Step 1: Confirm there are no other live importers

Run a ripgrep over `src` for any value (non-type) import from `useGeneration`:

```
rg -n "useGeneration" src
```

Expected results (and ONLY these):
- `src/renderer/src/components/RunStatusBar.tsx:3: import type { GenStatus } ...`
- `src/renderer/src/components/StreamingPlanView.tsx:2: import type { GenStatus } ...`
- `src/renderer/src/streaming/useGeneration.test.ts` (self-references — the file
  that will be deleted)
- `src/renderer/src/streaming/useGeneration.ts` (the definition)
- Possibly a comment/string match in `generationStore.ts` (acceptable).

If ANY other file imports `useGeneration` (the hook) or `GenerationState`,
STOP — the hook is not dead and this plan's premise is wrong.

**Verify**: the `rg` output matches the expected set above.

### Step 2: Re-point the two type imports

- In `src/renderer/src/components/RunStatusBar.tsx:3`, change:
  `import type { GenStatus } from '../streaming/useGeneration'`
  → `import type { GenStatus } from '../streaming/generationStore'`
- In `src/renderer/src/components/StreamingPlanView.tsx:2`, make the identical
  change.

**Verify**: `pnpm typecheck` → exit 0 (proves `GenStatus` resolves from the new
location and no other type was being pulled from `useGeneration`).

### Step 3: Delete the dead hook and its test

```
git rm src/renderer/src/streaming/useGeneration.ts src/renderer/src/streaming/useGeneration.test.ts
```

**Verify**: `pnpm typecheck` → exit 0 (proves nothing else referenced the
deleted module). `pnpm test` → all pass (the deleted test file's tests are
gone, which is intended).

### Step 4: Final verification

**Verify**:
- `rg -n "useGeneration" src` returns NO matches (or only an inert comment in
  `generationStore.ts` if one existed — if so, leave it; if it's a stale
  reference, remove that one comment line too).
- `pnpm typecheck` → exit 0
- `pnpm lint` → exit 0
- `pnpm test` → all pass (the test count drops by however many tests
  `useGeneration.test.ts` had — that is expected; report the before/after
  number in NOTES).

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `pnpm typecheck` exits 0
- [ ] `pnpm test` exits 0
- [ ] `Test-Path src/renderer/src/streaming/useGeneration.ts` is False
- [ ] `Test-Path src/renderer/src/streaming/useGeneration.test.ts` is False
- [ ] `rg -n "from '\.\./streaming/useGeneration'" src` (and the `generationStore`
      variant) — the `useGeneration` form returns zero matches
- [ ] No files outside the in-scope list are modified (`git status` — only the
      two deletions and the two import-line edits)

## STOP conditions

Stop and report back (do not improvise) if:

- The Step 1 `rg` shows a VALUE import of `useGeneration`/`GenerationState`
  anywhere other than the test file (the hook is not actually dead).
- `GenStatus` is NOT exported from `generationStore.ts` (it must be — line 17 —
  but if it was removed, re-pointing the imports fails; STOP rather than
  re-adding the type to `generationStore`).
- A test file OTHER than `useGeneration.test.ts` imports from `useGeneration`
  (that test would need updating first — STOP and report).
- `App.tsx` or any component still references `useGeneration` at runtime.

## Maintenance notes

- After this lands, `generationStore.ts` is the single source for both the
  multi-run state and the `GenStatus` type. Any future "single-run hook" need
  should build on `generationStore`, not resurrect this file.
- If the test count drop is larger than expected, double-check no other test
  file was importing a shared helper from `useGeneration.test.ts` (unlikely,
  but verify).
