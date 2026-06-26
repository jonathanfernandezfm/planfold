# Plan 092: Make `setH1` recognize CRLF frontmatter when inserting a title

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
- **Category**: bug
- **Planned at**: commit `c49af80`, 2026-06-26

## Why this matters

`renamePlan` updates a plan's `# H1` title in place via `setH1`. When a file has
front­matter but **no** H1 heading, `setH1` tries to insert the new title right
after the frontmatter block — but it matches the frontmatter with a regex that
only accepts Unix `\n` line endings (`/^---\n…\n---\n/`). On Windows, files
saved with CRLF (`\r\n`) line endings — the Git default on Windows, and this is
a Windows-first Electron app — **fail that match**, so the heading is prepended
to the very top of the file *above* the frontmatter instead of after it. That
both misplaces the title and pushes the `---` frontmatter out of position so it
is no longer parsed as frontmatter. The project's own plan-format parser already
gets this right (`parse.ts:4` uses `\r?\n`); this aligns `setH1` with it. One
small regex change plus a regression test.

## Current state

- `src/main/vault.ts:103-108` — `setH1`:

  ```ts
  function setH1(raw: string, title: string): string {
    if (/^#\s+.+$/m.test(raw)) return raw.replace(/^#\s+.+$/m, `# ${title}`)
    const fm = /^---\n[\s\S]*?\n---\n/.exec(raw)
    if (fm) return `${raw.slice(0, fm[0].length)}\n# ${title}\n\n${raw.slice(fm[0].length)}`
    return `# ${title}\n\n${raw}`
  }
  ```

  The frontmatter detector on line 105 uses literal `\n` only. The H1
  replacement on line 104 uses the `m` flag and is line-ending agnostic, so the
  bug is specifically in the **no-H1-but-has-frontmatter** branch.

- For contrast, the canonical frontmatter regex in the parser handles both:
  `src/shared/plan-format/parse.ts:4` — `/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)/`.

- `setH1` is called only from `renamePlan` (`vault.ts:139`):
  `const updated = setH1(raw, title)`.

**Concrete failure**: a CRLF file
`---\r\nstatus: todo\r\n---\r\n\r\njust prose` (frontmatter, no H1) renamed to
"New Title" currently becomes `# New Title\n\n---\r\nstatus: todo\r\n---…` — the
heading lands above the frontmatter, breaking it.

**Repo conventions to match:**

- Co-located Vitest tests in `src/main/vault.test.ts` using a real temp dir
  (`mkdtempSync`) and the real exported functions. The existing `renamePlan`
  tests (search the file for `renamePlan`) are the pattern; match them.
- Mirror the parser's `\r?\n` convention rather than inventing a new one.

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

- `src/main/vault.ts` — the frontmatter regex inside `setH1` only
- `src/main/vault.test.ts` — add a CRLF rename regression test

**Out of scope** (do NOT touch):

- The H1-replacement branch (`vault.ts:104`) — it already works for CRLF.
- `parse.ts` / `serialize.ts` — the parser is already correct; do not change it.
- Any other `vault.ts` function or the IPC layer.
- Normalizing line endings on write — this plan does not re-line-end the file;
  it only fixes *detection* so the heading is placed correctly.

## Git workflow

- Branch: `advisor/092-seth1-crlf`.
- Conventional commits, e.g.
  `fix(vault): detect CRLF frontmatter in setH1 so the H1 is inserted correctly`.
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Allow `\r?` before each newline in the frontmatter detector

In `src/main/vault.ts`, change the frontmatter regex on line 105 from
`/^---\n[\s\S]*?\n---\n/` to allow an optional carriage return before each
newline, matching the parser's convention:

```ts
const fm = /^---\r?\n[\s\S]*?\r?\n---\r?\n/.exec(raw)
```

Leave the surrounding lines (the `.exec`, the `slice` insertion) unchanged —
`fm[0].length` continues to give the exact length of the matched frontmatter
block, so the slice math is correct for both `\n` and `\r\n`.

**Verify**: `npm run typecheck` → exit 0; `npx vitest run src/main/vault.test.ts`
→ all existing tests still pass.

### Step 2: Add a CRLF regression test for `renamePlan`

In `src/main/vault.test.ts`, add a test (inside the `renamePlan` describe block,
or a new one) that writes a **CRLF** file with frontmatter and no H1, renames it,
and asserts the resulting file has the `# Title` heading placed **after** the
frontmatter (i.e. the frontmatter still begins at the very start of the file).
Use the already-imported `writeFileSync` / `readFileSync` / `join` / `dir`:

```ts
it('inserts the H1 after CRLF frontmatter when the file has no heading', async () => {
  const file = join(dir, 'crlf.md')
  writeFileSync(file, '---\r\nstatus: todo\r\n---\r\n\r\njust prose')
  const dest = await renamePlan(dir, file, 'New Title')
  const out = readFileSync(dest, 'utf8')
  // Frontmatter must still be at the very top …
  expect(out.startsWith('---')).toBe(true)
  // … and the new H1 must appear after the closing fence, not above it.
  const fenceEnd = out.indexOf('---', 3)
  expect(out.indexOf('# New Title')).toBeGreaterThan(fenceEnd)
})
```

(If `renamePlan` is not yet imported in this test file, it is exported from
`./vault` alongside the other functions at `vault.test.ts:6-15`.)

**Verify**: `npx vitest run src/main/vault.test.ts` → all pass, including the new
test. As a sanity check, temporarily revert Step 1 and confirm this new test
**fails** (the H1 lands before the frontmatter), then re-apply Step 1.

## Test plan

- New test in `src/main/vault.test.ts`: renaming a CRLF, no-H1, has-frontmatter
  file places the new `# Title` after the frontmatter fence — the regression
  guard for this bug.
- Existing `renamePlan` tests (LF files, files that already have an H1) must
  remain green — the change must not affect them.
- Verification: `npm test` → all pass.

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0
- [ ] `npm test` exits 0; the new CRLF rename test exists and passes
- [ ] `npm run build` exits 0
- [ ] The frontmatter regex in `setH1` uses `\r?\n` (not bare `\n`)
- [ ] No files outside the in-scope list are modified (`git status`)
- [ ] `docs/plans/README.md` status row for 092 updated

## STOP conditions

Stop and report back (do not improvise) if:

- `setH1` no longer matches the "Current state" excerpt (it was refactored since
  this plan was written).
- The new test still fails after Step 1 — that would mean the slice insertion
  also needs adjusting; re-read `setH1` and report what you find rather than
  guessing.
- You find other `\n`-only frontmatter regexes elsewhere in `src/main` that
  would need the same fix — note them in your report (they may warrant a
  follow-up), but do NOT change files outside this plan's scope.

## Maintenance notes

- The deeper consistency point: `src/main/vault.ts` should treat line endings
  the way `src/shared/plan-format/parse.ts` does (`\r?\n`). If more frontmatter
  manipulation is added to `vault.ts` later, reuse the `\r?\n` convention.
- A reviewer should check there is no longer any bare `\n`-only frontmatter
  match in `vault.ts` (`grep -n "---\\\\n" src/main/vault.ts`).
- Deferred out of scope: normalizing a file's line endings on write. This plan
  fixes placement only; it intentionally preserves the file's existing CRLF/LF
  style.
