# Plan 171: Bound tool execution — cap `toolGrep` regex cost and `toolRead` file size

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, do NOT edit `plans/README.md` — your
> reviewer maintains the index.
>
> **Drift check (run first)**: `git diff --stat e25bc94..HEAD -- src/main/agent/anthropic-tools.ts`
> If the file changed since this plan was written, compare the "Current state"
> excerpts against the live code before proceeding; on a mismatch, treat it as
> a STOP condition.

## Why this matters

The shared `executeTool` (used by BOTH API backends — `openai-tools.ts` just
re-exports it from `anthropic-tools.ts`) takes model-controlled input and runs
on the Electron main thread. Two cost vectors are unbounded today:

1. **`toolGrep` builds `new RegExp(input.pattern)` and runs `re.test(line)` on
   every line of every matched file with no timeout.** A catastrophic pattern
   (e.g. `^(a+)+$`) against a moderately long line hangs the main process for
   tens of seconds to minutes — freezing the window, stalling IPC, and blocking
   cancel (which is a main-thread handler). The pattern is model-controlled and
   indirectly file-content-controlled (a prompt-injection vector via tool
   results).
2. **`toolRead` does `await fs.readFile(p, 'utf8')` on the full file, then
   slices to `MAX_FILE_CHARS` (100 000).** A multi-GB file (logs, data dumps,
   minified bundles inside `contextDirs`) is fully materialized as a UTF-8
   string before truncation — easily 2–4× file size in heap. Worst case the main
   process OOMs; common case it spikes memory and GC-pauses the UI.

Both are defensive bounds; they cannot break well-formed, reasonably-sized tool
calls.

## Current state

`src/main/agent/anthropic-tools.ts:36-38` — the caps that exist today:

```ts
const MAX_FILE_CHARS = 100_000
const MAX_RESULTS = 200
const IGNORE = ['**/node_modules/**', '**/.git/**']
```

`src/main/agent/anthropic-tools.ts:50-54` — `toolRead` reads fully then slices:

```ts
async function toolRead(dirs: string[], input: Record<string, unknown>): Promise<string> {
  const p = assertInsideDirs(dirs, String(input.file_path ?? ''))
  const text = await fs.readFile(p, 'utf8')
  return text.length > MAX_FILE_CHARS ? text.slice(0, MAX_FILE_CHARS) + '\n…[truncated]' : text
}
```

`src/main/agent/anthropic-tools.ts:65-84` — `toolGrep`:

```ts
async function toolGrep(dirs: string[], input: Record<string, unknown>): Promise<string> {
  let re: RegExp
  try { re = new RegExp(String(input.pattern ?? '')) } catch { return '(invalid regex)' }
  const root = input.path ? assertInsideDirs(dirs, String(input.path)) : dirs[0]
  const files = await fg('**/*', { cwd: root, absolute: true, onlyFiles: true, ignore: IGNORE })
  const out: string[] = []
  for (const f of files) {
    try { assertInsideDirs(dirs, f) } catch { continue }
    let text: string
    try { text = await fs.readFile(f, 'utf8') } catch { continue }
    const lines = text.split('\n')
    for (let i = 0; i < lines.length; i++) {
      if (re.test(lines[i])) {                 // <-- unbounded backtracking
        out.push(`${f}:${i + 1}:${lines[i]}`)
        if (out.length >= MAX_RESULTS) return out.join('\n')
      }
    }
  }
  return out.join('\n') || '(no matches)'
}
```

`src/main/agent/openai-tools.ts:1-3` — re-exports `executeTool`/`assertInsideDirs`,
so editing `anthropic-tools.ts` fixes both API backends. The CLI backends do
NOT use this module (they spawn the CLIs which have their own tooling).

**Repo conventions** (match these):
- Tool functions return a string result on success OR a human-readable error
  string (never throw — see `executeTool`'s try/catch at lines 87-99 which
  converts any throw into `Error: <message>`). New guard failures should follow
  the same convention: return e.g. `'(pattern too complex)'` or
  `'(file too large: <N> bytes; limit <M>)'`.
- No new dependencies. Use Node built-ins only.

