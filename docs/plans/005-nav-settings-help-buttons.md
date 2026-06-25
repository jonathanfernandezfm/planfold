# Plan 005: Add Settings + Help icon buttons pinned to the bottom of the nav rail

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat deb0914..HEAD -- src/renderer/src/App.tsx src/renderer/src/theme/global.css`
> If either in-scope file changed since this plan was written, compare the
> "Current state" excerpts below against the live code before proceeding; on a
> material mismatch, treat it as a STOP condition.

## Status

- **Priority**: P3
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: feature (UI scaffolding)
- **Planned at**: commit `deb0914`, 2026-06-25

## What you are building (and what you are NOT)

Add **two icon-only buttons — Settings and Help — pinned to the bottom of the
left navigation rail**, side by side. They sit below the plan/folder tree and
stay fixed at the bottom of the rail even when the tree is long enough to
scroll.

**These buttons have NO behavior yet.** They are visual scaffolding only:

- The `onClick` handlers are intentionally omitted (or no-ops). Do **not** wire
  them to a settings panel, a help dialog, IPC, routing, or anything else.
- Do **not** add a settings store, a help modal, a `Dialog`, or any state.
- If you find yourself adding a feature behind either button, **STOP** — that is
  out of scope for this plan.

The deliverable is: two correctly-styled, accessible, inert icon buttons that
look like they belong in this app and stay pinned to the bottom of the rail.

## Current state

### File roles

| File                                        | Role                                                                                                                                                            |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/renderer/src/App.tsx`                  | Renders the rail (`<aside className="rail">`) containing the brand, the "New plan" button, and `<VaultTree>`. **In scope** — you add the footer markup here.    |
| `src/renderer/src/theme/global.css`         | All design tokens + hand-written CSS classes. **Unlayered** (this matters — see "Why styling lives here"). **In scope** — you add the footer + button CSS here. |
| `src/renderer/src/components/VaultTree.tsx` | The tree nav. Out of scope — do not touch. It already contains the proven icon-button pattern (`.trow-more`) you will mirror.                                   |
| `src/renderer/src/ui/Button.tsx`            | Shared `Button` (cva variants: `primary`/`ghost`/`danger`, sizes `sm`/`md`/`icon`). Out of scope — do not modify; you only _use_ it.                            |
| `src/renderer/src/theme/tailwind.css`       | Puts Tailwind utilities in `layer(utilities)`. Out of scope.                                                                                                    |

### Current rail markup — `src/renderer/src/App.tsx:191-213`

```tsx
  return (
    <div className="app">
      <aside className="rail" style={{ width: railWidth }}>
        <div className="brand">
          <span className="dot" /> Planfold
        </div>
        <Button type="button" variant="ghost" className="newplan" aria-label="New plan" onClick={newPlan}>
          <Plus width={14} height={14} aria-hidden />
          New plan
        </Button>
        <VaultTree
          entries={entries}
          folders={folders}
          selectedPath={selectedPath}
          onSelect={openPlan}
          onMove={onMove}
          onRename={onRename}
          onDelete={onDelete}
          onNewFolder={onNewFolder}
          onRenameFolder={onRenameFolder}
          onDeleteFolder={onDeleteFolder}
        />
      </aside>
      <div className="rail-resizer" role="separator" aria-orientation="vertical" onMouseDown={startResize} />
```

### Current rail CSS — `src/renderer/src/theme/global.css:17`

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

Note: today the **whole rail scrolls** (`overflow-y:auto` on `.rail`). To pin a
footer to the bottom while the tree still scrolls, you will move the scroll onto
a new inner wrapper and make `.rail` a flex column. This is the standard
flexbox "sticky footer in a scroll panel" technique.

### Current icon import — `src/renderer/src/App.tsx:9`

```tsx
import { Plus } from 'iconoir-react'
```

### The proven icon-button idiom to mirror — `src/renderer/src/theme/global.css:112-115`

`VaultTree`'s row "more" button is an icon-only ghost button styled entirely in
`global.css` with `all:unset`:

```css
.trow-more {
  all: unset;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0 4px;
  color: var(--ink-soft);
  opacity: 0;
  transition: opacity 0.12s;
  border-radius: 6px;
}
.trow-more:hover {
  color: var(--ink);
}
```

