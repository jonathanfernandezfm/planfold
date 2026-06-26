# Plan 090: Escape quotes in fork-block attributes so questions round-trip without data loss

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan in
> `docs/plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat c49af80..HEAD -- src/shared/plan-format/serialize.ts src/shared/plan-format/parse.ts`
> If either in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: bug
- **Planned at**: commit `c49af80`, 2026-06-26

## Why this matters

A `fork` block's question is serialized as a double-quoted attribute
(`:::fork{q="..."}`) but the value is **not escaped**, and the parser reads it
with a regex that stops at the first `"`. So a perfectly ordinary decision
question that contains a quotation mark — e.g. `Enable "strict" mode?` —
**silently loses everything from the first quote onward** when the plan is
written to disk and read back. Because planfold re-parses the document on every
edit/stream and writes it back, this is live data corruption a user can hit by
typing a normal question. The fix is small and contained: escape on the way out,
unescape on the way in, and lock it with a round-trip test.

## Current state

Two files are involved. Both are at commit `c49af80`.

- `src/shared/plan-format/serialize.ts` — turns a `PlanDoc` back into Markdown.
  The fork branch (lines 15–22) emits the question **verbatim**:

  ```ts
  case 'fork': {
    const head = block.question ? `:::fork{q="${block.question}"}` : ':::fork'
    const options = block.options.map((o) =>
      `- option(id=${o.id}${o.selected ? ', selected' : ''}) ${o.text}`.trimEnd()
    )
    const why = block.why ? [`why: ${block.why}`] : []
    return [head, ...options, ...why, ':::'].join('\n')
  }
  ```

- `src/shared/plan-format/parse.ts` — `parseAttrs` (lines 50–57) reads the
  `{...}` attribute block. The quoted-value alternative `"([^"]*)"` matches up to
  the **first** closing quote:

  ```ts
  function parseAttrs(s: string | undefined): Record<string, string> {
    const out: Record<string, string> = {}
    if (!s) return out
    const re = /(\w+)\s*=\s*(?:"([^"]*)"|([^,\s]+))/g
    let m: RegExpExecArray | null
    while ((m = re.exec(s))) out[m[1]] = m[2] ?? m[3]
    return out
  }
  ```

  > **Reconciliation note (2026-06-26)**: since this plan was first written,
  > plan 071 landed comma-separated attributes (e.g.
  > `:::code{lang=ts,title="useAuth signature"}`), so the **bare-token**
  > alternative changed from `(\S+)` to `([^,\s]+)`. The excerpt above and
  > Step 2 below reflect the **current** code. The quoted-value branch
  > (`"([^"]*)"`) — the only part this plan fixes — is unchanged. You MUST keep
  > the bare-token branch as `[^,\s]+`; do not revert it to `\S+`, or the
  > `code` block's comma-separated-attribute tests will break.

  The fork question is read from `attrs.q` (search for `attrs.q ?? ''`).

**Concrete failure**: a fork block with `question = 'Enable "strict" mode?'`
serializes to `:::fork{q="Enable "strict" mode?"}`. On re-parse, `parseAttrs`
matches `q="Enable "` and yields `question = 'Enable '` — the rest is lost.

**Repo conventions to match:**

- Pure functions, no external deps; co-located Vitest tests
  (`describe`/`it`/`expect`). See `src/shared/plan-format/roundtrip.test.ts` for
  the round-trip test style and `src/shared/plan-format/parse.test.ts` /
  `serialize.test.ts` for unit-test style.
- Keep the escape scheme minimal and symmetric — serialize and parse must be
  exact inverses.

## Commands you will need

| Purpose   | Command                                                       | Expected on success |
| --------- | ------------------------------------------------------------- | ------------------- |
| Typecheck | `npm run typecheck`                                           | exit 0, no errors   |
| One file  | `npx vitest run src/shared/plan-format/roundtrip.test.ts`     | all pass            |
| Tests     | `npm test`                                                    | all pass            |
| Build     | `npm run build`                                               | exit 0              |

Run from repo root `E:\development\projects\planfold`. Package manager is
**npm** (lockfile `package-lock.json`); do not use pnpm.

## Scope

**In scope** (the only files you should modify):

- `src/shared/plan-format/serialize.ts` (escape the question)
- `src/shared/plan-format/parse.ts` (unescape in `parseAttrs`)
- `src/shared/plan-format/serialize.test.ts` (add an escaping assertion — create
  if it does not already exist; if it exists, append a test)
- `src/shared/plan-format/roundtrip.test.ts` (add a round-trip assertion)

**Out of scope** (do NOT touch):

- The `FORK_OPEN` / `DIAGRAM_OPEN` regexes (`parse.ts:20-21`). They capture the
  attribute block with `\{([^}]*)\}`, so a literal `}` **inside** the question is
  a separate, deeper limitation — see "Known limitation" below. This plan fixes
  the quote case only; do NOT attempt to also fix `}` here.
- The `diagram` block, task lines, or any other block kind.
- `src/main/vault.ts` and the renderer components.

## Git workflow

- Branch: `advisor/090-fork-attribute-escaping`.
- Conventional commits (see `git log --oneline`), e.g.
  `fix(plan-format): escape quotes in fork question so it round-trips`.
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Add a small escape helper and use it when serializing

In `src/shared/plan-format/serialize.ts`, add a private helper above
`serializeBlock` and use it in the fork branch. The helper escapes backslash
first (so the unescape is unambiguous), then the double quote:

```ts
/** Escape a value for use inside a double-quoted attribute (`q="..."`). */
function escapeAttr(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}
```

Then change the fork head line (currently `serialize.ts:16`) to:

```ts
const head = block.question ? `:::fork{q="${escapeAttr(block.question)}"}` : ':::fork'
```

