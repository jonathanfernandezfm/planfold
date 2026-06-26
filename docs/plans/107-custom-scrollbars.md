# Plan 107: Custom scrollbars (thin floating-pill, theme-aware)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**:
> `git diff --stat bf68fd0..HEAD -- src/renderer/src/theme/global.css docs/conventions/styling.md`
> If either in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding. In
> particular, if a `::-webkit-scrollbar` rule **already exists** in `global.css`,
> treat it as a STOP condition (someone else added custom scrollbars first).

## Status

- **Priority**: P3
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none (complements plan 102, which is DONE)
- **Category**: ux / styling
- **Planned at**: commit `bf68fd0`, 2026-06-26

## Why this matters

Planfold renders **native** scrollbars everywhere. On Windows/Linux (Electron =
Chromium) that means the OS classic scrollbar: a chunky ~17px grey bar with
arrow buttons that clashes with the app's warm, editorial, paper-toned
aesthetic (`--paper #fcfbf9`, Newsreader serif body, indigo accent). Plan 102
(DONE) reserved the scrollbar **gutter** so content stops shifting when the bar
appears — but it explicitly left the bar's **appearance** native, and even noted
in its maintenance section: *"If a future change introduces custom thin
scrollbars … re-check that centered columns still look centered."* This plan is
that change.

The goal is a single, app-wide custom scrollbar that:

- is **thin and unobtrusive** — a floating rounded "pill" thumb, no track chrome,
  no arrow buttons, so it reads as quiet paper-edge chrome rather than OS UI;
- is **theme-aware for free** — a translucent tint of `--ink`, which is near-black
  in light mode and near-white in dark mode, so the thumb is a soft dark pill on
  paper and a soft light pill on the dark surface automatically;
- **darkens on hover** so it's still discoverable and grabbable.

### Design decision (this is the `/frontend-design` call — implement it exactly)

Aesthetic direction: **refined minimal, not maximal.** Match the app's restraint.
The exact spec the executor must reproduce:

| Part | Value | Why |
| --- | --- | --- |
| Scrollbar width/height | `12px` | Slim but easy to grab; the visible pill is narrower (see below). |
| Track | `transparent` | No track chrome — the reserved gutter shows the surface beneath, keeping it calm. |
| Thumb color (rest) | `color-mix(in srgb, var(--ink) 22%, transparent)` | Translucent ink tint; auto-correct in dark mode. |
| Thumb color (hover) | `color-mix(in srgb, var(--ink) 38%, transparent)` | Darker/discoverable on hover. |
| Thumb color (active) | `color-mix(in srgb, var(--ink) 50%, transparent)` | Slight extra feedback while dragging. |
| Thumb shape | `border-radius: 999px` + `border: 3px solid transparent` + `background-clip: padding-box` | The 3px transparent border insets the pill to ~6px visible inside the 12px track — a floating capsule with breathing room, not a flush bar. |
| Buttons (arrows) | `display: none` | Remove the Win/Linux up/down arrow buttons. |
| Corner | `transparent` | Where vertical + horizontal bars meet (e.g. code blocks). |

This is intentionally **global** (every scroll container in the app), so popovers,
dialogs, the nav rail, the document, Settings, and code blocks all share one
consistent scrollbar.

## Current state

There is **no** scrollbar styling in the repo today — a repo-wide search for
`scrollbar` finds only (a) the `[scrollbar-gutter:…]` Tailwind utilities plan 102
added to four containers and (b) prose in `docs/`. Confirmed at `bf68fd0`:

- `src/renderer/src/theme/global.css` has **no** `::-webkit-scrollbar` rule. Its
  base reset is just `*{box-sizing}` and `body{…}` (lines 51–59), and the file is
  otherwise the documented fallback set (token defs, keyframes, `loading-dots`,
  `-webkit-app-region`, prose). The dark-theme token block is
  `html[data-theme='dark'] { … }` at lines 281–332.
- The `--ink` token is defined in **both** theme blocks:
  - `:root { --ink: #1e1b17; … }` (line 4) — near-black.
  - `html[data-theme='dark'] { --ink: #eae5dc; … }` (line 283) — near-white.
  This is the token the thumb tints; because it flips with the theme, the
  scrollbar is correct in both modes with **no `dark:` variant and no new token**.
- The four scroll containers that already reserve a gutter (plan 102) — these now
  get the custom *appearance* on top of the reserved *space*:
  - `src/renderer/src/App.tsx:477` (nav rail), `:587` (workspace document).
  - `src/renderer/src/components/settings/SettingsView.tsx:129` (section nav),
    `:164` (content pane).