The hover-fill idiom used app-wide is `background:#F1EEE8; color:var(--ink);`
(see `.newfolder:hover` at `global.css:121`, `.ctl:hover` at `global.css:138`,
`.trow:hover` at `global.css:174`). Match it.

### Why styling lives in `global.css`, not Tailwind classes (read before editing)

This repo has a documented cascade-layer gotcha (see Plan 001): `global.css` is
**unlayered**, and Tailwind utilities are in `layer(utilities)`. **Unlayered CSS
always beats layered CSS regardless of specificity.** So an unlayered class like
`.rail-foot-btn { all:unset }` reliably wins over any `hover:bg-*` Tailwind
utility the `Button` component applies. That is exactly why `.trow-more` styles
its icon button in `global.css` instead of via Button variant classes. Do the
same here: drive the look from `global.css`. Do **not** try to style these
buttons with Tailwind utility classNames — they would lose the cascade.

### Available icons (confirmed present in `iconoir-react`)

`Settings` and `HelpCircle` are both valid exports of `iconoir-react` (verified
against `node_modules/iconoir-react/dist/index.d.ts`). Use those two. They
render the same way as the existing `Plus` / `Folder` / `Page` icons
(`width`/`height` props + `aria-hidden`).

## Commands you will need

This project uses **pnpm**. Run from the repo root `E:\development\projects\planfold`.

| Purpose   | Command          | Expected on success            |
| --------- | ---------------- | ------------------------------ |
| Typecheck | `pnpm typecheck` | exit 0, no errors              |
| Tests     | `pnpm test`      | all pass, same count as before |
| Build     | `pnpm build`     | completes, no errors           |
| Dev       | `pnpm dev`       | app opens, no console errors   |

## Scope

**In scope** (the only files you may modify):

- `src/renderer/src/App.tsx` — add the icon imports + the rail-footer markup and
  wrap the existing rail contents in a scroll wrapper.
- `src/renderer/src/theme/global.css` — add `.rail` flex changes, `.rail-body`,
  `.rail-footer`, `.rail-foot-btn` rules.
- `docs/plans/README.md` — update this plan's status row when done.

**Out of scope** (do NOT touch):

- `src/renderer/src/components/VaultTree.tsx`, `src/renderer/src/ui/Button.tsx`,
  `src/renderer/src/theme/tailwind.css`.
- Any handler logic, state, IPC, preload, or main-process code. No behavior.
- The resizer, composer, stage, or any layout outside the `.rail`.

## Git workflow

- Branch: `feat/nav-settings-help-buttons`
- Commit style: conventional commits (matches `git log`), e.g.
  `feat(nav): add settings and help icon buttons to rail footer`.
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1 — Import the two icons in `App.tsx`

Change the import at `src/renderer/src/App.tsx:9` from:

```tsx
import { Plus } from 'iconoir-react'
```

to:

```tsx
import { Plus, Settings, HelpCircle } from 'iconoir-react'
```

**Verify**: `pnpm typecheck` → exit 0 (confirms both names resolve as exports).
If either name is reported as missing, **STOP** (the installed iconoir version
may differ) and report back rather than guessing another name.

### Step 2 — Wrap the rail body and add the footer in `App.tsx`

Replace the `<aside className="rail" ...>…</aside>` block
(`src/renderer/src/App.tsx:193-213`) with the following. The change is:
(a) wrap the existing brand + New-plan button + `<VaultTree>` in a
`<div className="rail-body">`, and (b) add a `<div className="rail-footer">`
sibling after it. **Do not change any props passed to `VaultTree`.**

```tsx
<aside className="rail" style={{ width: railWidth }}>
  <div className="rail-body">
    <div className="brand">
      <span className="dot" /> Planfold
    </div>
    <Button
      type="button"
      variant="ghost"
      className="newplan"
      aria-label="New plan"
      onClick={newPlan}
    >
      <Plus width={14} height={14} aria-hidden />
      New plan
    </Button>
    <VaultTree
      entries={entries}
      folders={folders}
      selectedPath={selectedPath}
      onSelect={openPlan}
      onMove={onMove}
      onRename={onRename}
      onDelete={onDelete}
      onNewFolder={onNewFolder}
      onRenameFolder={onRenameFolder}
      onDeleteFolder={onDeleteFolder}
    />
  </div>
  <div className="rail-footer">
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="rail-foot-btn"
      aria-label="Settings"
      title="Settings"
    >
      <Settings width={16} height={16} aria-hidden />
    </Button>
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="rail-foot-btn"
      aria-label="Help"
      title="Help"
    >
      <HelpCircle width={16} height={16} aria-hidden />
    </Button>
  </div>
</aside>
```

