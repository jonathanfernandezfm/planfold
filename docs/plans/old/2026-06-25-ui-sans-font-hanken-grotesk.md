# Swap the App UI Sans Font: Inter → Hanken Grotesk

> **For agentic workers:** This is a small, self-contained CSS-token change.
> Follow the steps in order, run every verification command, and confirm the
> expected result before moving on. If a "STOP condition" occurs, stop and
> report — do not improvise. You have zero prior context; everything you need
> is in this file.

**Goal:** Change the **UI sans font** used across the application chrome
(navigation rail, tree, composer, buttons, chips, task lists, inline activity,
etc.) from **Inter** to **Hanken Grotesk** — a warm humanist grotesque chosen to
match the app's warm-paper + Newsreader-serif editorial aesthetic.

**Do NOT change the reading/prose font or the mono font.** The plan document
body text uses the `--read` token (Newsreader serif) and code uses `--mono`
(JetBrains Mono). Those must look identical after this change. Only the sans UI
font (`--ui` / `--font-ui`) changes.

**Stamped against commit:** `cac03a3` (verify with `git rev-parse --short HEAD`).
If the exact lines quoted below have moved, re-locate them by the token/selector
name rather than by line number. If either file has been substantially
restructured so the quoted text no longer appears, STOP and report back.

**Tech stack:** Electron + React 18 + TypeScript, electron-vite, Vitest +
Testing Library. Styling is plain hand-written CSS plus Tailwind v4 (imported
*without* Preflight). Fonts are loaded from Google Fonts via a `@import` at the
top of `global.css`. Run all commands from the repo root
`E:\development\projects\planfold`.

---

## Why this matters

Inter is the app's neutral default sans. Hanken Grotesk is a warmer, humanist
grotesque that sits more harmoniously next to the Newsreader serif used for plan
prose and the warm `#FCFBF9` paper background, giving the UI a more deliberate,
editorial character without sacrificing small-size legibility (the UI renders
text as small as 10px, so legibility matters). The change is purely cosmetic and
low-risk: it touches only design tokens and the font-load URL, with no logic,
markup, or component changes.

The font choice (Hanken Grotesk) was selected by the project owner. If you want a
different family later, it is a one-line swap in the same two places this plan
edits.

## Current state — the single source of truth

The UI sans font is defined in **exactly two files**, kept in sync. No `.tsx`
file sets `font-family` inline (verified by searching the whole `src/` tree), so
these two files are the complete surface of the change.

### File 1 — `src/renderer/src/theme/global.css`

**Line 1** loads the fonts from Google Fonts. It currently is (one long line):

```css
@import url('https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400;6..72,500;6..72,600&family=Inter:wght@400;450;500;600&family=JetBrains+Mono:wght@400;500&display=swap');
```

**Line 7** defines the font tokens inside `:root`:

```css
  --ui:'Inter',system-ui,sans-serif; --read:'Newsreader',Georgia,serif; --mono:'JetBrains Mono',monospace;
```

Everything in the UI references `var(--ui)` (e.g. `.trow`, `.ctl`,
`.composer-text`, `.composer-send`, `.task`, `.opt`, `.brand` via `body`). The
`body` rule at line 10 sets `font-family:var(--ui)` as the app-wide default.
**You do not need to touch any of these consumers** — they all resolve through
the `--ui` token.

### File 2 — `src/renderer/src/theme/tailwind.css`

This file mirrors the same tokens for Tailwind v4 utilities (`@theme` block).
**Line 29** currently is:

```css
  --font-ui: 'Inter', system-ui, sans-serif;
```

The header comment in this file states the contract you must honor:
> "global.css remains the visual source of truth for tokens; the @theme block
> mirrors those same values for Tailwind utilities."

So both files must end up naming the same font family. Leaving them out of sync
is a bug.

### Why the `@import` URL changes too

The `@import` on line 1 of `global.css` is the *only* place the font files are
fetched. If you change the `--ui` token to `'Hanken Grotesk'` but leave the
`@import` loading Inter, the browser will fall back to `system-ui` (Hanken
Grotesk will never load). Both must change together.

## Commands you will need

