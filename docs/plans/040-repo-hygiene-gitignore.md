# Plan 040: Stop tracking build artifacts and agent worktrees (repo hygiene)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat c7dd24c..HEAD -- .gitignore tsconfig.web.tsbuildinfo tsconfig.node.tsbuildinfo`
> If `.gitignore` changed since this plan was written, compare the "Current
> state" section against the live file before proceeding; on a mismatch,
> treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: dx
- **Planned at**: commit `c7dd24c`, 2026-06-25

## Why this matters

Two TypeScript incremental-build cache files (`tsconfig.web.tsbuildinfo`,
`tsconfig.node.tsbuildinfo`) are tracked in git and rewrite on every
`npm run typecheck`, producing spurious diffs in every PR (the current
working tree already shows `M tsconfig.web.tsbuildinfo`). Separately,
`.claude/worktrees/` (full source-tree mirrors created by the agent tooling)
is untracked but not gitignored, so a future `git add .` can sweep a stale
worktree into a commit. Both are pure noise/risk with zero functional value.

## Current state

- `.gitignore` (6 lines):
  ```
  node_modules/
  out/
  dist/
  .DS_Store
  *.log
  examples
  ```
- `git ls-files` shows `tsconfig.web.tsbuildinfo` and `tsconfig.node.tsbuildinfo` are tracked.
- `.claude/worktrees/` exists on disk (multiple full `src/` mirrors) but `git ls-files .claude` returns nothing.
- `vitest.config.ts:17` already excludes `.claude/**` from the test runner, confirming `.claude/` is treated as local state.

## Commands you will need

| Purpose   | Command              | Expected on success  |
| --------- | -------------------- | -------------------- |
| Status    | `git status --short` | clean (after commit) |
| Typecheck | `npm run typecheck`  | exit 0               |
| Tests     | `npm test`           | all pass             |

## Scope

**In scope**:

- `.gitignore`
- Removing the two `*.tsbuildinfo` files from the git index (NOT from disk).

**Out of scope**:

- Any source file.
- `out/` (already ignored). Do not touch tracked source/config.
- Do NOT delete `.claude/worktrees/` from disk — those are live agent worktrees.

## Git workflow

- Branch: `advisor/040-repo-hygiene`
- One commit, conventional style (repo uses `chore:`, `fix:`, `feat:` prefixes — see `git log --oneline -10`). Suggested message:
  `chore: gitignore tsbuildinfo and .claude worktrees`
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Append ignore rules

Append these three lines to `.gitignore` (keep existing entries; add at end):

```
*.tsbuildinfo
.claude/worktrees/
.claude/
```

Rationale: `*.tsbuildinfo` covers both tracked cache files and future project configs. `.claude/` (whole dir) is safe to ignore because it is purely local agent state; if a future need arises to commit a specific `.claude/` file, it can be force-added then. (If you prefer to keep `.claude/settings.json` trackable, use `.claude/worktrees/` and `.claude/*.local.*` instead — but the simpler whole-dir ignore matches the existing `vitest.config.ts` treatment.)

**Verify**: `git check-ignore tsconfig.web.tsbuildinfo .claude/worktrees` prints both paths (exit 0).

### Step 2: Untrack the build cache files (keep on disk)

Run:

```
git rm --cached tsconfig.web.tsbuildinfo tsconfig.node.tsbuildinfo
```

This stages deletion from the index but leaves the files on disk so the next typecheck can reuse them.

**Verify**: `git status --short` shows `D tsconfig.web.tsbuildinfo` and `D tsconfig.node.tsbuildinfo` staged, and the working-tree files still exist (`Test-Path tsconfig.web.tsbuildinfo` → True, or `ls`).

### Step 3: Confirm the worktrees are now ignored

**Verify**: `git status --short` does NOT list anything under `.claude/` as untracked.

### Step 4: Verify the app still builds/tests clean with the cache regenerated

**Verify**:

- `npm run typecheck` → exit 0 (it will regenerate `tsconfig.web.tsbuildinfo` / `tsconfig.node.tsbuildinfo` on disk; they now stay untracked).
- `npm test` → all pass.
- `git status --short` after typecheck shows the two `*.tsbuildinfo` files as ignored (NOT as untracked/addable).

### Step 5: Commit

Stage `.gitignore` and the two cached removals, then commit.

## Done criteria

ALL must hold:

- [ ] `git check-ignore tsconfig.web.tsbuildinfo .claude/worktrees` exits 0 and prints both.
- [ ] `git ls-files | Select-String tsbuildinfo` returns no matches (the files are no longer tracked).
- [ ] `git status --short` is clean immediately after the commit.
- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` exits 0.
- [ ] Only `.gitignore` changed among source/config files (`git show --stat HEAD`).
- [ ] `docs/plans/README.md` status row updated.

## STOP conditions

Stop and report back (do not improvise) if:

- `.gitignore` already contains any of these rules (partial migration in progress — reconcile instead).
- `git rm --cached` reports the files are not tracked (someone already untracked them — skip step 2).
- `npm run typecheck` fails AFTER the change for a reason unrelated to stale cache.

## Maintenance notes

- Future `tsc`/typecheck runs will keep regenerating `*.tsbuildinfo` locally; they simply won't be committable.
- If a collaborator needs to commit a `.claude/` config (e.g. shared agent settings), they must `git add -f` that specific file; the blanket ignore is intentional for now.