## Commands you will need

| Purpose   | Command                                            | Expected on success |
|-----------|----------------------------------------------------|---------------------|
| Install   | `pnpm install`                                     | exit 0              |
| Typecheck | `pnpm typecheck`                                   | exit 0, no errors   |
| Tests     | `pnpm test -- src/main/agent/anthropic-tools`      | all pass            |
| Lint      | `pnpm lint`                                        | exit 0              |

## Suggested executor toolkit

Run the tool functions against temp dirs in tests via `fs.mkdtemp` + `fs.writeFile`.
Model on the existing `anthropic-tools.test.ts` cases (they already exercise
`assertInsideDirs` and the three tools against temp files).

## Scope

**In scope** (the only files you should modify):
- `src/main/agent/anthropic-tools.ts`
- `src/main/agent/anthropic-tools.test.ts`

**Out of scope** (do NOT touch):
- `src/main/agent/openai-tools.ts` (pure re-export; nothing to change).
- `assertInsideDirs` — leave the boundary logic untouched.
- The CLI backends and `src/main/agent/runner.ts`.
- Any worker-thread / `worker_threads` rewrite — out of scope; this plan uses
  in-process safeguards only. (A worker-thread offload is a valid follow-up but
  explicitly deferred.)

## Git workflow

- Branch (already checked out): `advisor/171-bound-tool-execution`
- Commit per logical unit; conventional commit messages.
- Do NOT push or open a PR — the reviewer does that.

## Steps

### Step 1: Add size + complexity constants

At the top of `anthropic-tools.ts`, next to the existing caps, add:

```ts
/** Reject files larger than this before allocating (toolRead/toolGrep). */
const MAX_FILE_BYTES = 5 * 1024 * 1024 // 5 MB
/** Reject regex patterns longer than this (cheap DoS / complexity guard). */
const MAX_PATTERN_LEN = 500
/** Truncate each line before regex matching to bound worst-case backtracking. */
const MAX_LINE_CHARS = 10_000
```

