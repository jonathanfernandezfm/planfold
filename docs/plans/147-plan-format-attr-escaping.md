# Plan 147 — Escape plan-format attrs for code titles and matrix questions

**Planned at:** commit `e25bc94`, 2026-06-27 · **Priority:** P2 · **Effort:** S · **Risk:** LOW · **Depends on:** —

## Why

`fork` block questions already escape double quotes and backslashes before they
land in a fenced directive attribute. Two other serializer paths still write
raw attribute values:

- `code` block `title`
- `matrix` block `question`

That means titles/questions containing `"` or `\` can serialize into malformed
attributes even though the parser already understands escaped values.

## Scope

Only these files are in scope:

- `src/shared/plan-format/serialize.ts`
- `src/shared/plan-format/serialize.test.ts`
- `src/shared/plan-format/roundtrip.test.ts` if a round-trip assertion fits
  cleanly with the existing tests
- `docs/plans/README.md`

Do **not** change the parser grammar unless a test proves it is strictly
required. The parser already uses escaped-attr parsing for these directives.

## Current state

At `e25bc94`:

- `serialize.ts` already has `escapeAttr(value: string)` and uses it for
  `fork.question`.
- The `code` branch writes `title="${block.title}"` directly.
- The `matrix` branch writes `q="${block.question}"` directly.
- `serialize.test.ts` covers ordinary code/matrix serialization but not escaped
  attribute values.
- `roundtrip.test.ts` already has standalone round-trip assertions for escaped
  `fork` questions and for other block kinds, so a new assertion only belongs
  there if it stays local and obvious.

## Tasks

### Task 1: Add failing serialization tests

**Files:**

- Modify: `src/shared/plan-format/serialize.test.ts`
- Modify: `docs/plans/README.md`

- [ ] **Step 1: Add a code-title escaping test and a matrix-question escaping test**

```ts
it('escapes quotes and backslashes in code titles', () => {
  const block: Block = {
    kind: 'code',
    title: 'Use "quoted" path \\ temp',
    diff: '+line'
  }
  expect(serializeBlock(block)).toBe(
    ':::code{title="Use \\"quoted\\" path \\\\ temp"}\n+line\n:::'
  )
})

it('escapes quotes and backslashes in matrix questions', () => {
  const block: Block = {
    kind: 'matrix',
    question: 'Use "quoted" path \\ temp?',
    criteria: ['fit'],
    options: [{ id: 'a', text: 'A', cells: ['high'] }]
  }
  expect(serializeBlock(block)).toBe(
    ':::matrix{q="Use \\"quoted\\" path \\\\ temp?"}\ncriteria: fit\n- option(id=a) A | high\n:::'
  )
})
```

- [ ] **Step 2: Mark the plan row in `docs/plans/README.md` as `IN PROGRESS`**

```md
| 147  | Escape plan-format attrs for code titles and matrix questions | P2 | S | — | IN PROGRESS |
```

### Task 2: Verify red

**Files:**

- No code changes

- [ ] **Step 1: Run the targeted serializer test file**

Run:

```bash
pnpm vitest run src/shared/plan-format/serialize.test.ts
```

Expected: the new escaping assertions fail because `serialize.ts` still emits
raw `title`/`q` attribute values.

### Task 3: Implement the minimal serializer fix

**Files:**

- Modify: `src/shared/plan-format/serialize.ts`

- [ ] **Step 1: Reuse `escapeAttr` for the `code` title and `matrix` question**

```ts
case 'code': {
  const attrs: string[] = []
  if (block.lang) attrs.push(`lang=${block.lang}`)
  if (block.title) attrs.push(`title="${escapeAttr(block.title)}"`)
  const head = attrs.length ? `:::code{${attrs.join(',')}}` : ':::code'
  return [head, block.diff.trim(), ':::'].join('\n')
}
...
case 'matrix': {
  const head = block.question ? `:::matrix{q="${escapeAttr(block.question)}"}` : ':::matrix'
  const crit = block.criteria.length ? [`criteria: ${block.criteria.join(', ')}`] : []
  const opts = block.options.map(
    (o) => `- option(id=${o.id}) ${o.text} | ${o.cells.join(' | ')}`
  )
  const win = block.winner ? [`winner: ${block.winner}`] : []
  return [head, ...crit, ...opts, ...win, ':::'].join('\n')
}
```

### Task 4: Verify green

**Files:**

- No code changes

- [ ] **Step 1: Run serializer + round-trip tests**

Run:

```bash
pnpm vitest run src/shared/plan-format/serialize.test.ts src/shared/plan-format/roundtrip.test.ts
```

Expected: pass.

- [ ] **Step 2: Run typecheck**

Run:

```bash
pnpm typecheck
```

Expected: pass.

- [ ] **Step 3: Run diff hygiene check**

Run:

```bash
git diff --check
```

Expected: no output.

### Task 5: Close out the plan index

**Files:**

- Modify: `docs/plans/README.md`

- [ ] **Step 1: Change the plan 147 row from `IN PROGRESS` to `DONE`**

```md
| 147  | Escape plan-format attrs for code titles and matrix questions | P2 | S | — | DONE |
```

## Commit

Use a conventional commit message after verification:

```bash
git add docs/plans/147-plan-format-attr-escaping.md docs/plans/README.md src/shared/plan-format/serialize.ts src/shared/plan-format/serialize.test.ts src/shared/plan-format/roundtrip.test.ts
git commit -m "fix: escape plan-format attrs in serializer"
```

