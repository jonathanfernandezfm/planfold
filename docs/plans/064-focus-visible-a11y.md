# Plan 064: Restore keyboard focus-visible indicators on `all:unset` buttons

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 634b5de..HEAD -- src/renderer/src/theme/global.css`
> If `global.css` changed since this plan was written, compare the "Current
> state" excerpts against the live code before proceeding.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: a11y / bug
- **Planned at**: commit `634b5de`, 2026-06-25

## Why this matters

Several interactive elements in the app are declared with `all:unset`, which
resets `outline` to its initial `none`. Because no `:focus-visible` rule was ever
added back, keyboard users get **no visible focus indicator** on the rail
Settings/Help buttons, the tree row "more" button, the Settings back button, the
Settings nav items, and the segmented-control buttons. That fails WCAG 2.4.7
(Focus Visible) and makes keyboard navigation effectively unusable across the
Settings screen. This plan adds a single shared `:focus-visible` ring rule
targeting those elements, using the existing `--accent` token so it matches the
design. (As Plan 062/063/065–067 migrate these surfaces to `<Button>`/Tailwind —
which keep default focus styling — the rules added here are gradually retired;
this plan is the immediate, low-risk fix for shipped UI.)

## Current state

> Re-confirm line numbers against `global.css` before editing.

`src/renderer/src/theme/global.css` declares `all:unset` on these interactive
elements (none of them have any `:focus` / `:focus-visible` companion rule —
confirmed by searching the file):

- `.rail-foot-btn` — lines 43–44 (`all:unset; cursor:pointer; …`)
- `.trow-more` — lines 189–190
- `.settings-back` — lines 380–382
- `.settings-nav-item` — lines 391–393
- `.settings-seg button` — lines 421 (`all:unset; …`). NOTE: if Plan 062 has
  landed, `.settings-seg` no longer exists and you skip this selector.
- Also affected (not `all:unset`, but no focus styling): `.theme-toggle`
  (lines 284–285, `all:unset`), `.newfolder` (lines 196–197).

`--accent` (`#5B53E0` light / `#7B74EE` dark) is the existing focus accent; see
`global.css:5` and `:289`. A `--focus-border` token also exists
(`global.css:17`, `#cfc9f4`) used for composer focus. Use `--accent` for the
ring so it reads on both light/dark and on varied backgrounds.

Conventions: this is plain global CSS — match the surrounding rule style
(declarations on one line or indented short form is fine; keep it readable).
Add the new rule near the existing `.rail-foot-btn:hover` block or as a small
new section; do not scatter it.

## Commands you will need

| Purpose   | Command                                               | Expected on success          |
| --------- | ----------------------------------------------------- | ---------------------------- |
| Typecheck | `npm run typecheck`                                   | exit 0                       |
| Tests     | `npm test`                                            | all pass                     |
| Grep      | `rg -n "all:unset" src/renderer/src/theme/global.css` | lists the affected selectors |
| Manual    | `npm run dev`                                         | focus ring visible on Tab    |

## Scope

**In scope**:

- `src/renderer/src/theme/global.css` — add `:focus-visible` rules for the affected selectors.

**Out of scope** (do NOT touch):

- Any component file. Any color value. Any other CSS rule.
- The library `<Button>` / `<TextField>` etc. (they already retain the default
  focus outline / will get `focus-visible:ring` via Tailwind in 062/065–067).
- Radix-rendered menu items (Radix manages their focus styling via
  `data-[highlighted]`; do not override).

## Git workflow

- Branch: `advisor/064-focus-visible`
- Commit: `fix(theme): restore keyboard focus-visible indicators on unset buttons`
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Add the shared focus-visible rule

In `src/renderer/src/theme/global.css`, add one rule block. Place it right after
the `.rail-foot-btn[data-state="open"]` rule (around line 47), grouped as a small
"keyboard focus" section. The selectors are exactly the `all:unset` interactive
elements identified above (skip `.settings-seg button` if Plan 062 already
removed it — check with `rg "settings-seg" src/renderer/src/theme/global.css`):

```css
/* keyboard focus for elements reset with all:unset (default outline was stripped) */
.rail-foot-btn:focus-visible,
.theme-toggle:focus-visible,
.newfolder:focus-visible,
.trow-more:focus-visible,
.settings-back:focus-visible,
.settings-nav-item:focus-visible,
.rename-input:focus-visible,
.newfolder-input:focus-visible,
.settings-seg button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
  border-radius: 8px;
}
```

Rationale:

- `outline` (not `box-shadow`) so it does not collide with existing
  `background`/`box-shadow` transitions and survives rounded shapes.
- `:focus-visible` (not `:focus`) so mouse clicks do not show a ring — only
  keyboard/Tab navigation does. This matches user expectation and the intent of
  WCAG 2.4.7.
- `outline-offset: 2px` lifts it off the element edge for legibility on the
  tight rail icons.
- `border-radius: 8px` rounds the ring to roughly match the elements (harmless
  on already-rounded ones). If it looks wrong on `.rename-input`/`.newfolder-input`
  (which are 7px radius), drop those two from the selector list rather than
  fiddling per-element.

**Verify**:

- `rg -n "all:unset" src/renderer/src/theme/global.css` → the affected selectors are known.
- `npm run typecheck` → exit 0. `npm test` → all pass (CSS change, no behavior test affected).

### Step 2: Manual keyboard verification

`npm run dev`, then Tab through: the empty state button → rail "New plan" →
vault rows → rail footer Settings/Help → into Settings → Back button → each nav
item. Each must show a visible accent ring on keyboard focus and **no** ring on
mouse click. Toggle dark mode and confirm the ring reads on both themes.

**Verify**: visually confirmed in both themes; no mouse-click ring appears.

## Test plan

- No automated test is practical for focus styling in jsdom (no layout / no
  `:focus-visible` matching). The regression guard is the manual check in Step 2.
- Existing 155 tests stay green (no DOM/behavior change).

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` exits 0 (all 155).
- [ ] The `:focus-visible` rule exists in `global.css` covering every currently-present selector from the list above.
- [ ] Manual Tab-through shows an accent ring on every affected element in both light and dark; no ring on mouse click.
- [ ] `docs/plans/README.md` status row updated.

## STOP conditions

Stop and report back (do not improvise) if:

- Plan 062 has removed `.settings-seg` but other selectors in the list have also
  moved (e.g. a concurrent change altered class names) — re-derive the selector
  list from `rg "all:unset"` and `rg ":focus" src/renderer/src/theme/global.css`
  before writing; do not guess.
- The ring is invisible in dark mode on a specific element (low contrast) —
  report the element; do not switch to a hardcoded color (token is correct; the
  issue is likely the element's own bg).

## Maintenance notes

- As Plans 065–067 migrate these surfaces to `<Button>`/Tailwind (which carry
  their own `focus-visible` styling), the corresponding selectors here become
  dead and should be deleted in those plans. After 066/067 land, re-run
  `rg "all:unset" src/renderer/src/theme/global.css` — an empty result means this
  whole rule can be removed.
- Reviewer: the thing to scrutinize is that no `:focus` (non-visible) rule was
  added — mouse users must not see rings.
