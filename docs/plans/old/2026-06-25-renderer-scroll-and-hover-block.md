# Renderer Polish: Confine Scrolling to the Workspace + Block-Style Hover

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Two small, independent renderer refinements:

1. The window must no longer scroll as a whole. Only the workspace (the plan document area) scrolls; the navigation rail stays pinned in place.
2. The hover highlight on an editable prose section currently hugs the text with no breathing room. Add padding so the highlight reads as a deliberate hoverable block.

**Scope:** Both changes are pure CSS, confined to a single file: `src/renderer/src/theme/global.css`. **No `.tsx`, no component logic, no other CSS file is touched.** There is no JS/markup change required — the class names and DOM structure already exist.

**Stamped against commit:** `cac03a3` (verify with `git rev-parse --short HEAD`; if the lines quoted below have moved, re-locate them by selector name rather than line number, and if `global.css` has been substantially restructured, STOP and report back).

**Tech stack:** Electron + React 18 + TypeScript, electron-vite, Vitest + Testing Library, plain hand-written CSS in `src/renderer/src/theme/global.css` (this file uses classic CSS, not Tailwind utilities). Run commands from the repo root `E:\development\projects\planfold`.

---

## Background: how the current layout works

The app shell is defined in `src/renderer/src/App.tsx` and styled in `src/renderer/src/theme/global.css`. The relevant DOM (from `App.tsx`, do not change it):

```tsx
<div className="app">
  <aside className="rail" style={{ width: railWidth }}> … VaultTree … </aside>
  <div className="rail-resizer" … />
  <main className="stage">
    <div className="stage-scroll"> … PlanDocument / StreamingPlanView … </div>
    <Composer … />
  </main>
</div>
```

- `.app` is a flexbox row containing the rail (navigation), a resizer, and the stage (workspace).
- `.stage` is a flex **column**: a scroll area (`.stage-scroll`) above a pinned composer.
- `.stage-scroll` already declares `overflow:auto`, intending to be the only scroll region.

**The bug (issue 1):** `.app` is set to `min-height:100vh`, not a fixed height. With no height cap, the whole document grows past the viewport when a plan is long, so the **window** scrolls — dragging the rail and composer along with it. `.stage-scroll { overflow:auto }` never actually engages because its flex ancestry has no bounded height. The fix is to cap `.app` at the viewport height so the internal `overflow:auto` becomes the real (and only) scroll region.

**Issue 2:** Editable prose blocks are rendered by `src/renderer/src/components/blocks/ProseEditable.tsx` as `<div className="prose editable-inline" contentEditable>`. The hover rule `.editable-inline:hover { background: rgba(124,140,255,.05) }` paints a highlight that has `border-radius` but **no padding**, so the color stops exactly at the text box edges and looks cramped rather than block-like. (Non-editable `Prose` and the streaming view use `.prose` _without_ `.editable-inline`, so this change only affects the editable document — which is exactly the "section" the user hovers.)

---

## Task 1: Confine scrolling to the workspace (rail stays pinned)

**File:** `src/renderer/src/theme/global.css`

### Step 1.1 — Cap the app shell at viewport height

Find this rule (currently near line 12):

```css
.app {
  display: flex;
  min-height: 100vh;
}
```

Replace it with:

```css
.app {
  display: flex;
  height: 100vh;
  overflow: hidden;
}
```

- `height:100vh` (instead of `min-height`) caps the shell at exactly the viewport height. Electron renders in a fixed window, so `100vh` is correct and stable here.
- `overflow:hidden` guarantees the shell itself never produces a window scrollbar; any scrolling must happen inside a child that opts in.

### Step 1.2 — Let the rail scroll internally instead of pushing the page

Find this rule (currently near line 17):

```css
.rail {
  width: 256px;
  border-right: 1px solid var(--line);
  padding: 14px 10px;
  background: #faf8f4;
  flex: 0 0 auto;
}
```

Replace it with:

```css
.rail {
  width: 256px;
  border-right: 1px solid var(--line);
  padding: 14px 10px;
  background: #faf8f4;
  flex: 0 0 auto;
  overflow-y: auto;
}
```

**Why `overflow-y:auto` on the rail rather than nothing:** once `.app` is capped and clips overflow (Step 1.1), a long plan tree would otherwise be clipped and unreachable. `overflow-y:auto` means the rail scrolls **within itself** only when its content exceeds the height — the page never scrolls, and the rail scroll is fully independent of the workspace. In the common case (a short tree) the rail shows no scrollbar and appears completely static, which is the requested behavior. Do **not** use `overflow-y:scroll` (that would show a permanent track) or `overflow:hidden` (that would clip long trees).

**Do not change** `.stage`, `.stage-scroll`, `.composer-bar`, or `.draftbar`. They already declare the right behavior (`.stage` is a bounded flex column, `.stage-scroll` has `overflow:auto`, the composer/draft bars use `position:sticky; bottom:0`). Once `.app` is capped, these start working as designed — the document area scrolls and the composer stays pinned to the bottom of the stage.