Leave the rest of the fork branch unchanged.

**Verify**: `npm run typecheck` → exit 0.

### Step 2: Unescape escaped quotes when parsing attributes

In `src/shared/plan-format/parse.ts`, update `parseAttrs` (lines 50–57) so the
quoted-value branch consumes escaped characters and then unescapes them. The new
quoted alternative is `"((?:\\.|[^"\\])*)"` — "any escaped char, or any char
that is neither a quote nor a backslash". **Keep the bare-token alternative as
`[^,\s]+`** (do NOT change it to `\S+` — that would break comma-separated
attributes like `lang=ts,title="…"`). Unescape the captured group by replacing
`\<char>` with `<char>`:

```ts
function parseAttrs(s: string | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  if (!s) return out
  const re = /(\w+)\s*=\s*(?:"((?:\\.|[^"\\])*)"|([^,\s]+))/g
  let m: RegExpExecArray | null
  while ((m = re.exec(s))) {
    const raw = m[2] ?? m[3]
    out[m[1]] = m[2] !== undefined ? raw.replace(/\\(.)/g, '$1') : raw
  }
  return out
}
```

Note: only the **quoted** alternative (`m[2]`) is unescaped; the bare-token
alternative (`m[3]`, e.g. `kind=flow`) is taken verbatim, exactly as today.

**Verify**: `npm run typecheck` → exit 0; then `npm test` → all existing tests
still pass (no regression in `parse.test.ts` / `serialize.test.ts` /
`roundtrip.test.ts`).

### Step 3: Add a round-trip test for a quoted question

In `src/shared/plan-format/roundtrip.test.ts`, add a test that builds a doc
with a fork question containing both a double quote and a backslash, serializes
it, re-parses it, and asserts the blocks are unchanged. Model it on the existing
fixed-point test (lines 10–15):

```ts
import type { PlanDoc } from './types'

it('round-trips a fork question containing quotes and backslashes', () => {
  const doc: PlanDoc = {
    meta: { status: 'todo' },
    blocks: [
      {
        kind: 'fork',
        question: 'Enable "strict" mode (path C:\\src)?',
        options: [
          { id: 'a', text: 'Yes', selected: true },
          { id: 'b', text: 'No', selected: false }
        ]
      }
    ]
  }
  const reparsed = parsePlan(serializePlan(doc))
  expect(reparsed.blocks).toEqual(doc.blocks)
})
```

Add `parsePlan` / `serializePlan` are already imported at the top of the file.
You must add the `import type { PlanDoc } from './types'` line if it is not
already present.

**Verify**: `npx vitest run src/shared/plan-format/roundtrip.test.ts` → all
pass, including the new test. Confirm the new test **fails** if you temporarily
revert Step 1's `escapeAttr` call (sanity check that it actually guards the bug),
then re-apply Step 1.

### Step 4: Add a focused serialize unit assertion (optional but recommended)

If `src/shared/plan-format/serialize.test.ts` exists, append a test asserting
the escaped output shape; if it does not exist, create it with this single test:

```ts
import { describe, it, expect } from 'vitest'
import { serializeBlock } from './serialize'

describe('serializeBlock fork escaping', () => {
  it('escapes a double quote in the question', () => {
    const out = serializeBlock({
      kind: 'fork',
      question: 'Use "strict"?',
      options: []
    })
    expect(out.split('\n')[0]).toBe(':::fork{q="Use \\"strict\\"?"}')
  })
})
```

**Verify**: `npx vitest run src/shared/plan-format/serialize.test.ts` → all pass.

## Test plan

- New round-trip test in `roundtrip.test.ts`: a fork question containing `"` and
  `\` survives parse→serialize→parse intact. This is the regression guard for the
  reported bug.
- New (or appended) unit test in `serialize.test.ts`: the serialized head line
  contains `\"` for an embedded quote.
- Existing tests (`parse.test.ts`, `serialize.test.ts`, `roundtrip.test.ts`)
  must remain green — they cover the unquoted/bare-token paths the change must
  not disturb.
- Verification: `npm test` → all pass, including the new test(s).

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0
- [ ] `npm test` exits 0; the new round-trip test for a quoted fork question
      exists and passes
- [ ] `npm run build` exits 0
- [ ] `serialize.ts` routes the fork question through `escapeAttr`, and
      `parseAttrs` unescapes the quoted branch
- [ ] No files outside the in-scope list are modified (`git status`)
- [ ] `docs/plans/README.md` status row for 090 updated

## STOP conditions

Stop and report back (do not improvise) if:

- The `serialize.ts` fork branch or `parse.ts` `parseAttrs` no longer matches
  the "Current state" excerpts (the format changed since this plan was written).
- A new block kind has been added that also relies on `parseAttrs` and your
  change alters its parsing in an existing test — re-read before forcing it.
- You find the fix would require changing the `FORK_OPEN` regex to handle a `}`
  inside the question — that is explicitly out of scope; STOP and report rather
  than expanding the change.

## Maintenance notes

- **Known limitation deliberately left unfixed**: a literal `}` or a newline
  inside a fork question still breaks parsing, because `FORK_OPEN`
  (`parse.ts:20`) captures the attribute block with `\{([^}]*)\}` on a single
  line. Questions containing `}` are rare; fixing it properly means changing the
  open-fence grammar and is a larger, separate change. If a user reports a
  truncated question that does **not** involve a `"`, this is the cause.
- A reviewer should confirm the escape (`escapeAttr`) and unescape
  (`replace(/\\(.)/g, '$1')`) are exact inverses, including for a trailing
  backslash and for a value that is only `\"`.
- When the multi-block-type work (plan 071) lands and adds more attribute-bearing
  fences, those serializers should reuse `escapeAttr` for any free-text
  attribute value rather than re-introducing raw interpolation.
