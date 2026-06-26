# Plan 091: Read vault plan files in parallel in `listPlans`

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan in
> `docs/plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat c49af80..HEAD -- src/main/vault.ts`
> If `src/main/vault.ts` changed since this plan was written, compare the
> "Current state" excerpt against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P3
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: perf
- **Planned at**: commit `c49af80`, 2026-06-26

## Why this matters

`listPlans` reads every `.md` file in the vault **one at a time** in a
sequential `for … await` loop. The renderer calls it through `refresh()` after
*every* mutation (create/rename/move/delete/status change and on generation
completion — see `App.tsx`, 12 call sites), so the cost is paid constantly, not
just at startup. For a vault with N plans the function blocks on N round-trips of
disk latency in series when they could overlap. The reads are independent and
the result is sorted at the end, so parallelizing them with `Promise.all` is a
behavior-preserving win that scales the refresh from O(N) serial I/O to a single
batched wait. This is a small, low-risk change with a clear before/after.

## Current state

- `src/main/vault.ts:29-42` — `listPlans` walks the tree into `files`, then reads
  and parses each file sequentially:

  ```ts
  export async function listPlans(vaultDir: string): Promise<VaultEntry[]> {
    const files: string[] = []
    await walk(vaultDir, files)
    const entries: VaultEntry[] = []
    for (const file of files) {
      const raw = await fs.readFile(file, 'utf8')
      const { meta, blocks } = parsePlan(raw)
      const relPath = relative(vaultDir, file).split(sep).join('/')
      const parts = relPath.split('/')
      const folder = parts.length > 1 ? parts.slice(0, -1).join('/') : ''
      entries.push({ path: file, relPath, folder, title: titleOf(blocks, file), status: meta.status })
    }
    return entries.sort((a, b) => a.relPath.localeCompare(b.relPath))
  }
  ```

  Note the final `.sort(...)` — output order is determined by the sort, **not**
  by read order, so reading in parallel cannot change the result.

- `walk` (`vault.ts:9-17`) collects file paths; `titleOf` (`vault.ts:19-27`)
  derives the title from parsed blocks. Neither changes.

- `fs` is `import { promises as fs } from 'fs'` (`vault.ts:1`).

**Repo conventions to match:**

- Co-located Vitest tests (`src/main/vault.test.ts`) use a real temp dir
  (`mkdtempSync`) and assert on `listPlans` output. Match that style; do not
  introduce mocks.
- Keep the same `VaultEntry` shape and the final sort exactly as-is.

## Commands you will need

| Purpose   | Command                                  | Expected on success |
| --------- | ---------------------------------------- | ------------------- |
| Typecheck | `npm run typecheck`                      | exit 0, no errors   |
| One file  | `npx vitest run src/main/vault.test.ts`  | all pass            |
| Tests     | `npm test`                               | all pass            |
| Build     | `npm run build`                          | exit 0              |

Run from repo root `E:\development\projects\planfold`; npm only.

## Scope

**In scope** (the only files you should modify):

- `src/main/vault.ts` — rewrite the body of `listPlans` only
- `src/main/vault.test.ts` — add one ordering/parallelism assertion

**Out of scope** (do NOT touch):

- `walk`, `titleOf`, `assertInsideVault`, `readPlan`, `writePlan`, or any other
  exported function — only `listPlans`'s internal loop changes.
- The `VaultEntry` type (`src/shared/ipc.ts`) and the final sort behavior.
- The IPC handler in `src/main/index.ts`.

## Git workflow

- Branch: `advisor/091-parallelize-listplans`.
- Conventional commits, e.g.
  `perf(vault): read plan files in parallel in listPlans`.
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Replace the sequential loop with a parallel map

Rewrite the body of `listPlans` (`vault.ts:29-42`) so the per-file work runs
concurrently via `Promise.all`, then sort exactly as before. Each file's
mapping is pure given its `raw` contents, so it moves cleanly into the map
callback:

```ts
export async function listPlans(vaultDir: string): Promise<VaultEntry[]> {
  const files: string[] = []
  await walk(vaultDir, files)
  const entries = await Promise.all(
    files.map(async (file): Promise<VaultEntry> => {
      const raw = await fs.readFile(file, 'utf8')
      const { meta, blocks } = parsePlan(raw)
      const relPath = relative(vaultDir, file).split(sep).join('/')
      const parts = relPath.split('/')
      const folder = parts.length > 1 ? parts.slice(0, -1).join('/') : ''
      return { path: file, relPath, folder, title: titleOf(blocks, file), status: meta.status }
    })
  )
  return entries.sort((a, b) => a.relPath.localeCompare(b.relPath))
}
```

The logic inside the callback is identical to the old loop body; only the
control flow changed (parallel map + collect, instead of push-in-loop). The
return type annotation `: Promise<VaultEntry>` on the callback keeps the
`Promise.all` result typed as `VaultEntry[]`.

**Verify**:
- `npm run typecheck` → exit 0.
- `npx vitest run src/main/vault.test.ts` → all existing `listPlans` tests still
  pass (same output, same sort).

### Step 2: Add a test that locks the ordering with many files

In `src/main/vault.test.ts`, inside the existing `describe('listPlans', …)`
block (after the current tests, ~line 58), add a test that writes several files
out of alphabetical order and asserts the result is still sorted by `relPath` —
this guards that parallel reads do not leak read-order into the output:

```ts
it('returns entries sorted by relPath regardless of read order', async () => {
  for (const name of ['zeta', 'alpha', 'mid', 'beta']) {
    writeFileSync(join(dir, `${name}.md`), `---\nstatus: todo\n---\n\n# ${name}`)
  }
  const entries = await listPlans(dir)
  expect(entries.map((e) => e.relPath)).toEqual([
    'alpha.md',
    'beta.md',
    'mid.md',
    'zeta.md'
  ])
})
```

`writeFileSync`, `join`, and `dir` are already imported / set up at the top of
the test file (`vault.test.ts:1-24`).

**Verify**: `npx vitest run src/main/vault.test.ts` → all pass, including the new
test.

## Test plan

- New test in `src/main/vault.test.ts`: writing four files in non-alphabetical
  order yields entries sorted by `relPath`. This confirms the parallel reads do
  not change result ordering (the behavior-preservation guard).
- Existing `listPlans` tests (titles, status, folder, dotfile-skipping,
  no-H1 fallback) must remain green — they assert the per-entry mapping that the
  change preserves.
- Verification: `npm test` → all pass.

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0
- [ ] `npm test` exits 0; the new ordering test exists and passes
- [ ] `npm run build` exits 0
- [ ] `listPlans` uses `Promise.all(files.map(...))` — no `for … of files` loop
      with an `await fs.readFile` inside it remains in `listPlans`
- [ ] No files outside the in-scope list are modified (`git status`)
- [ ] `docs/plans/README.md` status row for 091 updated

## STOP conditions

Stop and report back (do not improvise) if:

- `listPlans` no longer matches the "Current state" excerpt (e.g. it gained
  per-file side effects, caching, or a different return shape since this plan
  was written).
- An existing `vault.test.ts` assertion fails after Step 1 — that means the
  mapping changed observable output; do not "fix" the test, re-read the diff.
- You discover `listPlans` is being relied on to read files strictly in walk
  order somewhere (it is not, given the final sort, but if a caller assumes it,
  STOP).

## Maintenance notes

- `Promise.all` reads all files concurrently. For an extremely large vault
  (thousands of files) this could spike open file descriptors; if that ever
  becomes a problem, bound the concurrency (e.g. a small pool) rather than
  reverting to a serial loop. Not a concern at the current scale.
- A reviewer should confirm a single rejected read still rejects the whole
  `listPlans` call (same as today — the old loop also threw on the first failing
  `readFile`). Behavior on a mid-walk file deletion is unchanged.
- This pairs naturally with plan 050 (renderer-side refresh debouncing): 050
  reduces how *often* `listPlans` runs; this reduces how *long* each run takes.
