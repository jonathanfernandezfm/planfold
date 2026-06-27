# Plan 173: plan-format hardening — fix `normalizeMeta` status default and add a `serializeBlock` exhaustiveness guard

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, do NOT edit `plans/README.md` — your
> reviewer maintains the index.
>
> **Drift check (run first)**: `git diff --stat e25bc94..HEAD -- src/shared/plan-format/parse.ts src/shared/plan-format/serialize.ts`
> If either file changed since this plan was written, compare the "Current
> state" excerpts against the live code before proceeding; on a mismatch,
> treat it as a STOP condition.

## Why this matters

The plan-format parse/serialize layer is the data-trust boundary — it is what
the whole product exists to round-trip. Two small, independent correctness gaps
live there today:

1. **`normalizeMeta` does not actually default `status` to `'todo'`.** The
   spread is `{ status: 'todo', ...data }`, so when `data.status` is present
   but non-string (e.g. a frontmatter `status: 0` or `status: true`, both
   produced by `parseFrontmatter`'s coercion), `...data` overrides the default
   with the non-string value. `PlanMeta.status` is typed `string`, so the type
   layer lies about the runtime — any `if (meta.status === 'doing')` branch
   silently misclassifies, and `serializePlan` re-emits the wrong value.
2. **`serializeBlock` has no exhaustiveness guard.** The `switch (block.kind)`
   covers all 12 kinds but has no `default`. If a `Block` arrives from
   `JSON.parse` (persisted renderer state, a hand-edited plan, a future
   migration) with an unknown kind, the function returns `undefined`, and
   `serializeBody`'s `.join('\n\n')` coerces it to the literal string
   `"undefined"` — silently corrupting the vault file.

Both are one-line fixes with trivial tests. This plan is deliberately narrow:
it does NOT touch attribute-brace escaping (handled by a separate concurrent
plan) or fence parsing.

## Current state

`src/shared/plan-format/parse.ts:287-292`:

```ts
function normalizeMeta(data: Record<string, unknown>): PlanMeta {
  if (typeof data.status !== 'string') {
    return { status: 'todo', ...data }   // <-- BUG: ...data overrides status
  }
  return data as PlanMeta
}
```

`parseFrontmatter` (`parse.ts:17-32`) coerces `true`/`false`/numbers, so
`status: 42` arrives here as `data.status === 42` (a number, non-string) and
gets spread back into the result.

`src/shared/plan-format/serialize.ts:16-98` — `serializeBlock`'s `switch`
ends at the `tasks` case (line 90-96) with no `default` arm.
`serializeBody` (line 100-102) does `blocks.map(serializeBlock).join('\n\n')`,
so an `undefined` return becomes `"undefined"`.

`src/shared/plan-format/types.ts:59-77` — the `Block` union (12 kinds). There
is no `assertNever` helper in this repo today.

**Repo conventions** (match these):
- Tests are co-located: `parse.test.ts`, `serialize.test.ts`,
  `roundtrip.test.ts`. The existing `parse.test.ts` already has a frontmatter
  block (lines ~13-16 assert `meta.status === 'todo'` for the missing-status
  case) — extend it, don't duplicate.
- No new dependencies. An exhaustiveness guard is a one-liner using a local
  `never` assertion; do not add a `ts-essentials`-style package.

## Commands you will need

| Purpose   | Command                                            | Expected on success |
|-----------|----------------------------------------------------|---------------------|
| Install   | `pnpm install`                                     | exit 0              |
| Typecheck | `pnpm typecheck`                                   | exit 0, no errors   |
| Tests     | `pnpm test -- src/shared/plan-format/parse src/shared/plan-format/serialize src/shared/plan-format/roundtrip` | all pass |
| Lint      | `pnpm lint`                                        | exit 0              |

## Scope

**In scope** (the only files you should modify):
- `src/shared/plan-format/parse.ts`
- `src/shared/plan-format/parse.test.ts`
- `src/shared/plan-format/serialize.ts`
- `src/shared/plan-format/serialize.test.ts`

**Out of scope** (do NOT touch):
- `types.ts` — the `Block` union is correct as-is.
- Attribute escaping (`escapeAttr`) and fence-opener regexes — owned by a
  separate concurrent plan (`147-plan-format-attr-escaping`); do NOT edit
  `escapeAttr`, the `FORK_OPEN`/etc. regexes, or `parseAttrs`.
- `edits.ts`, `mutations.ts`, `index.ts`.
- The renderer.

## Git workflow

- Branch (already checked out): `advisor/173-plan-format-meta-and-exhaustiveness`
- Commit per logical unit; conventional commit messages.
- Do NOT push or open a PR — the reviewer does that.

## Steps

### Step 1: Fix `normalizeMeta` spread order

In `src/shared/plan-format/parse.ts:287-292`, swap the spread so the default is
applied AFTER `...data` (default wins only when `data.status` is non-string):

```ts
function normalizeMeta(data: Record<string, unknown>): PlanMeta {
  if (typeof data.status === 'string') return data as PlanMeta
  const { status: _ignored, ...rest } = data
  return { ...rest, status: 'todo' }
}
```

(Strip the bad `status` so we don't carry a non-string `status: 42` into the
result via `...data`.)

**Verify**: `pnpm typecheck` → exit 0.

### Step 2: Test — non-string `status` defaults to `'todo'`

In `src/shared/plan-format/parse.test.ts`, add (next to the existing
"defaults status to todo" case):

- `parsePlan('---\nstatus: 42\n---\n\n# x\n').meta.status === 'todo'`
- `parsePlan('---\nstatus: true\n---\n\n# x\n').meta.status === 'todo'`
- Regression: a valid string status still wins —
  `parsePlan('---\nstatus: doing\n---\n\n# x\n').meta.status === 'doing'`

**Verify**: `pnpm test -- src/shared/plan-format/parse` → all pass.

### Step 3: Add an exhaustiveness guard to `serializeBlock`

In `src/shared/plan-format/serialize.ts`, add a `default` arm to the
`switch (block.kind)` that asserts `never` and throws with a clear message:

```ts
    // after the existing `case 'tasks':` block, before the closing `}` of the switch:
    default: {
      const _exhaustive: never = block
      throw new Error(`unknown block kind: ${JSON.stringify((block as { kind?: string }).kind)}`)
    }
```

