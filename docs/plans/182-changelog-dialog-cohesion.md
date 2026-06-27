# Plan 182 — Changelog dialog cohesion: version rendered as the app's accent pill

Planned against commit `4a30d3b`.

## Problem

`ChangelogDialog.tsx` renders each release's version as ad-hoc bold text
(`<span className="font-semibold text-[13px] text-ink">v{entry.version}</span>`).
This is inconsistent with the app's established pattern for displaying
version/identifier chips elsewhere — those use a small bordered accent "pill"
drawn with the `accent-ring` / `accent-soft` / `accent-text` theme tokens.

## Convention to match

`RunStatusBar.tsx` renders a version chip as:

```
rounded-[7px] border border-accent-ring bg-accent-soft px-2 py-[3px]
font-mono text-[11px] text-accent-text
```

This is the canonical pill shape in the app (used for agent version display in
the run-status bar). The changelog version badge should match it exactly.

## Constraint

A Vitest test (`ChangelogDialog.test.tsx`) asserts `getByText('v1.2.0')` — the
version text content must remain the single text node `v{entry.version}` with no
additional DOM wrapping inside the `<span>`. The pill class change is purely on
the outer `<span>`, so this is satisfied automatically.

## Files changed

| File | Change |
|------|--------|
| `src/renderer/src/components/ChangelogDialog.tsx` | Replace the version `<span>` with the accent-pill class set; change row wrapper from `items-baseline` to `items-center` so the pill, title, and date remain vertically centred; add `font-medium` to the title span for a touch more hierarchy. |
| `docs/plans/182-changelog-dialog-cohesion.md` | This plan doc. |
| `docs/plans/README.md` | Index row added (plan 182, DONE). |

## Exact diff (entry header only)

Before:
```jsx
<div className="flex items-baseline gap-3 mb-2">
  <span className="font-semibold text-[13px] text-ink">
    v{entry.version}
  </span>
  {entry.title && (
    <span className="text-[13px] text-ink">{entry.title}</span>
  )}
```

After:
```jsx
<div className="flex items-center gap-3 mb-2">
  <span className="shrink-0 rounded-[7px] border border-accent-ring bg-accent-soft px-2 py-[3px] font-mono text-[11px] text-accent-text">v{entry.version}</span>
  {entry.title && (
    <span className="text-[13px] text-ink font-medium">{entry.title}</span>
  )}
```

No other markup is touched: `DialogTitle`, `DialogDescription`, loading text,
offline fallback text, notes list, and the `useEffect` data-fetching logic are
all unchanged.

## Verification

```
pnpm typecheck   # tsc --noEmit — must pass
pnpm test -- src/renderer/src/components/ChangelogDialog.test.tsx  # all 8 tests green
```

## Maintenance note

If the accent-pill shape ever changes in `RunStatusBar.tsx` (border-radius,
padding, token names), update the version `<span>` here to match. The two pill
usages are visually intentional co-references; they should stay in sync.
