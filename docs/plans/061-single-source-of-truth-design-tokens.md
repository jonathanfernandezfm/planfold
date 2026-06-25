# Plan 061: Make design tokens single-source (Tailwind `@theme inline` referencing the `global.css` variables)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 634b5de..HEAD -- src/renderer/src/theme/global.css src/renderer/src/theme/tailwind.css`
> If either file changed since this plan was written, compare the "Current
> state" excerpts against the live code before proceeding; on a mismatch,
> treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW-MED
- **Depends on**: none (this is the foundation for the 060-series UI batch — land it first)
- **Category**: tech-debt / migration
- **Planned at**: commit `634b5de`, 2026-06-25

## Why this matters

Planfold's color and font tokens are defined in **two places that can drift**.
The light-theme values exist both in `src/renderer/src/theme/global.css` (`:root`
block, used by every global classname) **and** in
`src/renderer/src/theme/tailwind.css` (`@theme` block, used by Tailwind v4
utilities like `bg-paper`, `text-ink`). The dark-theme overrides exist **only**
in `global.css` — including a hand-mirrored `--color-*` block that re-sets the
Tailwind variables for dark mode.

Consequence: editing `--accent` for light mode requires changing it in two files
or the library components and the app surface diverge silently. This is the
single highest-leverage UI fix because every migration plan (065–067) assumes one
source of truth. Tailwind v4 has a feature built for exactly this:
`@theme inline`, which makes a utility like `bg-paper` emit
`background-color: var(--paper)` (referencing our existing variable) instead of
a resolved hex value. Once that bridge uses `var(--*)`, dark mode "just works"
because `global.css` already overrides `--paper` (etc.) under
`html[data-theme="dark"]`, and the override cascades into every utility.

## Current state

> Re-confirm line numbers against the live files before editing.

`src/renderer/src/theme/global.css` `:root` (lines 3–29) is the visual source of
truth — e.g.:

```css
:root {
  --paper: #fcfbf9;
  --ink: #1e1b17;
  --ink-soft: #6b655c;
  --line: #eae6de;
  --card: #ffffff;
  --accent: #5b53e0;
  --accent-soft: #eeedfb;
  --doing: #e9a23b;
  --done: #4ca06a;
  --todo: #9a948a;
  --ui: 'Hanken Grotesk', system-ui, sans-serif;
  --read: 'Newsreader', Georgia, serif;
  --mono: 'JetBrains Mono', monospace;
  /* …secondary surface tokens, shadows, danger, etc.… */
}
```

`src/renderer/src/theme/tailwind.css` (the whole file, 32 lines) **re-declares**
the same values statically:

```css
@layer theme, base, components, utilities;

@import 'tailwindcss/theme.css' layer(theme);
@import 'tailwindcss/utilities.css' layer(utilities);

@theme {
  --color-paper: #fcfbf9;
  --color-ink: #1e1b17;
  --color-ink-soft: #6b655c;
  --color-line: #eae6de;
  --color-card: #ffffff;
  --color-accent: #5b53e0;
  --color-accent-soft: #eeedfb;
  --color-doing: #e9a23b;
  --color-done: #4ca06a;
  --color-todo: #9a948a;

  --color-background: #fcfbf9;
  --color-foreground: #1e1b17;
  --color-border: #eae6de;
  --color-primary: #5b53e0;
  --color-muted-foreground: #6b655c;

  --font-ui: 'Hanken Grotesk', system-ui, sans-serif;
  --font-read: 'Newsreader', Georgia, serif;
  --font-mono: 'JetBrains Mono', monospace;
}
```

And `global.css` dark block (lines 288–330) overrides the `--*` variables AND
duplicates a `--color-*` mirror specifically to keep Tailwind utilities working
in dark mode (lines 324–329):

```css
html[data-theme='dark'] {
  --paper: #1a1714;
  --ink: #eae5dc; /* …the real dark overrides… */

  /* Tailwind token mirrors (--color-* used by Tailwind v4 utilities) */
  --color-paper: #1a1714;
  --color-ink: #eae5dc;
  --color-ink-soft: #9b9389;
  --color-line: #302c27;
  --color-card: #211e1a;
  --color-accent: #7b74ee;
  --color-accent-soft: #201c38;
  --color-background: #1a1714;
  --color-foreground: #eae5dc;
  --color-border: #302c27;
  --color-primary: #7b74ee;
  --color-muted-foreground: #9b9389;
}
```