Notes for the executor:

- **No `onClick`.** That is intentional — these buttons do nothing yet. A button
  with no `onClick` is valid and renders fine; do not add a placeholder handler,
  `alert`, `console.log`, or `disabled`. They should look active, just be inert.
- `aria-label` gives screen readers a name (the buttons have no text); `title`
  gives a native hover tooltip. Keep both.
- `variant="ghost" size="icon"` is passed for semantic consistency with the
  codebase, but the actual appearance is driven by `.rail-foot-btn` in Step 3
  (the unlayered class wins the cascade, exactly like `.trow-more`).

**Verify**: `pnpm typecheck` → exit 0.

### Step 3 — Add the footer + button CSS in `global.css`

**3a.** Change the `.rail` rule at `src/renderer/src/theme/global.css:17` from:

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

to (make it a flex column; the scroll moves to `.rail-body`):

```css
.rail {
  width: 256px;
  border-right: 1px solid var(--line);
  padding: 14px 10px;
  background: #faf8f4;
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
```

**3b.** Immediately after that `.rail` rule, add:

```css
.rail-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
.rail-footer {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 6px;
  padding: 8px 4px 2px;
  border-top: 1px solid var(--line);
}
.rail-foot-btn {
  all: unset;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  color: var(--ink-soft);
  transition:
    background 0.12s,
    color 0.12s;
}
.rail-foot-btn:hover {
  background: #f1eee8;
  color: var(--ink);
}
.rail-foot-btn svg {
  color: inherit;
}
```

Why each piece:

- `.rail` → flex column + `overflow:hidden` so the footer can be pinned and the
  body owns scrolling.
- `.rail-body { flex:1; min-height:0; overflow-y:auto }` — `min-height:0` is the
  required flexbox incantation that lets a flex child actually shrink and scroll
  instead of overflowing the rail. Without it, a long tree pushes the footer off
  the bottom.
- `.rail-footer { flex:0 0 auto }` pins it; the `border-top` separates it from
  the tree, matching the app's hairline-divider idiom (`var(--line)`).
- `.rail-foot-btn` mirrors `.trow-more` (`all:unset` + flex centering) and uses
  the app's standard `#F1EEE8` / `var(--ink)` hover. `svg { color:inherit }`
  makes the icon follow the button's text color on hover.

**Verify**: `pnpm typecheck` → exit 0 (CSS-only; confirms build chain healthy).

### Step 4 — Full verification

Run, in order:

```
pnpm typecheck
pnpm test
pnpm build
```

All three must succeed. `pnpm test` must report the **same number of passing
tests as before your change** (you added no tests and changed no behavior — see
Test plan for why).

## Test plan