| Purpose   | Command                                   | Expected on success      |
|-----------|-------------------------------------------|--------------------------|
| Confirm SHA | `git rev-parse --short HEAD`            | prints `cac03a3`         |
| Typecheck | `npm run typecheck`                       | exit 0, no errors        |
| Tests     | `npm test`                                | all pass, exit 0         |
| Scope check | `git status --short`                    | only the 2 files below   |

(These are the exact scripts from `package.json`. `npm run dev` launches the
Electron app for a manual visual check but is **not** required to pass and may
not run headless — see "Manual visual check (optional)".)

## Scope

**In scope** — the only files you may modify:
- `src/renderer/src/theme/global.css` (line 1 `@import`, line 7 `--ui` token)
- `src/renderer/src/theme/tailwind.css` (line 29 `--font-ui` token)

**Out of scope** — do NOT touch, even though they look related:
- The `--read` (Newsreader) and `--mono` (JetBrains Mono) tokens in either file —
  the prose/reading font and code font must not change.
- The `Newsreader` and `JetBrains+Mono` segments of the `@import` URL — leave
  them exactly as they are; only the `Inter` segment is replaced.
- Any `.tsx`/component file — there is no markup or logic change.
- `docs/superpowers/specs/mockups/*.html` — these are static design mockups, not
  shipped app code. Leaving them on Inter is fine and intentional for this plan.
- `out/` and any `.tsbuildinfo` files — build artifacts; never hand-edit.

## Git workflow