**Conventions to honor:**

- The paper/ink aesthetic and all existing hex values are a decision — DO NOT
  change any color value. This plan only changes _where values are declared_,
  not _what they are_. Light must look identical; dark must look identical.
- Tailwind is imported **without Preflight** (see the comment at the top of
  `tailwind.css`) so it does not reset `global.css`. Keep that.
- `global.css` stays the visual source of truth (the approved design spec,
  `docs/specs/2026-06-25-ui-component-library-design.md`, says so explicitly).

## Commands you will need

| Purpose   | Command             | Expected on success     |
| --------- | ------------------- | ----------------------- |
| Typecheck | `npm run typecheck` | exit 0, no errors       |
| Tests     | `npm test`          | all pass (baseline 155) |
| Build     | `npm run build`     | exit 0, produces `out/` |
| Grep      | `rg -n "..." src/`  | (used per step)         |

## Scope

**In scope** (the only files you should modify):

- `src/renderer/src/theme/tailwind.css` — rewrite the `@theme` block to `@theme inline` referencing `var(--*)`.
- `src/renderer/src/theme/global.css` — remove the `--color-*` mirror block from the dark section ONLY (lines ~324–329). Leave every other rule untouched.

**Out of scope** (do NOT touch):

- Do NOT change any color/font _value_ anywhere. No hex edits, no new tokens.
- Do NOT add, rename, or remove any global classname.
- Do NOT touch any component file (`App.tsx`, `Composer.tsx`, …). The whole point
  is that nothing else changes.
- Do NOT move tokens out of `global.css` (the spec defers that — see the spec's
  "Out of scope" list). `global.css` `:root` stays the source.

## Git workflow

- Branch: `advisor/061-single-source-tokens`
- Commit per step. Conventional messages, e.g.:
  - `refactor(theme): bridge tailwind tokens to global.css vars via @theme inline`
  - `refactor(theme): drop duplicated dark-mode --color-* mirror`
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Rewrite `tailwind.css` to reference the `global.css` variables

Replace the entire `@theme { … }` block in `src/renderer/src/theme/tailwind.css`
with an `@theme inline { … }` block that maps each Tailwind namespace variable to
the corresponding existing custom property. Keep the `@layer` and the two
`@import` lines exactly as they are. The result:

```css
/*
 * Tailwind v4 is imported without Preflight so it does not reset the existing
 * global.css styling. global.css remains the visual source of truth for tokens;
 * `@theme inline` makes Tailwind utilities reference those same CSS variables
 * (e.g. `bg-paper` -> `background-color: var(--paper)`), so dark-mode overrides
 * in global.css cascade into every utility with no duplication.
 */
@layer theme, base, components, utilities;

@import 'tailwindcss/theme.css' layer(theme);
@import 'tailwindcss/utilities.css' layer(utilities);

@theme inline {
  --color-paper: var(--paper);
  --color-ink: var(--ink);
  --color-ink-soft: var(--ink-soft);
  --color-line: var(--line);
  --color-card: var(--card);
  --color-accent: var(--accent);
  --color-accent-soft: var(--accent-soft);
  --color-doing: var(--doing);
  --color-done: var(--done);
  --color-todo: var(--todo);

  --color-background: var(--paper);
  --color-foreground: var(--ink);
  --color-border: var(--line);
  --color-primary: var(--accent);
  --color-muted-foreground: var(--ink-soft);

  --font-ui: var(--ui);
  --font-read: var(--read);
  --font-mono: var(--mono);
}
```

**Why `inline`:** with plain `@theme`, Tailwind resolves `--color-paper` to a
hex at build time and emits that hex into the utility — so the dark override of
`--paper` would not reach it (which is exactly why the `--color-*` mirror exists
today). `@theme inline` emits `var(--paper)` instead, so the runtime cascade
from `html[data-theme="dark"]` flows through automatically.

**Verify**: `npm run typecheck` → exit 0. `npm run build` → exit 0 (confirms
Tailwind compiles the `@theme inline` block without error).

### Step 2: Delete the now-redundant `--color-*` mirror from the dark block

