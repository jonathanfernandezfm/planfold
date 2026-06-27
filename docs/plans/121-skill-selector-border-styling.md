# Plan 121 — Skill selector restyle + global soft-border default + button variant borders

**Priority:** P2 | **Effort:** S–M | **Depends on:** —

**Planned at:** `4d6edbc` (HEAD at time of writing)

---

## Problem

Two related visual issues in the app:

1. **Accidental black borders.** Tailwind v4 changed the `border` utility so it
   no longer defaults to a gray color — elements using `border` without an explicit
   `border-<color>` render with `currentColor` (effectively near-black). Anywhere
   the app happens to have a bare `border` class without a color companion, a thick
   black border appears.

2. **Chip remove button has an out-of-place visible border.** The "×" remove button
   inside each skill/command chip in `CommandsRow` (Settings → Models & generation)
   uses `variant="ghost"` which carries `border border-line`. That 1 px border is
   visually jarring on a 16 × 16 icon-sized button embedded in a filled accent chip.

---

## Solution

### 1. Global default border color (`global.css` base reset)

Add `border-color: var(--line)` to the existing base-reset `*` rule. This is an
explicit allowed CSS fallback (see `docs/conventions/styling.md` → "The base
reset"). Any `border` utility without a companion `border-<color>` now resolves to
the app's soft token `--line` instead of `currentColor`.

No regression risk: components that already use `border-line` / `border-danger-border`
/ `border-accent-ring` etc. continue to use their explicit token — the base reset
only fills the gaps.

### 2. Button variants audit

The existing `Button.tsx` cva variants are reviewed:

| Variant   | Before                                         | After        |
|-----------|------------------------------------------------|--------------|
| `primary` | `border-none bg-accent text-white …`           | unchanged    |
| `ghost`   | `border border-line bg-paper text-ink-soft …`  | unchanged    |
| `danger`  | `border border-danger-border bg-card …`        | unchanged    |

All variants already use explicit `border-<token>` classes or `border-none`, so no
black-border risk from the Button component itself. No change to `Button.tsx`.

### 3. Skill selector polish (`CommandsRow`)

The "×" remove button inside each chip:
- Before: `variant="ghost" className="h-4 w-4 min-w-0 rounded-full p-0 text-accent hover:bg-hover"`
  — inherits `border border-line bg-paper` from ghost, giving a visible ring on a tiny button inside an accent chip.
- After: adds `border-0 bg-transparent` overrides to eliminate the ring while keeping
  all other ghost styling (opacity, cursor, disabled state via the cva base).

The "Add" button and the text input in `CommandsRow` are already styled correctly
(`border border-line`) and are unchanged.

`CommandAutocomplete.tsx` already uses `border border-line` — no change needed.

---

## Files changed

| File | Change |
|------|--------|
| `src/renderer/src/theme/global.css` | Add `border-color: var(--line)` to `*` base-reset block |
| `src/renderer/src/components/settings/SettingsView.tsx` | Chip remove button: add `border-0 bg-transparent` to override ghost border |

---

## Drift check

```
git diff 4d6edbc..HEAD -- \
  src/renderer/src/theme/global.css \
  src/renderer/src/ui/Button.tsx \
  src/renderer/src/components/settings/SettingsView.tsx \
  src/renderer/src/components/CommandAutocomplete.tsx
```

If `global.css` already has a `border-color` rule in the `*` block, or if
`Button.tsx` variants have changed, run the drift check and adjust accordingly.

---

## Verification

```
pnpm typecheck   # must pass
pnpm test        # must pass (Button.test.tsx unchanged; no new tests needed)
pnpm build       # must pass
```