### Verification for Task 1

- [ ] `npm run typecheck` passes (sanity check that nothing else broke; CSS isn't typechecked but this confirms the build still resolves).
- [ ] `npm run build` completes without error.
- [ ] Manual: `npm run dev`, open a vault, select (or generate) a plan long enough to overflow the window. Confirm:
  - Scrolling the plan area scrolls **only** the document — the rail (Planfold brand, "+ New plan", the tree) and the composer stay fixed.
  - There is **no** window-level scrollbar on the right edge of the whole app.
  - With a tree taller than the window, the rail shows its **own** scrollbar and scrolls independently; with a short tree the rail has no scrollbar.

---

## Task 2: Give the hover highlight block padding

**File:** `src/renderer/src/theme/global.css`

Find these two rules at the bottom of the file (currently near lines 170–173):

```css
/* inline editing: identical to .prose, only a faint hover + no focus outline */
.editable-inline {
  border-radius: 6px;
}
.editable-inline:hover {
  background: rgba(124, 140, 255, 0.05);
}
.editable-inline:focus,
.editable-inline:focus-visible {
  outline: none;
}
```

Replace the `.editable-inline` base rule (only that one line) so it reads:

```css
/* inline editing: identical to .prose, only a faint hover + no focus outline */
.editable-inline {
  border-radius: 8px;
  padding: 4px 12px;
  margin: 0 -12px;
  transition: background 0.12s ease;
}
.editable-inline:hover {
  background: rgba(124, 140, 255, 0.05);
}
.editable-inline:focus,
.editable-inline:focus-visible {
  outline: none;
}
```

What each addition does and why it is safe:

- `padding:4px 12px` — gives the highlight breathing room around the text on all sides, so it reads as a block rather than hugging the glyphs.
- `margin:0 -12px` — cancels the **horizontal** padding so the prose text stays visually aligned with the other blocks in the document (forks, task lists). The 12px highlight bleeds outward into the document's 28px side padding (`.doc { padding:46px 28px 120px }`), so it has room and won't clip. Net horizontal text position is unchanged.
- Vertical `4px` padding is intentionally left **uncompensated** (no negative vertical margin): it adds a tiny, even amount of space between blocks that improves the block appearance. It must stay small — do not raise it past ~6px or the document's vertical rhythm starts to look loose.
- `border-radius:8px` (up from 6px) — softer corners that suit the now-larger padded area.
- `transition:background .12s ease` — fades the highlight in/out instead of snapping, matching the easing already used elsewhere (e.g. `.rail-resizer`, `.composer-field`).

**Do not** add a `background` to the base `.editable-inline` rule — the resting state must remain transparent (identical to plain `.prose`); only `:hover` paints.

### Verification for Task 2

- [ ] `npm run typecheck` passes.
- [ ] Manual: `npm run dev`, open an editable plan, hover over a prose paragraph/heading. Confirm the highlight:
  - extends a little **beyond** the text on all four sides (a padded block), instead of stopping exactly at the text.
  - keeps the text left-aligned with the other document blocks (forks/tasks) — i.e. the text did not visibly shift right.
  - fades in/out smoothly rather than snapping.
  - Click into the block to edit: typing/editing still works and there is no focus outline (the `:focus` rule is unchanged).

---

## Out of scope — do not touch

- Any `.tsx` / component file (`App.tsx`, `ProseEditable.tsx`, `PlanDocument.tsx`, etc.). The required class names and DOM already exist; this is CSS-only.
- `.stage`, `.stage-scroll`, `.composer-bar`, `.draftbar` rules.
- The non-editable `.prose` rules and the streaming view styles.
- `out/renderer/assets/*.css` (build output — never edit by hand).

## Test plan

There are no unit tests for CSS in this repo (tests under `src/renderer/src/**/*.test.tsx` cover component behavior, not styling), so **do not add a test file**. Verification is the typecheck/build gates plus the manual visual checks listed under each task. If you want a regression guard, the existing `App.test.tsx` and `ProseEditable.test.tsx` should continue to pass unchanged — run `npm test` and confirm no test references `min-height`, the rail's overflow, or `.editable-inline` styling (none should; if one does, STOP and report).

## Maintenance note

- Future work that adds a second scroll container inside `.stage` (e.g. a split view) must keep the single-scroll invariant: the window itself should never scroll while `.app { height:100vh; overflow:hidden }` holds.
- If a future change makes `.editable-inline` not full-width (e.g. wrapping inline rather than block), revisit the `margin:0 -12px` compensation — it assumes the block spans the document content width.

## Done criteria (machine + visual)

- [ ] `git diff --name-only` shows **only** `src/renderer/src/theme/global.css` modified.
- [ ] `npm run typecheck` and `npm run build` both succeed.
- [ ] `npm test` passes with no test changes.
- [ ] The two manual visual checks above are confirmed.
