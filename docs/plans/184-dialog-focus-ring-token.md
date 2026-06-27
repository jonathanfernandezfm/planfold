# Plan 184 — Dialog focus-ring token: close button `ring-ring` → `ring-accent`

**Planned against commit 4a30d3b.**

## Problem

The app standardizes on `focus-visible:ring-2 focus-visible:ring-accent` for all
keyboard focus rings (verified in `SettingsView.tsx`, `QuickOpen.tsx`, and
`SegmentedControl.tsx`). The `Dialog` primitive's built-in close (X) button was
an outlier: it used `focus-visible:ring-ring` — a token that exists for Radix
compatibility but is unused everywhere else in `src/renderer/src/ui/` for focus
styling.

This inconsistency means every dialog's close button shows a different focus ring
color than every other focusable control in the app, breaking the visual focus
contract across modals.

## Fix

Single class swap in the `RDialog.Close` element inside `DialogContent`:

```diff
- focus-visible:ring-ring
+ focus-visible:ring-accent
```

File changed: `src/renderer/src/ui/Dialog.tsx` — one attribute token, no logic change.

## Verification: no other `ring-ring` usages in `src/renderer/src/ui/`

Grep of `ring-ring` across `src/renderer/src/ui/*.tsx` before this change returned
only the single `Dialog.tsx:25` hit. No other file in `ui/` used `ring-ring`, so no
additional changes were needed within scope.

## Files changed

| File | Change |
| ---- | ------ |
| `src/renderer/src/ui/Dialog.tsx` | `focus-visible:ring-ring` → `focus-visible:ring-accent` on `RDialog.Close` |
| `docs/plans/184-dialog-focus-ring-token.md` | This plan doc |
| `docs/plans/README.md` | Status row added |

## Tests

`src/renderer/src/ui/Dialog.test.tsx` does not assert on focus-ring classes; it
tests open/close behavior and passes unchanged after this swap.

## Maintenance note

App-wide convention (enforced from this change forward): **all focusable controls
must use `focus-visible:ring-2 focus-visible:ring-accent`** for their keyboard
focus ring. Do not introduce `ring-ring` or raw color values for focus styling.
When adding new Radix-based primitives to `src/renderer/src/ui/`, copy the
pattern from `SegmentedControl.tsx` or `QuickOpen.tsx` as a reference.
