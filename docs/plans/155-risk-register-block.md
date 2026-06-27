# Plan 155 — New plan-format block: Risk Register (`:::risks`)

**Planned at commit:** `e25bc94`
**Priority:** P3 · **Effort:** M · **Risk:** LOW · **Depends on:** — (071/133 established the block pipeline)

## Why this matters

Plans routinely need an explicit, scannable **risk register** — today risks get
buried in prose. The plan format already has a proven pipeline for adding block
kinds (plans 071 and 133 added nine). This adds one more **read-only** kind,
`risks`, following the **exact recipe** of the existing `decisions` block
(plan 133), which is the closest analogue (an id + a title + a status-like enum).

## The exemplar to mirror: the `decisions` block

`decisions` is implemented across these touch points — **mirror each one** for
`risks`:

1. **Type** — `src/shared/plan-format/types.ts`:
   ```ts
   export type DecisionStatus = 'proposed' | 'accepted' | 'rejected'
   export interface DecisionItem { id: string; title: string; status: DecisionStatus }
   // …and in the Block union:
   | { kind: 'decisions'; items: DecisionItem[] }
   ```
2. **Parse** — `src/shared/plan-format/parse.ts`: a `DECISIONS_OPEN` opener regex
   + a `DECISION_LINE` content-line regex + the branch that builds `DecisionItem[]`.
3. **Serialize** — `src/shared/plan-format/serialize.ts`: the `case 'decisions':`
   arm that inverts the parse format exactly (round-trip must be a fixed point).
4. **Component** — `src/renderer/src/components/blocks/DecisionLogBlock.tsx`
   (read it; it is a static, memoized component with a `STATUS_CLASS` color map
   using existing tokens `text-done`/`text-danger`/`text-ink-soft`).
5. **Wiring** — `src/renderer/src/components/PlanDocument.tsx`: the import + the
   `case 'decisions':` arm in the `switch (block.kind)`.
6. **Tests** — `DecisionLogBlock.test.tsx` (component) + the round-trip / parse
   coverage in `src/shared/plan-format/*.test.ts` (find the decisions cases).

Read **all six** for `decisions` first, then replicate for `risks`.

## The `risks` format (design — keep round-trip clean)

```
:::risks
- risk(id=001, severity=high) Data loss — back up the vault before migration
- risk(id=002, severity=med) Scope creep — strict change control
- risk(id=003, severity=low) Timezone bugs — store timestamps in UTC
:::
```

- `RiskSeverity = 'low' | 'med' | 'high'`.
- `RiskItem { id: string; severity: RiskSeverity; title: string }`.
- Block: `| { kind: 'risks'; items: RiskItem[] }`.
- Parser line regex must tolerate the same `id`/attr shape the `decisions` line
  uses. Keep `title` as the free text after `)`. **The round-trip test
  (`parse → serialize → parse`) must be a fixed point** — copy the decisions
  round-trip test and adapt; if your serialize output doesn't re-parse
  identically, fix the format (e.g. attribute order, spacing) until it does.
- **Static / read-only v1** — no interactive toggling, no `mutations.ts` entry,
  no agent-contract (`plan-contract.md`) change. (Matches how 133 shipped
  `decisions`/`timeline` v1.)

## Component

Create `src/renderer/src/components/blocks/RiskRegisterBlock.tsx` modeled on
`DecisionLogBlock.tsx`:
- Header row with an iconoir icon (use `WarningTriangle` from `iconoir-react`)
  and a `font-mono` uppercase "Risk register" label, same classes as the
  decisions header.
- One row per item: `#id` (mono, `text-ink-soft`), the title (`text-ink`,
  flex-1), and a severity pill on the right colored via a `SEVERITY_CLASS` map:
  `high → text-danger`, `med → text-ink-soft` (or an amber token if one exists —
  check `tailwind.css` tokens; do NOT add a new token), `low → text-ink-soft`.
- `memo`-wrapped, Tailwind-in-JSX only, existing tokens only, no `global.css`,
  no `dark:` variants.

## Scope

**In scope:** `types.ts`, `parse.ts`, `serialize.ts`, the new
`RiskRegisterBlock.tsx` + its test, `PlanDocument.tsx` (import + switch arm),
and the plan-format round-trip/parse tests for the new kind.

**Out of scope:** mutations/interactivity, the agent contract doc, any other
block kind, `global.css`, new tokens, IPC, the `matrix`/`decisions`/`timeline`
implementations themselves (read-only references).

## Steps

1. Read the six `decisions` touch points listed above.
2. Add the `RiskSeverity`/`RiskItem` types + the `risks` arm to the `Block` union.
3. Add the `RISKS_OPEN` + `RISK_LINE` regexes and the parse branch.
4. Add the `case 'risks':` serialize arm; confirm round-trip fixed point.
5. Build `RiskRegisterBlock.tsx`.
6. Add the import + `case 'risks':` arm in `PlanDocument.tsx`.
7. Tests: a `RiskRegisterBlock.test.tsx` (renders items + severities, mirrors
   `DecisionLogBlock.test.tsx`) and a plan-format round-trip test for a `:::risks`
   fixture (mirror the decisions round-trip assertion).

## Verification (from the worktree root)

```
pnpm install        # first run only
pnpm typecheck
pnpm test
pnpm build
```

## Done criteria

- A `:::risks` block parses, serializes (round-trip fixed point), and renders.
- New component + round-trip tests pass; full suite green.
- `pnpm typecheck && pnpm test && pnpm build` all green.
- No `global.css` edits, no new tokens, no `dark:` variants, no mutations entry.

## STOP conditions

- If `PlanDocument.tsx`'s `switch` is being converted to a registry by another
  change you can see in the diff, STOP and report (avoid colliding with a
  concurrent refactor) — but at `e25bc94` it is a plain switch; just add an arm.
- If you cannot make the round-trip a fixed point without changing the
  *decisions* grammar, STOP — do not touch other blocks; report the conflict.

## Maintenance note

If risks later need interactive mitigation tracking, add a `withRiskMitigation`
mutation following the `criteria`/`questions` interactive pattern and a contract
entry — explicitly deferred from v1.
