# Plan 071: Add seven new renderer block types (callout, ref, code, criteria, questions, matrix, sequence)

> **Executor instructions**: Follow this plan phase by phase (1 → 7). Each phase
> is **independent** — the codebase must compile and all tests must pass at the end
> of every phase, so you can commit per phase. Run every verification command and
> confirm the expected result before moving on. If anything in the "STOP
> conditions" section occurs, stop and report — do not improvise. When fully done,
> update the status row for this plan in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 471c562..HEAD -- src/shared/plan-format/ src/renderer/src/components/blocks/ src/renderer/src/components/PlanDocument.tsx src/renderer/src/theme/global.css src/main/agent/plan-contract.md`
> If any in-scope file changed since this plan was written, compare the "Current
> state" excerpts against the live code before proceeding; on a mismatch, treat it
> as a STOP condition.

## Status

- **Priority**: P3
- **Effort**: L (7 phases; each S–M, independently shippable)
- **Risk**: MED (the plan-format parser/serializer is core; covered by an existing round-trip test plus new fixtures per phase)
- **Depends on**: none (each phase is additive; none depend on plan 061's Tailwind token work — see "Where the CSS goes")
- **Category**: direction / feature
- **Planned at**: commit `471c562`, 2026-06-25

## Why this matters

Planfold's differentiator is a small Markdown superset (the "plan format") that
renders into rich, sometimes **interactive** React blocks — fork selection and
task toggles already write changes back to the `.md` file. Today only three
block shapes exist: `fork`, `diagram`, `tasks`. Real developer plans routinely
need things these can't express well: warnings/risks (buried in prose today),
file references (the canonical fixture drops `auth/session.ts` into plain prose),
proposed code changes (no diff rendering), definition-of-done checklists (muddled
into the task list), open follow-up questions (no way to flag-for-later), and
multi-criteria decisions (a single fork can't show scoring).

This plan adds **seven** new block shapes, each flowing through the identical
8-touch pipeline the existing blocks use. Three are **interactive** (write back
to the `.md`, on brand with fork/tasks). The format stays valid, legible
Markdown in any external editor, and each new directive degrades to readable
text outside Planfold — consistent with the keystone decision in the design spec
(`docs/specs/2026-06-24-planfold-planning-tool-design.md` §5).

This supersedes the prior audit's "more block types — not pursued" note in
`docs/plans/README.md`: that rejection was about the *three existing* blocks
already being rendered, not a verdict against *new* ones.

## Current state — the block pipeline (every phase touches all 8)

Every block kind, existing or new, flows through the same 8 places. Memorize
this; each phase below only spells out what is unique to that block.

1. **Type** — `src/shared/plan-format/types.ts:23-27` — the `Block` discriminated
   union. Add a new member.
2. **Parse** — `src/shared/plan-format/parse.ts:52-116` (`parseBlocks`) — the
   line loop. Existing directives are recognized by opener regexes declared at
   the top of the file (`FORK_OPEN`, `DIAGRAM_OPEN`, `FENCE_CLOSE` at lines
   20-22); their bodies are consumed until `FENCE_CLOSE` (`/^:::\s*$/`).
   Attribute strings inside `{...}` are parsed by `parseAttrs` (lines 27-34).
3. **Serialize** — `src/shared/plan-format/serialize.ts:11-33` (`serializeBlock`)
   — the switch that round-trips a block back to text.
4. **Mutation (interactive blocks only)** — `src/shared/plan-format/mutations.ts`
   — e.g. `withForkSelection`, `withTaskStatus` (lines 3-28). Exported from
   `src/shared/plan-format/index.ts`.
5. **Component** — a `src/renderer/src/components/blocks/*.tsx` — e.g.
   `ForkBlock.tsx`, `TaskList.tsx`, `DiagramBlock.tsx`. Static blocks render;
   interactive blocks take an `onX` callback and call it on user action.
6. **Wiring** — `src/renderer/src/components/PlanDocument.tsx:72-95` — the
   `switch (block.kind)` inside the map, plus (for interactive blocks) a
   memoized callback built per index, modeled on `forkCallbacks` /
   `taskCallbacks` (lines 49-56).
7. **Agent contract** — `src/main/agent/plan-contract.md` — the system-prompt
   fragment that tells `claude`/`codex` how to emit each block. **A block not
   documented here never appears in generated plans.**
8. **CSS** — `src/renderer/src/theme/global.css` — the block styles live here
   (`.fork` 251, `.tasks` 324, `.vblock` 383, `.flow`/`.nbox` 396+). See
   "Where the CSS goes" below.

**Conventions to honor** (with exemplars):

- The `Block` union is discriminated on `kind`. TypeScript will **force** the
  `serializeBlock` switch and the `PlanDocument` switch to cover the new kinds —
  `npm run typecheck` is the gate that proves you didn't miss a case. There is
  intentionally no `default`.
- An interactive block follows the `TaskList` write-back pattern exactly:
  component calls `onToggle(i, next)` → `PlanDocument` passes a memoized
  callback that runs `onChange(serializePlan(withXStatus(doc, index, ...)))`.
  See `src/renderer/src/components/blocks/TaskList.tsx` and
  `PlanDocument.tsx:38-56`.
- A static block follows `DiagramBlock` (`memo`, props in, JSX out, no callback).
- Tests are co-located: parse/serialize/mutations tests sit next to their source
  in `src/shared/plan-format/`; component tests sit next to the component as
  `*.test.tsx`. Model new tests on the existing ones cited per phase.
- Path aliases: `@shared` → `src/shared`, `@ui` → `src/renderer/src/ui`.
- Icons come from `iconoir-react` (already a dependency; see existing usage in
  `ForkBlock.tsx` and `InlineActivity.tsx`).
- `memo` wrap for blocks: static and interactive block components are wrapped
  in `memo()` (see `ForkBlock`, `TaskList`, `DiagramBlock`) — Plan 050 relies on
  this for streaming perf. Match it.

**Where the CSS goes.** The block surface is **not yet migrated to Tailwind**
(this is explicitly called out in `docs/plans/README.md` lines 204-208 as a
future follow-up using the 065-067 recipe). So: add new block styles to
`global.css` using the existing token variables (`var(--card)`, `var(--line)`,
`var(--ink)`, `var(--ink-soft)`, `var(--accent)`, `var(--rail-bg)`,
`var(--hover-bg)`, `var(--paper)`) exactly as `.fork`/`.tasks`/`.vblock` do.
When the block-surface Tailwind migration lands later, these classes migrate
alongside `.fork`/`.tasks`. Do **not** invent new color literals.

## Commands you will need

| Purpose          | Command                                              | Expected on success |
| ---------------- | ---------------------------------------------------- | ------------------- |
| Typecheck (gate) | `npm run typecheck`                                  | exit 0, no errors   |
| All tests        | `npm test`                                           | all pass            |
| Format check     | `npm run format:check`                               | exit 0              |
| Lint             | `npm run lint`                                       | exit 0              |
| Build            | `npm run build`                                      | exit 0              |
| Grep a block tag | `rg -n ":::callout\|:::ref\|:::code\|:::criteria\|:::questions\|:::matrix" src/` | as noted per phase |

Run from the repo root `E:\development\projects\planfold`. Use **npm**, not pnpm.

## Scope

**In scope** (the only files modified — repeated once per phase):

- `src/shared/plan-format/types.ts`
- `src/shared/plan-format/parse.ts`
- `src/shared/plan-format/serialize.ts`
- `src/shared/plan-format/mutations.ts` + `index.ts` (interactive phases only: 4, 5, 6)
- `src/renderer/src/components/blocks/<NewBlock>.tsx` (+ `.test.tsx`) — one per phase
- `src/renderer/src/components/PlanDocument.tsx`
- `src/renderer/src/theme/global.css`
- `src/main/agent/plan-contract.md`
- `src/shared/plan-format/parse.test.ts`, `serialize.test.ts`, `mutations.test.ts`, `roundtrip.test.ts`
- `src/shared/plan-format/fixtures/extended-blocks.md` (create once in Phase 1; extend each phase)

**Out of scope** (do NOT touch, even though they look related):

- **Open-in-editor for file chips (Phase 2)** — interactive "open this file in
  the user's editor" needs a new IPC handler + path validation at the trust
  boundary. That is the territory of plan 042 (IPC path validation). Defer it;
  Phase 2 ships the chips as **render-only**. A follow-up plan wires the click.
- **Full Mermaid rendering (Phase 7 follow-up)** — the heavy `mermaid` bundle is
  a separate decision. Phase 7 ships a small dependency-free **sequence** kind by
  extending the existing `DiagramBlock`; arbitrary mermaid is deferred.
- The block-surface Tailwind migration (separate plan, per README 204-208).
- Any change to frontmatter, the `prose` block, `vault.ts`, IPC, or the agent
  runner. The agent emits the new blocks purely via the contract doc.
- Existing block behavior (`fork`, `diagram`, `tasks`, `prose`) must not change.

## Git workflow

- Branch: `advisor/071-renderer-block-types`
- Commit per phase. Conventional prefixes (see `git log --oneline`), e.g.:
  - `feat(plan-format): add callout block (parse/serialize/component)`
  - `feat(plan-format): add criteria block with toggle write-back`
  - `docs(agent): document new block kinds in plan-contract`
- Do NOT push or open a PR unless the operator instructed it.

## Shared test strategy (applies to every phase)

- **Parse**: add a case to `src/shared/plan-format/parse.test.ts` modeling the
  `parses a fork` (lines 25-46) / `parses a diagram block` (48-53) tests.
- **Serialize**: add a case to `serialize.test.ts` modeling lines 5-25
  (`serializes a fork in canonical form`).
- **Round-trip**: append one instance of the new block to the **new** fixture
  `fixtures/extended-blocks.md` (created in Phase 1) and add a `roundtrip.test.ts`
  case modeling the existing canonical test (lines 9-20): assert
  `parsePlan(serializePlan(parsePlan(text))).blocks deep-equals parsePlan(text).blocks`.
  Do **not** modify `fixtures/canonical-plan.md` — it is the stable baseline for
  the existing round-trip test and its "block kinds" assertion (`roundtrip.test.ts:18-20`).
- **Mutation** (interactive phases only): add to `mutations.test.ts` modeling
  `withTaskStatus` (lines 51-66): updates the target, does not mutate input,
  ignores a wrong-kind index.
- **Component**: add `<NewBlock>.test.tsx` modeling `DiagramBlock.test.tsx`
  (static) or `TaskList.test.tsx` (interactive — assert the callback fires with
  the right args via `@testing-library/user-event`).

---

## Phase 1 — Callout (static)

A note / warning / risk / tip callout. Markdown body inside.

**Grammar:**

```
:::callout{kind=warning}
**Heads up:** clear the singleton cache before deploy, or stale tokens persist.
:::
```

Kinds: `note` | `warning` | `risk` | `tip` (default `note` when `kind` is absent).

**Type** (`types.ts`):

```ts
| { kind: 'callout'; calloutKind: string; markdown: string }
```

**Parse** (`parse.ts`): add `CALLOUT_OPEN = /^:::callout(?:\{([^}]*)\})?\s*$/`
alongside `FORK_OPEN`/`DIAGRAM_OPEN`. In the loop, handle it like `diagram`:
`flushProse()`, read `attrs` (`calloutKind = attrs.kind ?? 'note'`), then consume
lines until `FENCE_CLOSE` and join them as `markdown`.

**Serialize** (`serialize.ts`): `[':::callout{kind=' + calloutKind + '}', markdown.trim(), ':::'].join('\n')`.

**Component** `CalloutBlock.tsx` (static, `memo`): render a `.callout.callout-<kind>`
container. Left border / tint by kind via a token-driven class. Render the body
with `<ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>`
(import pattern from `Prose.tsx`). Lead with an iconoir icon by kind
(e.g. `WarningCircle`/`LightBulb`/`InfoEmpty`/`QuestionMark`).

**CSS** (`global.css`, next to `.fork`): `.callout` (padding, radius, bg
`var(--card)`, border-left 3px `var(--ink-soft)`), `.callout-warning`/`-risk` use
`var(--accent)` for the border; `.callout-h` (icon + nothing) row.

**Contract** (`plan-contract.md`): append a "Callout block" bullet with the grammar above.

**Verify**: `npm run typecheck` → 0. `npm test` → green incl. new parse/serialize/component/round-trip cases.

## Phase 2 — Ref / file chips (static; open-in-editor deferred)

Render repo file references as iconified chips instead of bare prose paths.

**Grammar** (mirrors `fork`'s option lines):

```
:::ref
- file(src/auth/session.ts) Session singleton + token state
- file(src/auth/useAuth.ts) Hook consumers
:::
```

**Type**:

```ts
export interface RefItem { path: string; label: string }
| { kind: 'ref'; files: RefItem[] }
```

**Parse**: add `REF_OPEN = /^:::ref(?:\{([^}]*)\})?\s*$/`. In the body, match
`/^-\s+file\(([^)]*)\)\s*(.*)$/` → `{ path, label }` (label may be empty).

**Serialize**: `[':::ref', ...files.map(f => `- file(${f.path}) ${f.label}`.trimEnd()), ':::'].join('\n')`.

**Component** `RefBlock.tsx` (static, `memo`): render `.ref` list; each item a
`.ref-chip` with a file icon (iconoir `File` or a code icon) + the path in
`var(--mono)` + the label in `var(--ink-soft)`. **Render-only** — a `title`
attribute "opening files is coming soon" is fine; do not add an onClick handler
or IPC.

**CSS**: `.ref`, `.ref-chip` (inline-flex, gap, border `var(--line)`, radius,
hover `var(--hover-bg)`), `.ref-chip .path` (`font-mono`).

**Contract**: append a "File reference block" bullet.

**Verify**: as Phase 1.

## Phase 3 — Code diff block (static)

Render a proposed change as a `+`/`-` diff with copy-to-clipboard.

**Grammar:**

```
:::code{lang=ts,title="useAuth signature"}
-export function useAuth(): Token { return singleton }
+export function useAuth(): AuthState {
+  return useContext(AuthContext)
+}
:::
```

**Type**:

```ts
| { kind: 'code'; lang?: string; title?: string; diff: string }
```

**Parse**: add `CODE_OPEN = /^:::code(?:\{([^}]*)\})?\s*$/`. `attrs.lang`,
`attrs.title`. Body lines until `:::` → join as `diff`.

**Serialize**: build the head — include `{lang=…}` only if `lang` set, and
`title="…"` only if set; if neither, emit bare `:::code`. Then `diff.trim()` + `:::`.

**Component** `CodeBlock.tsx` (static, `memo`): render `.code-block`. Split
`diff` by `\n`; each line → `.code-line.add` if it starts with `+`, `.del` if
`-`, else `.ctx`. Use `var(--mono)`. A copy button (iconoir `Copy` icon) copies
`diff` to clipboard via `navigator.clipboard.writeText`. Optional `.code-title`
row when `title` is set.

**CSS**: `.code-block` (bg `var(--rail-bg)`, border `var(--line)`, radius,
`var(--mono)` font, overflow-x auto), `.code-line.add` (green-tinted bg), `.del`
(red-tinted) — use subtle, token-compatible tints; if no semantic +/- tokens
exist, use rgba over `var(--paper)` and note it for the token-scale follow-up.
`.code-copy` button styling (mirror `.ctl` from Composer pre-migration: small
pill, ghost).

**Contract**: append a "Code diff block" bullet.

**Verify**: as Phase 1.

## Phase 4 — Acceptance criteria (interactive)

A definition-of-done checklist. **Semantically distinct from `tasks`**: tasks =
work to *do*; criteria = conditions to *verify*. Must look distinct (see CSS).

**Grammar** (checkbox syntax, but **inside** a directive so the top-level
`TASK_LINE` scanner never sees it):

```
:::criteria
- [ ] Session expires after 15 min idle
- [x] useAuth returns null until hydrated
- [ ] No singleton import remains
:::
```

**Type**:

```ts
export interface CriteriaItem { label: string; met: boolean }
| { kind: 'criteria'; items: CriteriaItem[] }
```

**Parse** — **ordering matters**: add `CRITERIA_OPEN = /^:::criteria(?:\{([^}]*)\})?\s*$/`
and handle it in the loop **before** the `TASK_LINE` branch (`parse.ts:98`),
exactly as `fork`/`diagram` are. Inside, match `/^- \[([ x])\]\s+(.*)$/` per
line → `{ label, met: marker === 'x' }`.

**Serialize**: `[':::criteria', ...items.map(i => `- [${i.met ? 'x' : ' '}] ${i.label}`), ':::'].join('\n')`.

**Mutation** `mutations.ts` → export from `index.ts`:

```ts
export function withCriteriaToggle(
  doc: PlanDoc, blockIndex: number, itemIndex: number, met: boolean
): PlanDoc
```

(Model `withTaskStatus` lines 14-28: map blocks; on match + `kind === 'criteria'`,
flip only `items[itemIndex].met`; return new doc. Ignore wrong kind.)

**Component** `CriteriaBlock.tsx` (interactive, `memo`): props `items`, `onToggle: (i, next) => void`.
Render `.criteria` with each item as a Radix `Checkbox` (import from `@ui`, as
`TaskList` does) bound to `met`, plus the label. On change call
`onToggle(i, !met)`. Use a distinctive header ("Acceptance criteria" + iconoir
`CheckCircle` / `SelectCircle`) so it reads differently from `tasks`.

**PlanDocument wiring**: add a `toggleCriteria` callback (model `toggleTask`,
lines 38-42) → `onChange(serializePlan(withCriteriaToggle(doc, i, j, next)))`;
build `criteriaCallbacks` memo (model `taskCallbacks`, lines 53-56); add
`case 'criteria':` to the switch returning `<CriteriaBlock items=… onToggle={criteriaCallbacks[i]} />`.

**CSS**: `.criteria` distinct from `.tasks` — e.g. a left accent bar in
`var(--accent)` and a header row. Reuse the `.task-row` layout proportions but
under `.criteria .crit-row` so future Tailwind migration is isolated.

**Contract**: append a "Criteria block" bullet, explicitly contrasting it with
the task list ("use `criteria` for definition-of-done, `tasks` for steps").

**Verify**: `npm run typecheck` → 0 (the switch is now exhaustive). `npm test`
→ green incl. new mutation + component tests asserting the toggle callback fires
with `(index, !met)`.

## Phase 5 — Open questions / follow-ups (interactive)

Flag-for-later questions, resolvable inline. Distinct from `fork` (a decision to
make *now*). Mirrors `fork`'s option-line parsing for consistency.

**Grammar:**

```
:::questions
- question(id=q1) Do we need server-side hydration of the token?
- question(id=q2, resolved) Should the context live at router root or app shell?
:::
```

**Type**:

```ts
export interface QuestionItem { id: string; text: string; resolved: boolean }
| { kind: 'questions'; items: QuestionItem[] }
```

**Parse**: add `QUESTIONS_OPEN = /^:::questions(?:\{([^}]*)\})?\s*$/`. Body lines
match `/^- question\(([^)]*)\)\s*(.*)$/`; the inner `(...)` is a comma list like
fork's `parseOption` (`parse.ts:36-44`): `id=…` and `resolved` flag.

**Serialize**: `[':::questions', ...items.map(q => '- question(id=' + q.id + (q.resolved ? ', resolved' : '') + ') ' + q.text), ':::'].join('\n')`.

**Mutation** `withQuestionToggle(doc, blockIndex, itemIndex, resolved: boolean)`
(model `withCriteriaToggle`).

**Component** `QuestionsBlock.tsx` (interactive, `memo`): each item renders its
text + a resolve toggle (a small `<Button variant="ghost">` "Resolve"/"Reopen",
or a Radix `Checkbox`-style control) calling `onToggle(i, !resolved)`. Resolved
items get a `.resolved` class (strikethrough / dim). Header "Open questions"
+ iconoir `QuestionMark` / `HelpCircle`.

**PlanDocument wiring**: `toggleQuestion` callback + `questionCallbacks` memo +
`case 'questions':` (model the criteria wiring from Phase 4).

**CSS**: `.questions`, `.q-item`, `.q-item.resolved` (dim via opacity, not a new
color), resolve control styling.

**Contract**: append a "Questions block" bullet, contrasting with fork ("use
`questions` for things to resolve later; `fork` for a decision you must make now
to proceed").

**Verify**: as Phase 4.

## Phase 6 — Decision matrix (interactive)

Multi-criteria comparison; generalizes `fork`. The most complex phase.

**Grammar:**

```
:::matrix{q="Auth state location?"}
criteria: simplicity, SSR-fit, refactor-cost
- option(id=store) Store + selector | high | low | med
- option(id=context) Context + hook | high | high | low
- option(id=url) URL + loader | low | high | high
winner: context
:::
```

**Type**:

```ts
export interface MatrixOption { id: string; text: string; cells: string[] }
| { kind: 'matrix'; question: string; criteria: string[]; options: MatrixOption[]; winner?: string }
```

**Parse**: add `MATRIX_OPEN = /^:::matrix(?:\{([^}]*)\})?\s*$/` (read `attrs.q`).
Body parsing (new, self-contained):

- First non-empty line matching `/^criteria:\s*(.+)$/` → split on `,` → `criteria` (trimmed). If absent, `criteria = []`.
- Lines matching `/^- option\(([^)]*)\)\s+(.*?)\s*\|\s*(.+)$/` → `{ id }` from
  inner (reuse the comma-split id parse), `text` = group 2 trimmed, `cells` =
  group 3 split on `|` trimmed. **Documented limitation:** option text and cells
  cannot contain a literal `|`.
- Line matching `/^winner:\s*(\S+)$/` → `winner`.

**Serialize**: head `:::matrix{q="…"}` (omit `{…}` if no question), then
`criteria: a, b, c`, then `- option(id=…) text | cell | cell` per option, then
`winner: id` if set, then `:::`.

**Mutation** `withMatrixWinner(doc, blockIndex, optionId: string)` (model
`withForkSelection` lines 3-12: set `winner = optionId`, leave options intact).

**Component** `MatrixBlock.tsx` (interactive, `memo`): render a real `<table>`
with a header row of criteria, one column per option (or one row per option —
pick the orientation that reads best at 2–4 options; document it). Highlight the
`winner` option's column/row with `var(--accent)`. Clicking an option's header
calls `onPick(optionId)`. Question rendered as the caption.

**PlanDocument wiring**: `pickMatrix` callback → `onChange(serializePlan(withMatrixWinner(doc, i, id)))`;
`matrixCallbacks` memo; `case 'matrix':`.

**CSS**: `.matrix` table styling (border-collapse, `var(--line)` borders,
`var(--card)` header bg), `.matrix-opt.winner` accent.

**Contract**: append a "Decision matrix block" bullet with the grammar and the
"cells cannot contain `|`" note.

**Verify**: as Phase 4. **Extra assertion** in the parse test: cell count may be
< criteria count (do not throw — pad with `''`); assert it round-trips.

## Phase 7 — Sequence diagram (extend the existing `DiagramBlock`, no new kind)

The current `DiagramBlock` only chains `A -> B -> C`. Add a `sequence` kind by
**extending the existing component** — no type/parse/serialize/contract changes
are needed (the `diagram` block already carries `diagramKind` + `source`).

**Grammar** (agent already emits `:::diagram{kind=…}`):

```
:::diagram{kind=sequence}
Client -> API: GET /session
API -> DB: loadUser
DB --> API: user
API --> Client: 200 {user}
:::
```

- `A -> B: msg` — solid request.
- `A --> B: msg` — dashed reply.

**Component change** (`DiagramBlock.tsx`): branch on `diagramKind`. When
`=== 'sequence'`, parse each line with `/^([^\s-]+)\s*(->|-->)\s*([^\s:]+):?\s*(.*)$/`
into `{ from, to, reply, msg }`. Render lifelines as vertical columns (one per
unique actor, in first-seen order) and messages as labeled arrows between them
(solid vs dashed). Keep the existing `flow` rendering for every other kind.

This is the only phase that edits an existing component file — do not change the
`flow` branch behavior or the `*` accent logic.

**CSS** (`.sequence`, `.seq-actors`, `.seq-lifeline`, `.seq-msg`) in `global.css`
next to `.flow`. Use `var(--line)` for lifelines, `var(--ink-soft)` for dashed.

**Contract**: update the existing diagram bullet to mention `kind=sequence` and
the `-->` reply syntax.

**Tests**: extend `DiagramBlock.test.tsx` — assert that a `sequence` source
renders each actor and each message text (model the existing two tests).

**Verify**: `npm run typecheck` → 0. `npm test` → green incl. extended diagram
tests. `npm run build` → 0.

---

## Test plan (whole plan)

- New unit tests per phase (parse, serialize, round-trip via the
  `extended-blocks.md` fixture).
- New mutation tests for Phases 4, 5, 6 (update, no-input-mutation, wrong-kind-index-ignore).
- New component tests per phase (static: render assertions; interactive:
  callback-fired-with-right-args via `@testing-library/user-event`, modeling
  `TaskList.test.tsx:33-46`).
- `fixtures/extended-blocks.md` accumulates one of each new kind; the round-trip
  test asserts a fixed point over the whole fixture at the end of every phase.

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0 (proves every `switch (block.kind)` is exhaustive).
- [ ] `npm test` exits 0; tests exist for all seven blocks (parse/serialize/component; mutations for 4/5/6; round-trip over `extended-blocks.md`).
- [ ] `npm run lint` exits 0; `npm run format:check` exits 0.
- [ ] `npm run build` exits 0.
- [ ] `rg -n ":::callout|:::ref|:::code|:::criteria|:::questions|:::matrix" src/main/agent/plan-contract.md` returns matches (all six directive blocks documented for the agent; `sequence` is the existing `:::diagram` tag).
- [ ] No files outside the in-scope list are modified (`git status --short`).
- [ ] `npm run dev` renders a hand-edited plan containing all seven blocks without console errors; toggling criteria/questions/matrix writes back to the `.md`.
- [ ] `docs/plans/README.md` status row updated.

## STOP conditions

Stop and report back (do not improvise) if:

- The live code at the cited locations doesn't match the "Current state" excerpts
  (the codebase has drifted since `471c562`).
- `npm run typecheck` reports a non-exhaustive switch you can't resolve by adding
  the obvious case — this means a block kind was added incompletely; do not paper
  over it with a `default`.
- A new directive body collides with the top-level `TASK_LINE` scanner (Phase 4
  `criteria` is the risk: if `- [ ]` lines inside `:::criteria` are being
  consumed as a `tasks` block, the directive branch is in the wrong place — it
  must precede the `TASK_LINE` check).
- The round-trip fixture stops being a fixed point after serialize (whitespace/
  attr-ordering drift) and you can't make it stable without changing an existing
  block's serialization — report rather than altering `canonical-plan.md` or any
  existing block's output.
- The matrix cell-splitting on `|` turns out to be lossy for a realistic agent
  example (e.g. the agent emits `|` inside a cell) — report; do not invent a new
  quoting scheme on the fly.
- A phase's verification fails twice after a reasonable fix attempt.

## Maintenance notes

- **Sequencing with the block-surface Tailwind migration** (README 204-208):
  every class added here (`.callout`, `.ref`, `.code-block`, `.criteria`,
  `.questions`, `.matrix`, `.sequence`) lives in `global.css` and migrates to
  Tailwind utilities when that future plan runs — same recipe as 065-067. Keep
  the class names stable so that migration is mechanical.
- **Open-in-editor (Phase 2 follow-up)**: wiring `RefBlock` clicks to open a file
  needs a new IPC handler + unconditional path validation (aligns with plan 042).
  Do not add an `onClick` to the chip until that lands; a follow-up plan owns it.
- **Mermaid (Phase 7 follow-up)**: arbitrary mermaid diagrams are a separate,
  heavier decision (bundle size, lazy-load boundary). Phase 7's `sequence` kind
  is dependency-free on purpose.
- **Agent adoption**: blocks only appear in generated plans once
  `plan-contract.md` documents them — reviewers should confirm each phase's
  contract edit is accurate, since that is what steers the LLM.
- **A registry refactor is deliberately NOT part of this plan.** After 7 phases
  `parseBlocks` will have several bespoke directive branches; a future plan may
  extract a `readDirectiveBody` helper + directive registry to de-duplicate. Do
  not attempt that here — the bespoke branches mirror `fork`/`diagram` and are
  low-risk as-is.
- Reviewer focus: (a) exhaustive switches (typecheck gate), (b) `criteria` parse
  ordering vs `TASK_LINE`, (c) write-back correctness for the three interactive
  blocks (assert against the serialized `.md`), (d) the matrix `|`-split
  edge case, (e) `DiagramBlock` `flow` branch unchanged.