**No new automated tests.** Rationale (matches this repo's convention — see
Plan 001's identical reasoning):

- The buttons have no behavior, so there is nothing functional to assert beyond
  "they render," and a render-only assertion for inert scaffolding adds noise
  without protecting behavior.
- The existing `App.test.tsx` mocks `VaultTree` and queries buttons by
  accessible name; your two new buttons (`Settings`, `Help`) have distinct names
  and will not collide with or break any existing query. Confirm this by running
  `pnpm test` — the suite must stay green with an unchanged count.

If you want a minimal guard (optional, not required), you may add to
`src/renderer/src/App.test.tsx` a single assertion inside an existing
`render(<App />)` test that both buttons exist:

```tsx
expect(await screen.findByRole('button', { name: 'Settings' })).toBeInTheDocument()
expect(screen.getByRole('button', { name: 'Help' })).toBeInTheDocument()
```

Only add this if it stays green; if the async timing fights the existing test,
drop it — it is not part of the done criteria.

**Manual verification (the real done criterion)** — run `pnpm dev`:

1. Two icon buttons (gear + help/question circle) appear at the **bottom of the
   left rail**, side by side, above nothing else, separated from the tree by a
   thin top border.
2. They stay **pinned to the bottom** of the rail: create/observe enough plans
   and folders that the tree overflows — the tree area scrolls while the two
   buttons remain fixed at the bottom. (If you can't easily fill the tree,
   temporarily shrink the window height to force overflow.)
3. Hovering either button fills it warm grey (`#F1EEE8`) and darkens the icon to
   `--ink`, with a smooth ~120ms transition — matching the tree rows.
4. Hovering shows the native tooltip ("Settings" / "Help").
5. Clicking does **nothing** (no error, no navigation, no console output) — this
   is correct.
6. Dragging the rail resizer still works and the footer stays full-width.

## Done criteria

Machine-checkable / observable. ALL must hold:

- [ ] `src/renderer/src/App.tsx` imports `Settings` and `HelpCircle` from `iconoir-react`.
- [ ] A `<div className="rail-footer">` with two `Button`s (`aria-label="Settings"` and `aria-label="Help"`, each `size="icon" className="rail-foot-btn"`, **no `onClick`**) renders inside `<aside className="rail">`, after a `<div className="rail-body">` that wraps the brand, New-plan button, and `<VaultTree>`.
- [ ] `global.css` contains `.rail-body`, `.rail-footer`, and `.rail-foot-btn` (+ `:hover`) rules, and `.rail` is now `display:flex; flex-direction:column; overflow:hidden;` (no `overflow-y:auto` on `.rail` itself).
- [ ] `pnpm typecheck` exits 0.
- [ ] `pnpm test` passes with the same test count as before (unless you added the optional 2-line guard, in which case +0 files, same suite green).
- [ ] `pnpm build` completes without errors.
- [ ] Manual check confirms: buttons pinned to rail bottom, tree scrolls independently, hover feedback works, clicks do nothing.
- [ ] Only `src/renderer/src/App.tsx`, `src/renderer/src/theme/global.css`, (optionally `App.test.tsx`), and `docs/plans/README.md` changed (`git status`).
- [ ] `docs/plans/README.md` status row for Plan 005 updated.

## STOP conditions

Stop and report back (do not improvise) if:

- `Settings` or `HelpCircle` is not a valid `iconoir-react` export in the
  installed version (Step 1 typecheck fails). Do not substitute a different icon
  without confirmation — report the available names instead.
- The `.rail` rule or the rail markup in `App.tsx` differs materially from the
  "Current state" excerpts (the file has drifted past commit `deb0914`), such
  that the wrap-in-`.rail-body` edit no longer applies cleanly.
- After wrapping, the footer does **not** pin to the bottom (e.g. it scrolls with
  the tree, or the tree stops scrolling). This usually means `min-height:0` was
  omitted on `.rail-body` or `overflow` was left on `.rail` — re-check Step 3
  before anything else; if still broken, STOP and report.
- A step's verification fails twice after a reasonable fix attempt.
- The work appears to require touching any file outside the in-scope list, or
  wiring real behavior to either button.

## Maintenance notes

- **When these buttons get real behavior** (a future plan): add `onClick`
  handlers to the two `Button`s in `App.tsx`. Settings will likely open a Radix
  `Dialog` (the repo already has `src/renderer/src/ui/Dialog.tsx`); Help may open
  a dialog or external link. Keep the `aria-label`/`title` in sync with whatever
  the buttons then do.
- **Tooltips**: this plan uses native `title` for the hover label. The repo has a
  Radix `Tooltip` (`src/renderer/src/ui/Tooltip.tsx`) but **no `TooltipProvider`
  is currently mounted**, so using it here would require adding a provider —
  deferred intentionally. If a `TooltipProvider` is later added at the app root,
  these two buttons are good candidates to upgrade from `title` to `Tooltip`.
- **The `#F1EEE8` hover value** is duplicated across `.rail-foot-btn:hover`,
  `.newfolder:hover`, `.ctl:hover`, `.trow:hover`. If it is ever tokenized (Plan
  002 introduces a `--hover-bg` token), update all of them together.
- **The flex restructure of `.rail`** is the load-bearing change: anything that
  later adds content directly under `<aside className="rail">` (outside
  `.rail-body`) will sit in the non-scrolling region. New scrollable rail content
  must go inside `.rail-body`.
- The cascade-layer rule (unlayered `global.css` beats Tailwind `layer(utilities)`)
  is why `.rail-foot-btn` is styled in CSS rather than via Button utilities — same
  root cause documented in Plan 001. Keep new rail-chrome styling in `global.css`.