(The `const _exhaustive: never = block` line is the compile-time exhaustiveness
check — if a new `Block` kind is added to `types.ts` without a `case` here,
`tsc` errors on the assignment. The throw is the runtime guard.)

**Verify**: `pnpm typecheck` → exit 0 (proves the switch is currently
exhaustive — the `never` assignment compiles).

### Step 4: Test — unknown kind throws

In `src/shared/plan-format/serialize.test.ts`, add a test that constructs a
block with an unknown kind via a type-escape hatch and asserts `serializeBlock`
throws:

```ts
import { serializeBlock } from './serialize'

test('serializeBlock throws on an unknown block kind', () => {
  const bogus = { kind: 'nope', markdown: 'x' } as unknown as Parameters<typeof serializeBlock>[0]
  expect(() => serializeBlock(bogus)).toThrow(/unknown block kind/)
})
```

**Verify**: `pnpm test -- src/shared/plan-format/serialize` → all pass.

### Step 5: Final verification — round-trip still a fixed point

**Verify**:
- `pnpm typecheck` → exit 0
- `pnpm test -- src/shared/plan-format/roundtrip` → all pass (the existing
  round-trip fixtures must still round-trip)
- `pnpm lint` → exit 0
- `pnpm test` → all pass (full suite).

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `pnpm typecheck` exits 0
- [ ] `pnpm test` exits 0; new tests for non-string `status` and the unknown-kind
      throw exist and pass
- [ ] `grep -n "status: 'todo'" src/shared/plan-format/parse.ts` no longer
      appears BEFORE `...data` in `normalizeMeta` (the default is now applied
      after the spread)
- [ ] `grep -n "const _exhaustive: never" src/shared/plan-format/serialize.ts`
      returns a match inside the `serializeBlock` switch
- [ ] No files outside the in-scope list are modified (`git status`)

## STOP conditions

Stop and report back (do not improvise) if:

- The `normalizeMeta` or `serializeBlock` excerpts don't match (the codebase
  has drifted — e.g. someone already changed them, or the concurrent
  `147-plan-format-attr-escaping` plan touched `escapeAttr`/the regexes; that
  is fine as long as `normalizeMeta` and the switch's exhaustiveness are
  unchanged. If they ARE changed, STOP).
- Adding the `default: never` arm causes `tsc` to error because the switch is
  NOT actually exhaustive (i.e. a block kind exists that has no `case`) — in
  that case, STOP and report which kind is missing rather than adding a silent
  case.
- The round-trip fixtures stop being a fixed point after the `normalizeMeta`
  change (this would mean a fixture relied on a non-string status surviving
  parse — report it; do not edit the fixture to mask it).

## Maintenance notes

- When a new `Block` kind is added to `types.ts` (e.g. a future `risk` block),
  the `default: never` arm forces the author to add a `case` here AND a parser
  arm — that's the intended guard rail.
- The `normalizeMeta` fix means any non-string `status` in frontmatter is
  silently normalized to `'todo'` rather than preserved. That is the correct
  behavior (the type promises a string), but note it in the plan-format docs if
  they ever document frontmatter coercion.
- A separate concurrent plan (`147`) addresses attribute-brace escaping; these
  two plans are disjoint within the parse/serialize files and can land in
  either order.
