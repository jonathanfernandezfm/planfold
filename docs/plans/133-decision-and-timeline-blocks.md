# Plan 133 — Decision-log + timeline plan-format blocks (read-only v1)

**Planned at:** `4d6edbc`, 2026-06-27 · **Priority:** P3 · **Effort:** M · **Risk:** LOW · **Depends on:** —

## Why

Real planning documents carry two recurring shapes the current format can't express:

- **Decisions** — a log of *resolved* choices (with an id, a status, and a one-line
  rationale). Planfold already has `fork` (a decision to make *now*) and `matrix` (a
  scored comparison), but neither is the right home for "we already decided X for
  reason Y" — those end up buried in prose.
- **Timeline** — a sequence of phases/milestones with optional dates and a done/not-done
  state. Today this is muddled into the `tasks` list, but phases are not actionable
  checkboxes (they mark *progress along an arc*, often calendar-driven).

This plan adds both as **new plan-format block kinds** (`decisions` and `timeline`),
flowing through the same pipeline every other block uses (071 added seven this way:
type → parse → serialize → component → `PlanDocument` switch). **v1 is intentionally
read-only/static** — no interactive toggling or write-back. That keeps the scope small
and the grammar stable; interactive editing is an explicit follow-up.

## Stack / conventions (match these)

- Electron 31 + React 18 + TypeScript + Tailwind v4 + Vitest. Package manager is **pnpm**.
- **All styling is Tailwind utilities in JSX.** Do NOT edit `global.css`, do NOT add
  `dark:` variants (dark mode is handled entirely by the token layer). Reuse existing
  tokens only: `text-ink`, `text-ink-soft`, `text-done`, `text-danger`, `text-accent`,
  `bg-card`, `bg-accent`, `border-line`, `font-ui`, `font-mono`.
- Icons: `iconoir-react` (already a dependency).
- Tests are co-located `*.test.ts(x)`; `.tsx` tests use jsdom. Path aliases: `@shared`
  → `src/shared`, `@ui` → `src/renderer/src/ui`.
- The `Block` union is discriminated on `kind`; there is **no `default`** in the
  `serializeBlock` or `PlanDocument` switches — TypeScript exhaustiveness is the gate
  that forces the new kinds to be handled everywhere. `pnpm typecheck` proves it.

## Current state (the block pipeline — every block touches all of these)

Model the new kinds exactly on `criteria`/`questions` (fenced directives whose item
lines carry an `(...)` attribute group). Excerpts verified at `4d6edbc`:

- **Type** — `src/shared/plan-format/types.ts:45-61` — the `Block` union.
- **Parse** — `src/shared/plan-format/parse.ts:88-242` — `parseBlocks`. `criteria` is
  recognized by `CRITERIA_OPEN` (line 36), its body consumed until `FENCE_CLOSE`
  (line 39) while each line matches `CRITERIA_LINE`. `questions` parses an `(...)`
  inner via `parseQuestion` (lines 72-80): split on `,`, pick `id=…` / a bare flag.
- **Serialize** — `src/shared/plan-format/serialize.ts:16-79` — `serializeBlock` switch.
- **Component** — `src/renderer/src/components/blocks/*.tsx`. Static blocks use
  `memo`, props in, JSX out, no callback (see `RefBlock.tsx`, `MatrixBlock.tsx`).
  Each component is wrapped by `BlockShell` at `PlanDocument.tsx:154-158`.
- **Wiring** — `src/renderer/src/components/PlanDocument.tsx:110-153` — the
  `switch (block.kind)` inside the map.

## Grammar

### decisions

```
:::decisions
- decision(id=001, accepted) Adopt Postgres for the primary store
- decision(id=002, rejected) Use Mongo — team lacks operational experience
- decision(id=003) Default to REST until a gRPC need appears
:::
```

- Opener: `DECISIONS_OPEN = /^:::decisions(?:\{([^}]*)\})?\s*$/` (the `{…}` is optional
  and currently unused; kept for forward-compat with every other opener).