In `src/renderer/src/theme/global.css`, inside the
`html[data-theme="dark"] { … }` rule, remove ONLY this comment + block (currently
around lines 324–329):

```css
/* Tailwind token mirrors (--color-* used by Tailwind v4 utilities) */
--color-paper: #1a1714;
--color-ink: #eae5dc;
--color-ink-soft: #9b9389;
--color-line: #302c27;
--color-card: #211e1a;
--color-accent: #7b74ee;
--color-accent-soft: #201c38;
--color-background: #1a1714;
--color-foreground: #eae5dc;
--color-border: #302c27;
--color-primary: #7b74ee;
--color-muted-foreground: #9b9389;
```

Leave every other line in the dark block (the `--paper:#1A1714; --ink:#EAE5DC; …`
overrides of the base tokens) exactly as-is. Those overrides are now the single
place dark colors are defined, and they cascade into Tailwind via Step 1.

**Verify**:

- `rg -n "color-paper|#fcfbf9|#FCFBF9" src/renderer/src/theme/` → `global.css:3` (the `:root` `--paper` source) is the only remaining _value_; `tailwind.css` should contain only `var(--paper)` for paper. (Run the broader grep in Done criteria.)
- `npm run typecheck` → exit 0. `npm test` → all pass.

### Step 3: Prove light + dark still render the same (no-value-changed guarantee)

There is no pixel test in the repo, so prove equivalence structurally:

- Confirm no hex value was altered or removed from the **base** `:root` or the
  dark block's base-token lines. `rg -n "#[0-9a-fA-F]{3,6}" src/renderer/src/theme/global.css`
  should return the same set of hex literals as before this plan (compare against
  your `git diff`: the diff for `global.css` must be ONLY the deletion of the
  `--color-*` mirror block — nothing else).
- Run the app and toggle the theme (rail toggle, or Settings → Appearance):
  `npm run dev` → confirm visually that light and dark look unchanged,
  including library components (`<Button>`, dropdowns) and global-class surfaces
  (composer, rail, settings).

**Verify**: `git diff src/renderer/src/theme/global.css` shows exactly one hunk
(the mirror deletion). `npm run build` → exit 0.

## Test plan

- No new tests required — this plan changes declaration location, not behavior
  or DOM. The existing 155 tests are the regression net (they exercise
  `<Button>`, `Composer`, `VaultTree`, `SettingsView`, etc., which consume the
  bridged tokens).
- The "no hex value changed" grep (Step 3) is the structural guarantee.

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` exits 0 (all 155 pass).
- [ ] `npm run build` exits 0.
- [ ] `tailwind.css` `@theme` is now `@theme inline` and every entry is a
      `var(--*)` reference (no hex literals remain in `tailwind.css`).
- [ ] The `--color-*` mirror block is gone from `global.css`'s dark section.
- [ ] `git diff src/renderer/src/theme/global.css` is exactly the mirror-block
      deletion — no color value added, removed, or changed.
- [ ] `docs/plans/README.md` status row updated.

## STOP conditions

Stop and report back (do not improvise) if:

- The live `tailwind.css` / `global.css` do not match the "Current state"
  excerpts (drift since `634b5de`).
- `@theme inline` does not compile in this project's `@tailwindcss/vite` version
  (report the build error — do not fall back to plain `@theme` with duplicated
  values; that re-creates the drift this plan removes).
- Removing the `--color-*` mirror breaks dark mode for Tailwind utilities (a
  component goes unstyled in dark) — this would mean Step 1's `inline` mapping is
  not taking effect; report rather than re-adding the mirror.
- You find a token used by Tailwind utilities that has NO corresponding `--*`
  variable in `global.css` `:root` (list it; do not invent a value).

## Maintenance notes

- After this lands, **all** token edits (light or dark, any reason) go in
  `global.css` only. `tailwind.css` should never need editing for a color/font
  change again. Reviewers should reject any PR that re-introduces a hex into
  `tailwind.css` or a `--color-*` override anywhere except this bridge.
- New tokens: add the value to `global.css` `:root` (and the dark block if it
  changes by theme), then add one `--color-<name>: var(--<name>);` line to the
  `@theme inline` block so a Tailwind utility is generated.
- The 060-series migration plans (065–067) consume this: they convert global
  classnames to Tailwind utilities referencing these same bridged tokens.
