# Plan 102: Reserve scrollbar gutters so scrollable areas don't shift content

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**:
> `git diff --stat 1b22dc2..HEAD -- src/renderer/src/App.tsx src/renderer/src/components/settings/SettingsView.tsx src/renderer/src/components/InlineActivity.tsx`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P3
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: bug (layout) / dx
- **Planned at**: commit `1b22dc2`, 2026-06-26

## Why this matters

On Windows and Linux, Electron renders **classic** scrollbars — a vertical
scrollbar takes real horizontal space (~12–15px) the moment a container's
content overflows. Several of Planfold's scroll regions hold a horizontally
**centered** column (the plan document, the Settings content pane). When the
scrollbar appears, the available width shrinks and the centered column jumps
sideways; when it disappears (short plan, scrolled-away streaming) it jumps
back. The navigation rail and Settings nav shift their left-aligned content the
same way. This is visible jitter whenever content crosses the
"tall enough to scroll" threshold — e.g. while a plan streams in and grows past
the viewport, or when switching between a short and a long plan.

The fix is the CSS `scrollbar-gutter` property: reserve the gutter **always**,
so the content box is the same width whether or not the scrollbar is currently
shown. No more shift. On macOS (overlay scrollbars) the property is a no-op, so
this is safe cross-platform.

## Current state

The app uses **native** scrollbars — there is no custom `::-webkit-scrollbar`
or `scrollbar-width` styling anywhere (confirmed: a repo-wide search for
`scrollbar` finds only prose in `docs/`). So each scroll container's gutter
behavior is the browser default: the gutter is `auto` (only present while the
scrollbar is shown), which is exactly what causes the shift.

The scroll containers that hold/anchor visible content and therefore shift:

- `src/renderer/src/App.tsx`
  - **Line 586** — the workspace scroll region; **centered** content:
    ```tsx
    <div className="flex flex-1 flex-col items-center overflow-auto">
    ```
    Its child is the document column `<div className="w-full max-w-[720px]">`
    (line 596), centered by `items-center`. This is the most visible offender —
    it shifts every time a plan grows/shrinks past the viewport height.
  - **Line 477** — the navigation rail's scroll region; left-aligned content
    (brand, "New plan", the vault tree):
    ```tsx
    <div className="min-h-0 flex-1 overflow-y-auto">
    ```
- `src/renderer/src/components/settings/SettingsView.tsx`
  - **Line 163** — the Settings content pane; **centered** content:
    ```tsx
    <main className="flex-1 overflow-y-auto flex flex-col items-center">
    ```
    Its child is `<div className="max-w-[700px] px-14 pt-12 pb-[120px]">`
    (line 164).
  - **Line 128** — the Settings section nav; left-aligned content:
    ```tsx
    <nav
      className="flex shrink-0 grow-0 basis-[300px] flex-col overflow-y-auto border-r border-line bg-rail px-4 py-7"
      aria-label="Settings sections"
    >
    ```
- `src/renderer/src/components/InlineActivity.tsx`
  - **Line 51** — the collapsed "thinking" log, a vertically scrolling `<pre>`
    capped at 180px (secondary; see Step 5, which is **optional**):
    ```tsx
    <pre className="m-0 max-h-[180px] overflow-auto whitespace-pre-wrap rounded-lg border border-thinking-border bg-thinking-bg px-[9px] py-[6px] font-read text-[13.5px] italic leading-normal text-thinking">
    ```

### The two `scrollbar-gutter` values you will use, and why each

`scrollbar-gutter` reserves space for the scrollbar **regardless** of whether
the scrollbar is currently visible, so the content box width is constant → no
shift. Two forms:

- **`stable`** — reserves the gutter on the inline-end edge only (the right side
  in LTR). Correct for **left-aligned** content (the rail and the Settings nav):
  their content starts at the left and never moves; only the right edge gains a
  permanent, invisible-when-empty gutter.
- **`stable both-edges`** — reserves a gutter on **both** edges, which keeps a
  **centered** column at its true center (the two gutters cancel out
  symmetrically). Correct for the workspace and the Settings content pane, whose
  children are centered with `items-center`. (With plain `stable` those columns
  would sit permanently ~6px left of center — no *shift*, but visibly
  off-center; `both-edges` avoids both problems.)

### Tailwind syntax for these (important — read before editing)

Tailwind v4 has **no** named utility for `scrollbar-gutter`, so you use an
**arbitrary property** utility — `[property:value]` written directly in the
`className`. Tailwind requires **underscores instead of spaces** inside the
bracket; it converts them back to spaces at build time. So:

- `stable` → `[scrollbar-gutter:stable]`
- `stable both-edges` → `[scrollbar-gutter:stable_both-edges]`  ← underscore, **not** a space

Do **not** write a literal space inside the brackets (`[scrollbar-gutter:stable both-edges]`)
— that breaks the class. This is the project's mandated approach: styling stays
as Tailwind utilities in JSX, and arbitrary-property utilities for non-themeable
one-off CSS like this are explicitly allowed (see `docs/conventions/styling.md`
— it forbids new `global.css` selectors and raw color values, neither of which
applies here; `scrollbar-gutter` is geometry, not a theme token).