- Item line: `/^- decision\(([^)]*)\)\s*(.*)$/`. The inner `(...)` is a comma list:
  `id=<value>` (first match wins) and a status token of
  `proposed` | `accepted` | `rejected` (default `proposed`). Text after `)` is the title.
- Serialize: head `:::decisions`; each item
  `- decision(id=${id}${status!=='proposed'?', '+status:''}) ${title}`; close `:::`.

### timeline

```
:::timeline
- phase() Discovery — user interviews @ 2026-06-01
- phase() Build core — implement the editor @ 2026-07-01
- phase() done Discovery — user interviews @ 2026-06-01
:::
```

- Opener: `TIMELINE_OPEN = /^:::timeline(?:\{([^}]*)\})?\s*$/`.
- Item line: `/^- phase\(([^}]*)\)\s+(done\s+)?(.*?)(?:\s+@\s+(\S+))?$/`.
  - group1 = inner attrs (**ignored** — `done` is NOT read from the parens),
  - group2 = optional `done\s+` flag → the `done` boolean (truthy ⇒ done),
  - group3 = label (trim),
  - group4 = optional date (trim).
- Serialize: head `:::timeline`; each item
  `` `- phase() ${done ? 'done ' : ''}${label}${date ? ' @ ' + date : ''}` ``; close `:::`.

> **Grammar decision (resolved ambiguity).** The original sketch showed
> `phase(done)` with the flag *inside* the parens, but also specified the line regex
> above, where `done` is captured in **group2** (a leading token after the paren). Per
> this plan's STOP guidance ("prefer the exact regex; if a fixture won't round-trip,
> simplify and document"), the regex is authoritative: the `done` flag is emitted as a
> post-paren `done ` token and read from group2; the parens are always empty in v1.
> This makes `parse → serialize → parse` a clean fixed point (locked by the round-trip
> test). Known v1 limitation: a label whose text begins with the literal token `done`
> may be misparsed — do not use such labels; revisit when the grammar grows.

## Files in scope

- `src/shared/plan-format/types.ts` — add `DecisionItem`, `TimelinePhase`, two `Block` members.
- `src/shared/plan-format/parse.ts` — two `*_OPEN` regexes, two item-line regexes, two parse arms.
- `src/shared/plan-format/serialize.ts` — `case 'decisions'` + `case 'timeline'`.
- `src/shared/plan-format/parse.test.ts` / `serialize.test.ts` / `roundtrip.test.ts` — fixtures + assertions.
- `src/renderer/src/components/blocks/DecisionLogBlock.tsx` (+ `.test.tsx`) — read-only list.
- `src/renderer/src/components/blocks/TimelineBlock.tsx` (+ `.test.tsx`) — vertical timeline.
- `src/renderer/src/components/PlanDocument.tsx` — import + two switch arms.
- `docs/plans/README.md` — one status row + one dependency-notes bullet.

## Files explicitly OUT of scope

- `src/shared/plan-format/mutations.ts` / `index.ts` — no write-back (read-only v1).
- `src/main/agent/plan-contract.md` — the agent won't emit these until documented; that
  is a separate follow-up (see Maintenance notes). This plan ships the format + render.
- `global.css`, `tailwind.css` — no CSS/token changes.
- `src/main/**`, `src/preload/**` — no IPC/main changes.

## Steps

### 1. Types (`types.ts`)

```ts
export interface DecisionItem {
  id: string
  title: string
  status: 'proposed' | 'accepted' | 'rejected'
}
export interface TimelinePhase {
  label: string
  date?: string
  done: boolean
}
```

Add to the `Block` union:

```ts
| { kind: 'decisions'; items: DecisionItem[] }
| { kind: 'timeline'; items: TimelinePhase[] }
```

### 2. Parse (`parse.ts`)

Add the two openers + two item-line regexes alongside `CRITERIA_OPEN`. In `parseBlocks`,
add two arms modeled on the `questions` arm: `flushProse()` first, then consume lines
until `FENCE_CLOSE`, parsing each item line. Inner `(...)` parsing mirrors `parseQuestion`
(split on `,`, trim, pick `id=`/status). For timeline, read `done` from group2 and
`date` from group4 (ignore group1 inner).