- Branch: create `advisor/ui-sans-font-hanken-grotesk` off the current branch
  (the repo's recent history commits directly, but isolate this on a branch).
- Commit style is Conventional Commits (see `git log --oneline -5`, e.g.
  `feat(vault): migrate tree controls to Radix primitives`). Use a single commit:
  `feat(ui): switch app sans font from Inter to Hanken Grotesk`.
- Do NOT push or open a PR unless the operator instructs it.

## Steps

### Step 1: Replace the Inter segment of the Google Fonts `@import`

In `src/renderer/src/theme/global.css`, line 1, replace the `Inter` family
segment with `Hanken Grotesk`. Change **only** the `&family=Inter:...&` portion;
keep the `Newsreader` and `JetBrains+Mono` segments and the `&display=swap`
suffix byte-for-byte identical.

The line becomes:

```css
@import url('https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400;6..72,500;6..72,600&family=Hanken+Grotesk:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap');
```

Notes:
- The space in the family name is URL-encoded as `+` → `Hanken+Grotesk`.
- We request weights `400;500;600` (the UI CSS uses `font-weight` 400/500/600).
  The previous Inter request also listed `450`, which no CSS rule actually uses;
  dropping it is intentional and safe. Hanken Grotesk is a variable font, so
  these weights all render.

**Verify**: the file's first line now contains `Hanken+Grotesk` and no longer
contains `family=Inter`. Run:
`grep -n "Hanken+Grotesk" src/renderer/src/theme/global.css` → prints line 1.
`grep -n "family=Inter" src/renderer/src/theme/global.css` → no matches.

### Step 2: Update the `--ui` token in `global.css`

In the same file, line 7 (`:root` block), change the `--ui` token only. Leave
`--read` and `--mono` exactly as they are.

Before:
```css
  --ui:'Inter',system-ui,sans-serif; --read:'Newsreader',Georgia,serif; --mono:'JetBrains Mono',monospace;
```

After:
```css
  --ui:'Hanken Grotesk',system-ui,sans-serif; --read:'Newsreader',Georgia,serif; --mono:'JetBrains Mono',monospace;
```

**Verify**: `grep -n "Inter" src/renderer/src/theme/global.css` → no matches
(both the import segment from Step 1 and this token are now changed).

### Step 3: Update the mirrored `--font-ui` token in `tailwind.css`

In `src/renderer/src/theme/tailwind.css`, line 29, change `--font-ui` only.
Leave `--font-read` and `--font-mono` as they are.

Before:
```css
  --font-ui: 'Inter', system-ui, sans-serif;
```

After:
```css
  --font-ui: 'Hanken Grotesk', system-ui, sans-serif;
```

**Verify**: `grep -rn "Inter" src/renderer/src/theme/` → no matches in either
file.

### Step 4: Verify nothing else referenced Inter

Confirm there is no remaining `Inter` reference anywhere in shipped renderer
source (mockups under `docs/` are out of scope and may keep Inter).

**Verify**: `grep -rn "Inter" src/` → no matches.

## Test plan

This is a CSS-token-only change with no behavioral surface, so **no new tests are
required or appropriate** — there is nothing renderable-by-assertion to test, and
the repo has no existing CSS/visual-snapshot test to model one on. The guard is
that the existing suite and typecheck still pass (the change must not break the
build) plus the manual visual confirmation below.

- `npm test` → all existing tests pass (unchanged count).
- `npm run typecheck` → exit 0.

## Manual visual check (optional, recommended)

If you can run the app (`npm run dev`), confirm by eye:
- The navigation rail brand, tree rows, composer placeholder/buttons, chips, and
  task labels now render in Hanken Grotesk (rounder, warmer letterforms than
  Inter — check lowercase `a`, `g`, and the overall warmth).
- The plan **document body** (headings + paragraphs) is **unchanged** — still the
  Newsreader serif.
- Inline `code` and mono chips are **unchanged** — still JetBrains Mono.
- No flash of unstyled/fallback text on load (the `&display=swap` keeps the old
  behavior). If the UI renders in a plain system sans and never switches, the
  font failed to load — re-check the `@import` URL spelling in Step 1.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `grep -rn "Inter" src/` returns no matches.
- [ ] `grep -rn "Hanken Grotesk" src/renderer/src/theme/global.css` and
      `.../tailwind.css` each return a match (token present in both).
- [ ] `grep -n "Hanken+Grotesk" src/renderer/src/theme/global.css` matches line 1
      (font is actually loaded).
- [ ] `--read`/`--mono` (global.css) and `--font-read`/`--font-mono`
      (tailwind.css) are byte-for-byte unchanged from commit `cac03a3`
      (`git diff cac03a3 -- src/renderer/src/theme/` shows changes only on the
      `--ui` / `--font-ui` / `@import` lines).
- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` exits 0; existing test count unchanged.
- [ ] `git status --short` shows only `src/renderer/src/theme/global.css` and
      `src/renderer/src/theme/tailwind.css` modified (ignoring pre-existing
      unrelated changes already present in your working tree before you started).

## STOP conditions

Stop and report back (do not improvise) if:

- Line 1 of `global.css` or line 29 of `tailwind.css` does not match the
  "Before" excerpts above — the codebase has drifted since this plan was written.
- A `.tsx` or other file is found to set a hardcoded `font-family: ... Inter ...`
  (the search in recon found none, but if one exists, it is a new surface the
  plan didn't account for — report it rather than editing it blind).
- `npm test` or `npm run typecheck` fails after the change (a font-token swap
  must not affect either — a failure means something unexpected is wired to these
  tokens, or your edit introduced a syntax error in the CSS).
- The manual visual check shows the prose/reading font also changed — that means
  `--read` was touched by mistake; revert and re-do only the `--ui` lines.

## Maintenance notes

- **Single source of truth:** the UI sans font lives in two synced tokens
  (`--ui` in `global.css`, `--font-ui` in `tailwind.css`) plus the Google Fonts
  `@import` URL in `global.css`. Any future font swap must update all three; a
  reviewer should check they name the same family.
- **Network dependency:** fonts load from Google Fonts at runtime (this was
  already true for Inter; the change does not alter the offline-fallback story —
  the app falls back to `system-ui` if Google Fonts is unreachable). If the
  project later wants offline/self-hosted fonts, that is a separate, larger
  change (bundle `.woff2`, add `@font-face`, drop the `@import`).
- **Mockups intentionally diverge:** `docs/superpowers/specs/mockups/*.html`
  still reference Inter. That's expected — they're frozen design artifacts, not
  shipped code. If you want them to track the app, update them in a separate doc
  task.
- **What a reviewer should scrutinize:** that `--read` and `--mono` are untouched,
  and that the `@import` still loads Newsreader and JetBrains Mono unchanged.