- Other scroll containers that currently show a native bar and will pick up the
  custom one (no gutter change needed — appearance only):
  - `src/renderer/src/components/blocks/CodeBlock.tsx:26` (`overflow-x-auto`,
    horizontal) — plan 102 deliberately left its gutter native; this plan only
    restyles the bar, it does **not** add a gutter there.
  - `src/renderer/src/components/InlineActivity.tsx:51` (the 180px thinking log).
  - Any Radix dialog/dropdown/popover that scrolls (rendered in a portal at the
    document root — a global rule reaches them).

### Why this is CSS in `global.css`, not Tailwind utilities in JSX

The project convention (`docs/conventions/styling.md`) mandates Tailwind
utilities in JSX and forbids new component selectors in `global.css`, **with a
narrow fallback list for things Tailwind genuinely cannot express.** Custom
scrollbars fall squarely in that fallback list for two reasons:

1. **No utility exists.** Tailwind v4 ships no `::-webkit-scrollbar` utility or
   variant. You *could* hand-roll arbitrary variants like
   `[&::-webkit-scrollbar]:w-3`, but you would have to repeat them on every
   scroll container — **including elements the app does not render** (Radix
   portal internals, the browser's own overflow containers). That is impossible
   to do from JSX.
2. **It is base chrome, not a component.** Like the `body{…}` reset and the
   `-webkit-app-region` rules already in the fallback set, a single global
   scrollbar rule is app-wide chrome. One rule, one place, theme-aware via the
   existing token.

So this plan adds **one** rule block to `global.css` **and** records it as a new
bullet in the styling-convention fallback list (Step 2) so the next reviewer
knows it is sanctioned and does not "migrate it to utilities."

### Critical gotcha — do NOT add `scrollbar-width` / `scrollbar-color`

These are the *standard* (Firefox-origin) scrollbar properties. **In Chromium
121+ (Electron 31 ships Chromium ~126), setting `scrollbar-color` or
`scrollbar-width` makes the engine fall back to the standard thin scrollbar and
IGNORE all `::-webkit-scrollbar` pseudo-element rules.** That would silently
delete this entire design. This app is Chromium-only (Electron), so the
`::-webkit-scrollbar` pseudo-elements are authoritative and sufficient. Use them
**alone**. Do not add `scrollbar-width`/`scrollbar-color` "for Firefox
completeness" — there is no Firefox here, and it breaks the webkit path.

`color-mix()` is supported (Chromium 111+; Electron 31 ≫ that), so no fallback
color is required.

## Commands you will need

Run from the repo root `E:\development\projects\planfold` with **pnpm**.

| Purpose      | Command          | Expected on success            |
| ------------ | ---------------- | ------------------------------ |
| Install      | `pnpm install`   | exit 0 (only if deps missing)  |
| Typecheck    | `pnpm typecheck` | exit 0, no errors              |
| Build        | `pnpm build`     | exit 0, electron-vite build ok |
| Tests        | `pnpm test`      | all pass (212+)                |
| Dev (manual) | `pnpm dev`       | app window opens               |

## Scope

**In scope** (the only files you should modify):

- `src/renderer/src/theme/global.css` — add **one** `::-webkit-scrollbar` rule
  block in the base-layer area (right after the `body { … }` reset).
- `docs/conventions/styling.md` — add **one** bullet to the CSS fallback list
  documenting that this scrollbar rule is sanctioned (and the
  no-`scrollbar-color` caveat).

**Out of scope** (do NOT touch, even though they look related):

- `src/renderer/src/theme/tailwind.css` — **no new token mapping.** The thumb
  color is `color-mix` on the existing `--ink` var, consumed directly in CSS, so
  there is nothing to expose as a utility. Do not add a `--color-scrollbar-*`
  entry; do not invent a new token.
- The four plan-102 containers (`App.tsx:477`/`:587`,
  `SettingsView.tsx:129`/`:164`) — their `[scrollbar-gutter:…]` utilities stay
  exactly as-is. The reserved gutter now sizes to the new 12px scrollbar
  automatically; do not change them.
- `CodeBlock.tsx` — do **not** add a `scrollbar-gutter` there (plan 102's
  decision stands). This plan only changes the *appearance* of its existing
  horizontal bar, which the global rule does for free.
- Any JSX / TSX file, any logic, any test. This change is **one CSS rule + one
  doc bullet**. No `className` changes anywhere.

## Git workflow

Per this repo's `CLAUDE.md` ("When executing plan, create a worktree and a branch
… then open a PR"):

- Create a git worktree + branch `advisor/107-custom-scrollbars` under
  `.claude/worktrees/` (that dir is gitignored).
- Conventional commit, suggested:
  `feat(renderer): custom thin theme-aware scrollbars`
- Push the branch and open a PR with `gh` (this repo's default for plan
  execution).

## Steps

### Step 1: Add the scrollbar rule to `global.css`

**File:** `src/renderer/src/theme/global.css`.

Find the base reset (it currently ends at the `body { … }` block):

```css
* {
  box-sizing: border-box;
}
body {
  margin: 0;
  background: var(--paper);
  color: var(--ink);
  font-family: var(--ui);
}
```

**Immediately after** that `body { … }` block (and before the
`.theme-toggle:focus-visible` rule), insert this block **verbatim**:

```css
/* ── Custom scrollbar chrome (CSS fallback) ─────────────────────────────
   Tailwind has no ::-webkit-scrollbar utility, and these pseudo-elements
   must apply to EVERY scroll container app-wide — including Radix portals
   and code blocks the app does not render — so they live in the base layer,
   not JSX. Theme-aware via color-mix on --ink (near-black in light, near-
   white in dark), so no new token and no `dark:` variant is needed.
   DO NOT add `scrollbar-color`/`scrollbar-width`: in Chromium they DISABLE
   these ::-webkit rules. Electron is Chromium-only, so webkit is enough.
   See docs/conventions/styling.md → CSS fallback list. */
::-webkit-scrollbar {
  width: 12px;
  height: 12px;
}
::-webkit-scrollbar-track {
  background: transparent;
}
::-webkit-scrollbar-thumb {
  background-color: color-mix(in srgb, var(--ink) 22%, transparent);
  border: 3px solid transparent;
  border-radius: 999px;
  background-clip: padding-box;
}
::-webkit-scrollbar-thumb:hover {
  background-color: color-mix(in srgb, var(--ink) 38%, transparent);
}
::-webkit-scrollbar-thumb:active {
  background-color: color-mix(in srgb, var(--ink) 50%, transparent);
}
::-webkit-scrollbar-button {
  display: none;
}
::-webkit-scrollbar-corner {
  background: transparent;
}
```

Do not change anything else in the file. Do not touch the `--ink` token values,
the dark-theme block, or any existing rule.

**Verify**: `pnpm typecheck` → exit 0 (CSS isn't type-checked, but this confirms
you didn't accidentally break a TS/TSX file).

### Step 2: Record the fallback in the styling convention

**File:** `docs/conventions/styling.md`.

Find "The CSS fallback list (the only things allowed in `global.css`)" — the
bulleted list of allowed exceptions (it currently ends with the
"Rendered-markdown prose styling" bullet). Add this **new bullet** to that list,
matching the existing one-line-comment style of the others:

```markdown
- **Custom scrollbar chrome** — the global `::-webkit-scrollbar` rule (thin
  theme-aware thumb). Tailwind has no utility for these pseudo-elements and they
  must apply to scroll containers the app doesn't render (Radix portals, browser
  overflow). Theme-aware via `color-mix` on `--ink`; do **not** add
  `scrollbar-color`/`scrollbar-width` — in Chromium they disable the webkit rules.
```

Do not restructure the doc; add only this bullet.

**Verify**: re-read the edited list and confirm the new bullet is well-formed
markdown inside the existing list.

### Step 3: Build + full test suite

**Verify**:

- `pnpm build` → exit 0 (confirms the CSS compiles in the electron-vite
  pipeline; a malformed rule would fail here).
- `pnpm test` → all pass, **no test changes** (styling-only change).

### Step 4: Manual visual confirmation

Run `pnpm dev` and confirm, in a window **on Windows or Linux** (macOS uses
overlay scrollbars and shows almost nothing — see note):

1. Open a vault and select/stream a plan **long enough to overflow** the
   workspace. The vertical scrollbar is now a **thin rounded pill** floating with
   a small inset, a translucent dark tint on the paper — **not** the chunky grey
   OS bar, and with **no arrow buttons** at the ends.
2. Hover the thumb — it visibly **darkens**. Drag it — it darkens a touch more.
3. Make the **nav rail** tall enough to scroll (many plans/folders) — same pill.
4. Open **Settings** with a long section — same pill on the content pane and the
   section nav.
5. A **code block** wide enough to scroll horizontally shows the same thin pill on
   its bottom edge.
6. Toggle **dark mode** (theme toggle). The thumb flips to a **translucent light**
   pill on the dark surface — readable, not invisible, not a hard white bar. This
   is the `--ink` flip working; no separate dark rule should exist.
7. Confirm the centered document and Settings columns are **still centered** (the
   plan-102 gutter now sizes to 12px; `both-edges` keeps them symmetric).

If on **macOS**: macOS uses overlay scrollbars that don't reserve space and are
mostly hidden; `::-webkit-scrollbar` has limited/no effect there unless the OS is
set to "Always show scroll bars." That is expected — this design targets the
classic-scrollbar platforms (Windows/Linux). Do **not** "fix" the macOS no-op by
adding `scrollbar-color` (it would break Windows/Linux — see the gotcha).

## Test plan

There are **no unit tests for styling** in this repo (the `*.test.tsx` files
assert component behavior, not CSS, and there is no DOM-layout/visual harness).
So **do not add a test file** and **do not modify any test**.

- Regression guard = the existing suite still passes unchanged (`pnpm test`), plus
  `pnpm typecheck` and `pnpm build`. A CSS-only change must not alter any
  behavioral assertion; if a test fails, you edited the wrong file — re-check.
- Functional verification is the manual visual check in Step 4.

## Done criteria

ALL must hold:

- [ ] `git diff --name-only` shows **only** `src/renderer/src/theme/global.css`
      and `docs/conventions/styling.md` modified — no other files (no `.tsx`, no
      `tailwind.css`).
- [ ] `global.css` contains the `::-webkit-scrollbar` block from Step 1, placed
      right after the `body { … }` reset, using `color-mix(... var(--ink) ...)`
      for the thumb and **no** `scrollbar-color`/`scrollbar-width` anywhere.
- [ ] `styling.md` has the new fallback bullet from Step 2.
- [ ] `pnpm typecheck` exits 0.
- [ ] `pnpm build` exits 0.
- [ ] `pnpm test` exits 0 with **no test changes**.
- [ ] Manual check (Step 4) confirms: thin rounded pill, no arrow buttons, hover
      darkens, correct in **both** light and dark, centered columns still
      centered.
- [ ] `docs/plans/README.md` status row for plan 107 updated to DONE (with PR #).

## STOP conditions

Stop and report back (do not improvise) if:

- The drift check shows a `::-webkit-scrollbar` rule **already exists** in
  `global.css` (someone shipped custom scrollbars first) — reconcile, don't
  duplicate.
- `pnpm build` fails pointing at the new CSS — most likely a typo in the
  `color-mix(...)` syntax or an unclosed block. Fix the syntax; if it still fails,
  STOP and report.
- After the change the scrollbar still looks like the **native OS bar** (chunky,
  grey, with arrows) on Windows/Linux — most likely a stray
  `scrollbar-color`/`scrollbar-width` declaration elsewhere is overriding the
  webkit rules, or the rule landed outside the loaded stylesheet. STOP and report
  rather than piling on more CSS.
- In dark mode the thumb is **invisible** or a **hard opaque bar** — the `--ink`
  flip isn't being picked up (you hard-coded a color instead of `color-mix` on
  `var(--ink)`, or added a separate dark rule). Re-check Step 1; do not add a
  `html[data-theme='dark']` scrollbar override (the token flip handles it).
- The reserved gutter now looks **too wide or off-center** — the 12px width may
  not match what plan 102 assumed; report so the width can be tuned rather than
  touching the plan-102 utilities.

## Maintenance notes

For whoever owns this next:

- **One global rule owns all scrollbars.** Any new scroll container inherits this
  automatically — no per-element scrollbar styling needed. Pair it with plan
  102's house rule for the *gutter* (`[scrollbar-gutter:stable]` left-aligned /
  `stable_both-edges` centered) on new `overflow-*` regions.
- **Width and reserved gutter are coupled.** If you change
  `::-webkit-scrollbar { width }`, the plan-102 reserved gutter resizes to match;
  re-check that centered columns (`both-edges`) still look centered.
- **Never introduce `scrollbar-color`/`scrollbar-width`** anywhere in the app —
  in Chromium they disable this entire `::-webkit-scrollbar` design. This is the
  single most likely way someone accidentally reverts it.
- **Theming is via `--ink`.** If a future redesign wants a distinct scrollbar hue
  (e.g. accent-tinted), prefer adding a dedicated `--scrollbar-thumb` token to
  **both** theme blocks in `global.css` and referencing it here, rather than
  hard-coding a color (which would break dark mode).
- macOS overlay scrollbars are largely unaffected by design; revisit only if a
  macOS-specific scrollbar treatment is ever requested.
```