### 3. Serialize (`serialize.ts`)

Add the two arms (see Grammar). Trim title/label.

### 4. Tests (plan-format)

- `parse.test.ts`: one decisions fixture (proposed/accepted/rejected) + one timeline
  fixture (done + not-done, with/without date); assert parsed shape via `toEqual`.
- `serialize.test.ts`: assert canonical serialized output for each kind.
- `roundtrip.test.ts`: add one `it` per kind proving
  `parsePlan(serializePlan(doc)).blocks` deep-equals `doc.blocks` (model the existing
  "round-trips a fork question" case at lines 32-48 — inline `PlanDoc`, no fixture file).

### 5. Components

- `DecisionLogBlock.tsx` (`memo`, static): header ("Decision log" + `ClipboardCheck`);
  one row per item showing the id in `font-mono`, the title, and a status badge —
  `accepted` → `text-done`, `rejected` → `text-danger`, `proposed` → `text-ink-soft`.
- `TimelineBlock.tsx` (`memo`, static): header ("Timeline" + `Calendar`); vertical
  timeline with a left rail (dot + connecting line via `border-line`). `done` phases
  get a filled dot (`bg-accent`) + muted/struck label (`text-ink-soft line-through`);
  others get an outline dot (`border-line`). `date` rendered `font-mono` small.
- Each `*.test.tsx`: render given props, assert items/status/date render (model
  `RefBlock.test.tsx` / `MatrixBlock.test.tsx` static assertions).

### 6. Wiring (`PlanDocument.tsx`)

Import the two components; add `case 'decisions'` and `case 'timeline'` arms returning
`<DecisionLogBlock items={block.items} />` / `<TimelineBlock items={block.items} />`.
No callbacks (read-only). The switch stays exhaustive.

### 7. Index (`docs/plans/README.md`)

One status row + one dependency-notes bullet (follows the 071 pipeline; static/read-only v1).

## Verification (run from the worktree root with pnpm)

1. `pnpm typecheck` → no errors (proves both switches are exhaustive).
2. `pnpm test` → all green, including new parse/serialize/round-trip/component cases.
3. `pnpm lint` → clean.
4. `pnpm build` → succeeds.

## Done criteria (machine-checkable)

- `pnpm typecheck` and `pnpm test` both pass.
- `serializeBlock` and the `PlanDocument` switch both handle `decisions` + `timeline`.
- `parse → serialize → parse` is a fixed point for both new kinds (round-trip tests).
- Both blocks render read-only (no `onToggle`/`onChange` props, no write-back).

## Test plan

New: `parse.test.ts` (2), `serialize.test.ts` (2), `roundtrip.test.ts` (2),
`DecisionLogBlock.test.tsx`, `TimelineBlock.test.tsx`. No mutations tests (read-only).

## Maintenance notes

- **Interactive editing follow-up.** v1 is static. A follow-up can add
  `withDecisionStatus` / `withPhaseDone` mutations + `onToggle` callbacks (model
  `withCriteriaToggle`/`withQuestionToggle`) and document the kinds in
  `src/main/agent/plan-contract.md` so the agent emits them.
- **Agent contract.** These kinds only appear in generated plans once
  `plan-contract.md` documents them — intentionally deferred out of this plan.
- **Timeline grammar.** If a richer phase attribute set is needed later (owner,
  dependency, duration), put it in the ignored `(...)` inner (group1) rather than the
  label, so the existing regex keeps round-tripping.

## STOP conditions

- The live code at the cited locations doesn't match the "Current state" excerpts
  (drift since `4d6edbc`).
- The timeline line-regex ambiguity can't be resolved cleanly — prefer the exact regex
  above; if a fixture won't round-trip, simplify the grammar and document it (do NOT
  silently drop data).
- A verification command fails twice after a reasonable fix.
- The change requires touching out-of-scope files.