## Commands you will need

Run from the repo root `E:\development\projects\planfold` with **pnpm**.

| Purpose   | Command          | Expected on success            |
| --------- | ---------------- | ------------------------------ |
| Install   | `pnpm install`   | exit 0 (only if deps missing)  |
| Typecheck | `pnpm typecheck` | exit 0, no errors              |
| Build     | `pnpm build`     | exit 0, electron-vite build ok |
| Tests     | `pnpm test`      | all pass (currently 212+)      |
| Dev (manual) | `pnpm dev`    | app window opens               |

## Scope

**In scope** (the only files you should modify):

- `src/renderer/src/App.tsx` — add a `scrollbar-gutter` utility to two scroll
  containers (lines 586 and 477).
- `src/renderer/src/components/settings/SettingsView.tsx` — add it to two scroll
  containers (lines 163 and 128).
- `src/renderer/src/components/InlineActivity.tsx` — **optional** (Step 5), the
  thinking `<pre>` (line 51).

**Out of scope** (do NOT touch, even though they look related):

- `src/renderer/src/components/blocks/CodeBlock.tsx` (`overflow-x-auto`, line 26)
  — that's a **horizontal**-only scroller; its bottom scrollbar adds a few px of
  height, a far less noticeable effect, and reserving a bottom gutter inside a
  bordered code card would add visible dead space. Leave it.
- `src/renderer/src/theme/global.css` and `tailwind.css` — no CSS-file edits and
  no new tokens are needed. The whole fix is `className` additions in JSX.
- The outer shell containers that already use `overflow-hidden` (`App.tsx:470`,
  `:472`, `:474`; `SettingsView.tsx:126`) — they don't scroll, so they don't
  shift. Do not change their overflow.
- Any Radix dialog/dropdown/popover internal scroll (e.g.
  `KeyboardShortcutsDialog`) — transient overlays, not the user's concern here.
- Any logic, props, state, or DOM structure. This change adds **only** utility
  classes.

## Git workflow

Per this repo's `CLAUDE.md` ("When executing plan, create a worktree and a
branch ... Then create a PR in github"):

- Create a git worktree + branch, e.g. `advisor/102-scrollbar-gutter-no-layout-shift`.
- Commit style is conventional (see `git log --oneline`). Suggested message:
  `fix(renderer): reserve scrollbar gutters to stop scroll layout shift`
- Push the branch and open a PR (this repo's default for plan execution).

## Steps

### Step 1: Workspace scroll region — keep the centered document still

**File:** `src/renderer/src/App.tsx`, line 586.

Change:

```tsx
<div className="flex flex-1 flex-col items-center overflow-auto">
```

to:

```tsx
<div className="flex flex-1 flex-col items-center overflow-auto [scrollbar-gutter:stable_both-edges]">
```

`both-edges` because the child column (`max-w-[720px]`, line 596) is centered by
`items-center`.

**Verify**: `pnpm typecheck` → exit 0, no errors.

### Step 2: Navigation rail scroll region — keep the tree still

**File:** `src/renderer/src/App.tsx`, line 477.

Change:

```tsx
<div className="min-h-0 flex-1 overflow-y-auto">
```

to:

```tsx
<div className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
```

`stable` (single edge) because the rail content is left-aligned.

**Verify**: `pnpm typecheck` → exit 0, no errors.

### Step 3: Settings content pane — keep the centered settings still

**File:** `src/renderer/src/components/settings/SettingsView.tsx`, line 163.

Change:

```tsx
<main className="flex-1 overflow-y-auto flex flex-col items-center">
```

to:

```tsx
<main className="flex-1 overflow-y-auto flex flex-col items-center [scrollbar-gutter:stable_both-edges]">
```

`both-edges` because the child (`max-w-[700px]`, line 164) is centered.

**Verify**: `pnpm typecheck` → exit 0, no errors.

### Step 4: Settings section nav — keep the nav list still

**File:** `src/renderer/src/components/settings/SettingsView.tsx`, line 128.

Change the `className` on the `<nav>` from:

```tsx
className="flex shrink-0 grow-0 basis-[300px] flex-col overflow-y-auto border-r border-line bg-rail px-4 py-7"
```

to (append the utility at the end):

```tsx
className="flex shrink-0 grow-0 basis-[300px] flex-col overflow-y-auto border-r border-line bg-rail px-4 py-7 [scrollbar-gutter:stable]"
```

`stable` (single edge) because the nav items are left-aligned.

**Verify**: `pnpm typecheck` → exit 0, no errors.

### Step 5 (OPTIONAL): Inline activity "thinking" log

This is a small secondary scroller (a 180px-capped `<pre>`). Include it for
consistency if you like; skipping it does **not** fail this plan's done
criteria.

**File:** `src/renderer/src/components/InlineActivity.tsx`, line 51. Add
`[scrollbar-gutter:stable]` to the `<pre>`'s existing class list (it is
left-aligned text, so single-edge `stable`). Insert it right after
`overflow-auto`:

```tsx
className="m-0 max-h-[180px] overflow-auto [scrollbar-gutter:stable] whitespace-pre-wrap rounded-lg border border-thinking-border bg-thinking-bg px-[9px] py-[6px] font-read text-[13.5px] italic leading-normal text-thinking"
```

**Verify**: `pnpm typecheck` → exit 0, no errors.

### Step 6: Build + full test suite

**Verify**:

- `pnpm build` → exit 0 (confirms the new arbitrary utilities compile in the
  electron-vite Tailwind pipeline).
- `pnpm test` → all pass, **no test changes** (this is a styling-only change;
  see Test plan).

### Step 7: Manual visual confirmation

Run `pnpm dev` and confirm the jitter is gone:

1. Open a vault and select (or stream-generate) a plan **long enough to
   overflow** the workspace height. As it crosses the scroll threshold (and when
   you switch between a short plan and this long one), the centered document
   column must **not** jump left/right. Before this change it shifts by the
   scrollbar width; after, it stays put.
2. Make the vault tree tall enough to scroll (many plans/folders). The brand /
   "New plan" / tree must not shift horizontally when the rail's scrollbar
   appears.
3. Open Settings, pick a section with long content (e.g. one that overflows).
   The centered settings column must not jump when its scrollbar appears.
4. The reserved gutter is invisible when no scrollbar is needed — short content
   should look unchanged from before (you are reserving space that was already
   effectively there on overflow; on macOS overlay scrollbars it's a no-op).

If on macOS: the effect is subtle/absent because macOS uses overlay scrollbars
by default (they don't take space, so there was no shift to fix and
`scrollbar-gutter` does nothing). That is expected — this fix targets the
classic-scrollbar platforms (Windows/Linux, and macOS set to "Always show
scroll bars").

## Test plan

There are **no unit tests for styling** in this repo — the existing
`*.test.tsx` files assert component behavior, not CSS, and there is no DOM-layout
test harness. So **do not add a test file** and **do not modify any test**.

- Regression guard = the existing suite must still pass unchanged (`pnpm test`),
  plus `pnpm typecheck` and `pnpm build`. A className-only change must not alter
  any behavioral assertion; if a test fails, a class was put in the wrong place
  or a quote was dropped — re-check the edited lines.
- Functional verification is the manual visual check in Step 7.

## Done criteria

ALL must hold:

- [ ] `git diff --name-only` shows only `src/renderer/src/App.tsx`,
      `src/renderer/src/components/settings/SettingsView.tsx`, and (if Step 5
      done) `src/renderer/src/components/InlineActivity.tsx` modified — no other
      files.
- [ ] Each of the four required containers (App.tsx lines 586 & 477,
      SettingsView lines 163 & 128) now carries a `[scrollbar-gutter:…]` utility;
      the two **centered** ones use `stable_both-edges`, the two **left-aligned**
      ones use `stable`.
- [ ] `pnpm typecheck` exits 0.
- [ ] `pnpm build` exits 0.
- [ ] `pnpm test` exits 0 with **no test changes**.
- [ ] Manual check (Step 7) confirms the centered document and the rail no longer
      shift when their scrollbars appear/disappear.
- [ ] `docs/plans/README.md` status row for plan 102 updated to DONE (with PR #).

## STOP conditions

Stop and report back (do not improvise) if:

- The drift check shows any in-scope file changed since commit `1b22dc2` and the
  "Current state" excerpts no longer match — re-locate the containers by their
  `overflow-*` + `items-center` signature, but if the layout has been
  restructured (e.g. the scroll container moved, or custom `::-webkit-scrollbar`
  styling was added), STOP and report.
- You find the project has **added custom scrollbar styling** (a
  `::-webkit-scrollbar` rule or `scrollbar-width: thin`) since this was written —
  the gutter math may differ and this plan should be re-evaluated.
- `pnpm build` fails complaining about the arbitrary class — most likely a
  literal space was typed inside the brackets instead of an underscore. Fix the
  underscore; if it still fails, STOP and report.
- The manual check shows content still shifting after the change — STOP; the
  scrolling element may not be the one you edited (the gutter must go on the
  element that actually has `overflow:auto/scroll`, not a parent or child).

## Maintenance notes

For whoever owns this next:

- **Any new scroll container** (a new `overflow-auto`/`overflow-y-auto` region)
  should get the same treatment: `[scrollbar-gutter:stable_both-edges]` if it
  centers its content, `[scrollbar-gutter:stable]` if it's left-aligned. Consider
  this the house rule for scroll regions.
- If a future change introduces **custom thin scrollbars** (`scrollbar-width:
  thin` / `::-webkit-scrollbar`), the reserved gutter still works but its width
  changes — re-check that centered columns still look centered.
- Reviewer should scrutinize: that the utility landed on the **scrolling**
  element (the one with `overflow:auto`), and that `both-edges` vs `stable`
  matches centered-vs-left-aligned per container. Wrong pairing doesn't cause
  shift but makes a centered column sit slightly off-center.
- Deferred out of this plan: `CodeBlock.tsx`'s horizontal scroller (out of scope
  above) and any Radix overlay internal scroll. Revisit only if their scroll
  jitter is reported.
```