Keep `MAX_FILE_CHARS` (the post-read truncation cap for `toolRead`'s output).

**Verify**: `pnpm typecheck` → exit 0.

### Step 2: `toolRead` — size-guard before full read

Rewrite `toolRead` so it `fs.stat`s first and rejects oversized files without
allocating the whole buffer:

```ts
async function toolRead(dirs: string[], input: Record<string, unknown>): Promise<string> {
  const p = assertInsideDirs(dirs, String(input.file_path ?? ''))
  const stat = await fs.stat(p)
  if (stat.size > MAX_FILE_BYTES) {
    return `(file too large: ${stat.size} bytes; limit ${MAX_FILE_BYTES} bytes)`
  }
  const text = await fs.readFile(p, 'utf8')
  return text.length > MAX_FILE_CHARS ? text.slice(0, MAX_FILE_CHARS) + '\n…[truncated]' : text
}
```

**Verify**: `pnpm test -- src/main/agent/anthropic-tools` → existing tests still pass.

### Step 3: `toolGrep` — pattern length guard + line truncation + per-file size guard

Edit `toolGrep`:

1. After constructing the regex, reject patterns longer than `MAX_PATTERN_LEN`:
   ```ts
   const patternStr = String(input.pattern ?? '')
   if (patternStr.length > MAX_PATTERN_LEN) return '(pattern too complex)'
   let re: RegExp
   try { re = new RegExp(patternStr) } catch { return '(invalid regex)' }
   ```
2. Inside the file loop, `fs.stat` each file and `continue` (skip) files larger
   than `MAX_FILE_BYTES` — do not read them. This bounds heap and match time.
3. Before `re.test(lines[i])`, truncate the line:
   ```ts
   const line = lines[i].length > MAX_LINE_CHARS ? lines[i].slice(0, MAX_LINE_CHARS) : lines[i]
   if (re.test(line)) {
     out.push(`${f}:${i + 1}:${line}`)
     ...
   }
   ```
   (Push the truncated `line` so the result string is also bounded.)

Leave `MAX_RESULTS`, `assertInsideDirs`, and the IGNORE globs unchanged.

**Verify**: `pnpm typecheck` and `pnpm test -- src/main/agent/anthropic-tools` → all pass.

### Step 4: Tests — add guard regressions

In `anthropic-tools.test.ts`, add (model on existing cases that create a temp
dir and call `executeTool(dirs, name, input)`):

1. **`toolRead` rejects an oversized file**: create a temp file, write
   `MAX_FILE_BYTES + 1` bytes (e.g. `'x'.repeat(MAX_FILE_BYTES + 1)`), call
   `executeTool(dirs, 'Read', { file_path: p })`, assert the result starts with
   `(file too large:`. (Import `MAX_FILE_BYTES` — if it isn't exported, assert
   on the literal prefix `(file too large:` only; do not export the constant
   just for the test.)
2. **`toolGrep` rejects an oversized pattern**: call `executeTool(dirs, 'Grep', { pattern: 'a'.repeat(600) })`,
   assert result === `'(pattern too complex)'`.
3. **`toolGrep` truncates lines and still matches**: write a file with one line
   containing the needle `'needle'` padded to > `MAX_LINE_CHARS` chars (e.g.
   `'x'.repeat(20_000) + ' needle'`), call `executeTool(dirs, 'Grep', { pattern: 'needle', path: tempDir })`,
   assert the result contains `needle` and that the matched line in the result
   is ≤ `MAX_LINE_CHARS + small` chars (i.e. it was truncated). A simple
   `expect(result).toContain('needle')` plus asserting the result line length
   is bounded is sufficient.
4. **`toolGrep` skips oversized files without throwing**: place a file > 5 MB in
   the temp dir alongside a small matching file; assert the small file's match
   is returned and the oversized file produces no error (result does not
   contain `Error:`).

Do NOT write a test that actually triggers a 60-second ReDoS — the line
truncation guard is what prevents it; assert the guard (Step 4 test 3 covers
truncation). If you want a direct ReDoS-safety assertion, use a catastrophic
pattern (`^(a+)+$`) against a 10 000-char line of `a`s and assert
`executeTool` returns within a couple seconds (wrap in a `Promise` + timeout
guard that fails the test if it exceeds, say, 5 seconds).

**Verify**: `pnpm test -- src/main/agent/anthropic-tools` → all pass, including new tests.

### Step 5: Final verification

**Verify**:
- `pnpm typecheck` → exit 0
- `pnpm lint` → exit 0
- `pnpm test` → all pass (full suite).

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `pnpm typecheck` exits 0
- [ ] `pnpm test` exits 0; new guard tests exist and pass
- [ ] `toolRead` calls `fs.stat` and returns the `(file too large:` string for
      files > `MAX_FILE_BYTES` without allocating the full buffer
      (`grep -n "stat(p)" src/main/agent/anthropic-tools.ts` returns a match)
- [ ] `toolGrep` has a `MAX_PATTERN_LEN` check, a per-file size skip, and a
      `lines[i].slice(0, MAX_LINE_CHARS)` (or equivalent) before `re.test`
- [ ] No files outside the in-scope list are modified (`git status`)

## STOP conditions

Stop and report back (do not improvise) if:

- The code at the locations in "Current state" doesn't match the excerpts.
- An existing `anthropic-tools.test.ts` case starts failing because of the new
  size guards AND the test uses a >5 MB fixture (if so, the test fixture itself
  may need to shrink — but STOP and report rather than silently editing test
  expectations to make it pass).
- The ReDoS-timeout test is flaky in CI (report it; drop just that assertion
  with a `.skip` + comment rather than weakening the guard).

## Maintenance notes

- The caps (`MAX_FILE_BYTES`, `MAX_PATTERN_LEN`, `MAX_LINE_CHARS`) are
  deliberately conservative. If real-world `Grep` usage shows false "too
  complex" rejections, raise `MAX_PATTERN_LEN` — never remove the guard.
- A future plan to move `executeTool` into a `worker_threads` worker would make
  the main thread immune to runaway regex; the in-process guards here remain
  valuable as defense-in-depth even after that.
- The CLI backends (`claude`/`codex`/`opencode`) have their own tool cost
  management and are unaffected.
