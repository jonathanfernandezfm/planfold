# Vault Tree View Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Written against commit:** `cac03a3` (run `git rev-parse --short HEAD` before starting; if it differs, re-read the files in "Current State" and reconcile line numbers / class names before editing — the plan assumes the JSX structure and CSS shown below.)

**Goal:** Make Planfold's plans tree (the `VaultTree` component in the left rail) look better and adopt the UX of a modern shadcn-style tree view — indent guide lines, folder/file icons, an animated expand/collapse chevron, and refined hover/selection states — **while keeping Planfold's existing warm "paper/ink" aesthetic** (cream `--paper`, indigo `--accent`, Inter/Newsreader fonts) and **without changing any existing tree behavior** (drag-to-move, right-click context menus, inline rename, new folder/subfolder, recursive counts, localStorage collapse persistence).

**Approach:** This is a presentational refresh, not a rewrite. The Radix-backed interaction layer (Collapsible + ContextMenu) landed in commit `b76f9b3` and stays as-is. We add the **iconoir** icon library (the user's chosen icon set), swap text glyphs (`▾`, `⋯`, `+`) for stroke icons, insert folder/file icons, and rework the tree CSS to add guide lines, indentation, a rotating chevron, and a smooth Radix collapse animation. Existing CSS class names, `aria-label`s, and DOM structure are preserved so the existing test suite keeps passing with only one intentional test edit (the "New folder" button label).

**Tech Stack:** Electron + React 18 + TypeScript, electron-vite, Vitest + Testing Library (jsdom), Tailwind v4 + a hand-written CSS theme in `src/renderer/src/theme/global.css`, Radix UI primitives, `iconoir-react` (new).

---

## Current State

### Files in scope

- `package.json` / `package-lock.json` — add `iconoir-react` (via `npm install`).
- `src/renderer/src/components/VaultTree.tsx` — render icons, restructure chevron span.
- `src/renderer/src/components/VaultTree.test.tsx` — one assertion update + new icon-presence assertions.
- `src/renderer/src/theme/global.css` — restyle the tree section.

### Files explicitly OUT of scope — do not touch

- `src/renderer/src/ui/**` (the `@ui` wrapper layer is fine as-is; do NOT create an icon wrapper there).
- `src/renderer/src/App.tsx` and `App.test.tsx` — the rail's "+ New plan" button lives here. It is **out of scope** except for the single, clearly-guarded optional step in Task 5. Do not restyle the rail, brand, or resizer.
- Any other component, `Composer`, `blocks/**`, IPC, or main-process code.
- Drag-and-drop logic, context-menu logic, rename logic, folder-tree building (`buildFolderTree`, `countEntries`), and localStorage persistence — leave the behavior untouched; only their surrounding markup/classes are styled.

### What the tree currently renders (read these before editing)

`src/renderer/src/components/VaultTree.tsx` (commit `cac03a3`) renders, per plan row (`renderRow`, the non-renaming branch, lines ~167–232):

```tsx
<ContextMenu key={e.path}>
  <ContextMenuTrigger asChild>
    <div className={'trow' + (e.path === selectedPath ? ' on' : '')} draggable ...>
      <Button type="button" variant="ghost" className="trow-main" onClick={() => onSelect(e.path)}>
        <span className="name">{e.title}</span>
        <span className={'rstat ' + e.status}>{e.status}</span>
      </Button>
      <Button type="button" variant="ghost" size="icon" className="trow-more"
        aria-label={`Actions for ${e.title}`} onClick={...dispatch contextmenu...}>
        ⋯
      </Button>
    </div>
  </ContextMenuTrigger>
  <ContextMenuContent>...</ContextMenuContent>
</ContextMenu>
```

Per folder (`renderFolder`, lines ~273–334), the relevant markup:

```tsx
<div className="trow folder" onDragOver={allowDrop} onDrop={dropTo(node.path)}>
  <CollapsibleTrigger asChild>
    <Button type="button" variant="ghost" className="folder-toggle" aria-label={`Toggle ${node.name}`}>
      <span className={'chev' + (isCollapsed ? ' closed' : '')}>▾</span>
      <span className="name">{node.name}</span>
    </Button>
  </CollapsibleTrigger>
  <span className="folder-count">{countEntries(node) || ''}</span>
</div>
<CollapsibleContent className="children"> ... {node.entries.map(renderRow)} {node.children.map(renderFolder)} ... </CollapsibleContent>
```

And the bottom new-folder control (lines ~345–362):

```tsx
{newFolder ? (
  <TextField className="rename-input" autoFocus placeholder="Folder name" ... />
) : (
  <Button type="button" variant="ghost" className="newfolder" onClick={() => setNewFolder(true)}>
    + New folder
  </Button>
)}
```

The current tree CSS lives in `src/renderer/src/theme/global.css`. The relevant existing rules (verify exact text before replacing):

- Lines 21–26: `.name`, `.rstat`, `.rstat.todo/.doing/.done`.
- Lines 105–114: `/* tree organize */` block — `.tree-root`, `.trow-main`, `.trow-more`, `.menu-sub-label`, `.rename-input`, `.newfolder`.
- Lines 153–168: `/* tree breathing room + collapse */` block — `.tree`, `.folder-toggle`, `.chev`, `.chev.closed`, `.folder-count`, `.trow`, `.trow:hover`, `.trow.on`, `.trow.folder`, `.children`.

### Theme tokens available (from `:root` in global.css, lines 3–8)

`--paper:#FCFBF9; --ink:#1E1B17; --ink-soft:#6B655C; --line:#EAE6DE; --card:#FFFFFF; --accent:#5B53E0; --accent-soft:#EEEDFB; --doing:#E9A23B; --done:#4CA06A; --todo:#9A948A; --ui:'Inter'…; --mono:'JetBrains Mono'…`. Use these tokens, never hard-coded hexes for the same colors.

### Verification commands (these are the gates for every task)

```bash
npm test -- src/renderer/src/components/VaultTree.test.tsx   # focused
npm test            # full suite
npm run typecheck   # tsc --noEmit for web + node
npm run build       # electron-vite build
npm run dev         # manual visual check (Task 5)
```

---

## Task 1: Add the iconoir icon library

**Files:** `package.json`, `package-lock.json` (both via `npm install`).

- [ ] **Step 1: Install iconoir-react**

Run:

```bash
npm install iconoir-react
```

Expected: `package.json` `dependencies` gains `iconoir-react` and `npm` exits 0. (At time of writing the current major is `7.x`; accept whatever stable version npm resolves.)

- [ ] **Step 2: Confirm the icon component names exist**

The plan uses these named exports from `iconoir-react`: `Folder`, `Page`, `NavArrowRight`, `MoreHoriz`, `Plus`. Verify they exist:

```bash
node -e "const i=require('iconoir-react'); ['Folder','Page','NavArrowRight','MoreHoriz','Plus'].forEach(n=>console.log(n, typeof i[n]))"
```

Expected: each prints `<name> function` (or `object` for forwardRef components — anything that is not `undefined` is fine).

**ESCAPE HATCH:** If any prints `undefined`, the icon was renamed in this version. Search the package for the closest match (`node -e "console.log(Object.keys(require('iconoir-react')).filter(k=>/Folder|Page|Nav|More|Plus/.test(k)))"`) and substitute the nearest equivalent (e.g. `EmptyPage` for `Page`, `NavArrowDown` used un-rotated for the chevron). Record the substitution in your task notes; do not invent a name.

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore(deps): add iconoir-react for tree icons"
```

---

## Task 2: Render icons in VaultTree (markup only)

**Files:** `src/renderer/src/components/VaultTree.tsx`.

Goal of this task: insert iconoir icons and restructure the chevron span. **Preserve every existing className, `aria-label`, prop, and handler.** Do not change any logic, state, or the context-menu/rename/drag code.

- [ ] **Step 1: Add the iconoir import**

At the top of `src/renderer/src/components/VaultTree.tsx`, directly below the existing `import { ... } from '@ui'` block, add:

```tsx
import { Folder, Page, NavArrowRight, MoreHoriz, Plus } from 'iconoir-react'
```

- [ ] **Step 2: Add a file icon to plan rows**

In `renderRow`, inside the `trow-main` Button, add a `Page` icon as the first child, before `<span className="name">`:

```tsx
<Button type="button" variant="ghost" className="trow-main" onClick={() => onSelect(e.path)}>
  <Page className="row-icon" width={15} height={15} aria-hidden />
  <span className="name">{e.title}</span>
  <span className={'rstat ' + e.status}>{e.status}</span>
</Button>
```

- [ ] **Step 3: Replace the `⋯` glyph with a MoreHoriz icon**

In the same row, replace the `⋯` text content of the `trow-more` Button with the icon (keep the Button, its `className="trow-more"`, `aria-label`, and `onClick` exactly as they are):

```tsx
<Button
  type="button"
  variant="ghost"
  size="icon"
  className="trow-more"
  aria-label={`Actions for ${e.title}`}
  onClick={(ev) => {
    /* keep existing dispatch-contextmenu body unchanged */
  }}
>
  <MoreHoriz width={16} height={16} aria-hidden />
</Button>
```

- [ ] **Step 4: Replace the folder chevron glyph and add a folder icon**

In `renderFolder`, inside the `folder-toggle` Button, replace the `▾` chevron span and add a `Folder` icon. Keep the `'chev' + (isCollapsed ? ' closed' : '')` className logic — only the span's _content_ changes from text to an icon:

```tsx
<Button type="button" variant="ghost" className="folder-toggle" aria-label={`Toggle ${node.name}`}>
  <span className={'chev' + (isCollapsed ? ' closed' : '')}>
    <NavArrowRight width={14} height={14} aria-hidden />
  </span>
  <Folder className="row-icon folder-icon" width={15} height={15} aria-hidden />
  <span className="name">{node.name}</span>
</Button>
```

> Note: `NavArrowRight` points right by default. The CSS in Task 3 rotates it 90° when the folder is **open** (expanded) so it points down, and leaves it at 0° (pointing right) when `.closed`. This keeps the existing `isCollapsed ? ' closed'` logic correct.

- [ ] **Step 5: Add a Plus icon to the New folder button**

Replace the `+ New folder` Button's text. Add an `aria-label` so the accessible name is stable, and prepend a `Plus` icon:

```tsx
<Button
  type="button"
  variant="ghost"
  className="newfolder"
  aria-label="New folder"
  onClick={() => setNewFolder(true)}
>
  <Plus width={14} height={14} aria-hidden />
  New folder
</Button>
```

(The visible text drops the literal `+`; the `Plus` icon replaces it. Task 4 updates the one test that queried `'+ New folder'`.)

- [ ] **Step 6: Typecheck**

```bash
npm run typecheck
```

Expected: PASS. (`iconoir-react` ships its own types; the icons accept `width`/`height`/`className`/`aria-hidden` as standard SVG props.)

---

## Task 3: Restyle the tree CSS (warm palette, guide lines, animation)

**Files:** `src/renderer/src/theme/global.css`.

All edits are in the two tree CSS blocks (around lines 105–114 and 153–168) plus a couple of new rules. Keep using the `--*` theme tokens. **Do not** introduce shadcn's neutral grays — match the warm palette already in `:root`.

- [ ] **Step 1: Replace the `/* tree organize */` block**

Find the block starting at `/* tree organize */` (around line 105). Replace from `.tree-root { ... }` through `.newfolder { ... }` (i.e. the `.tree-root`, `.trow-main`, `.trow-more`, `.menu-sub-label`, `.rename-input`, `.newfolder` rules) with:

```css
/* tree organize */
.tree-root {
  min-height: 6px;
}
.trow-main {
  display: flex;
  align-items: center;
  gap: 7px;
  flex: 1;
  min-width: 0;
  background: none;
  border: none;
  text-align: left;
  cursor: pointer;
  font-family: var(--ui);
  font-size: 13px;
  color: var(--ink);
  padding: 0;
}
.row-icon {
  flex: 0 0 auto;
  color: var(--ink-soft);
  opacity: 0.85;
}
.folder-icon {
  color: var(--accent);
  opacity: 0.9;
}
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
.trow:hover .trow-more {
  opacity: 1;
}
.menu-sub-label {
  display: block;
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--ink-soft);
  padding: 2px 9px;
}
.rename-input {
  width: 100%;
  font-family: var(--ui);
  font-size: 13px;
  padding: 5px 8px;
  border: 1px solid var(--accent);
  border-radius: 7px;
  background: #fff;
}
.newfolder {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  margin: 10px 8px 0;
  padding: 5px 8px;
  font-size: 12px;
  color: var(--ink-soft);
  background: none;
  border: none;
  border-radius: 7px;
  transition:
    background 0.12s,
    color 0.12s;
}
.newfolder:hover {
  background: #f1eee8;
  color: var(--ink);
}
.newfolder svg {
  color: var(--ink-soft);
}
```

- [ ] **Step 2: Replace the `/* tree breathing room + collapse */` block**

Find the block starting at `/* tree breathing room + collapse */` (around line 153). Replace from `.tree { ... }` through `.children { ... }` (the `.tree`, `.tree > .folder-group`, `.children > .folder-group`, `.folder-toggle`, `.chev`, `.chev.closed`, `.folder-count`, `.trow`, `.trow:hover`, `.trow.on`, `.trow.folder`, `.children` rules) with:

```css
/* tree breathing room + collapse */
.tree {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 8px 0;
}
.tree > .folder-group {
  margin-top: 2px;
}
.children > .folder-group {
  margin-top: 1px;
}
.folder-toggle {
  display: flex;
  align-items: center;
  gap: 7px;
  flex: 1;
  min-width: 0;
  background: none;
  border: none;
  cursor: pointer;
  padding: 0;
  font: inherit;
  color: var(--ink);
  text-align: left;
}
.chev {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 14px;
  height: 14px;
  color: var(--ink-soft);
  transform: rotate(90deg);
  transition: transform 0.15s ease;
}
.chev.closed {
  transform: rotate(0deg);
}
.folder-count {
  font-family: var(--mono);
  font-size: 10.5px;
  color: #a8a299;
  padding-right: 4px;
}
.trow {
  position: relative;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px 8px;
  border-radius: 8px;
  font-size: 13px;
  color: var(--ink);
  background: none;
  border: none;
  width: 100%;
  text-align: left;
  cursor: pointer;
  font-family: var(--ui);
  transition: background 0.12s;
}
.trow:hover {
  background: #f1eee8;
}
.trow.on {
  background: var(--accent-soft);
  box-shadow: inset 2px 0 0 var(--accent);
}
.trow.on .name {
  color: var(--accent);
  font-weight: 500;
}
.trow.folder {
  font-weight: 600;
  cursor: default;
}

/* indentation + guide line for nested rows */
.children {
  position: relative;
  margin-left: 15px;
  padding-left: 9px;
  margin-top: 0;
  border-left: 1px solid var(--line);
  overflow: hidden;
}

/* smooth expand/collapse (Radix Collapsible) */
.children[data-state='open'] {
  animation: tree-expand 160ms ease-out;
}
.children[data-state='closed'] {
  animation: tree-collapse 140ms ease-out;
}
@keyframes tree-expand {
  from {
    height: 0;
    opacity: 0.4;
  }
  to {
    height: var(--radix-collapsible-content-height);
    opacity: 1;
  }
}
@keyframes tree-collapse {
  from {
    height: var(--radix-collapsible-content-height);
    opacity: 1;
  }
  to {
    height: 0;
    opacity: 0.4;
  }
}
@media (prefers-reduced-motion: reduce) {
  .chev,
  .trow,
  .trow-more {
    transition: none;
  }
  .children[data-state='open'],
  .children[data-state='closed'] {
    animation: none;
  }
}
```

> Notes for the executor:
>
> - The `--radix-collapsible-content-height` CSS var is provided automatically by Radix `CollapsibleContent` — do not set it yourself.
> - `box-shadow:inset 2px 0 0 var(--accent)` gives the selected row a subtle left accent bar in the warm palette (no neutral grays).
> - The unit tests render `VaultTree` without importing `global.css`, so these animations do **not** affect Radix's mount/unmount behavior in jsdom (Radix `Presence` sees no animation and removes content immediately). Do not "fix" the collapse test for animation — it should already pass.

- [ ] **Step 3: Optional polish — file icon tint by status**

If you want plan-row icons to echo their status color (nice-to-have, keep subtle), add after `.row-icon`:

```css
.trow:hover .row-icon {
  opacity: 1;
}
```

Skip if it doesn't improve the look. Do not add per-status icon colors that fight the existing `.rstat` dots.

---

## Task 4: Update tests

**Files:** `src/renderer/src/components/VaultTree.test.tsx`.

The existing suite (9 tests) must stay green. Two changes: fix the New-folder label query, and add light assertions that icons render.

- [ ] **Step 1: Update the New folder query**

In the `'creates a new folder'` test (around line 109–117), change:

```tsx
fireEvent.click(screen.getByRole('button', { name: '+ New folder' }))
```

to:

```tsx
fireEvent.click(screen.getByRole('button', { name: 'New folder' }))
```

- [ ] **Step 2: Add an icon-presence assertion**

Add this test inside the `describe('VaultTree', ...)` block:

```tsx
it('renders folder and file icons', () => {
  const { container } = render(<VaultTree {...base} />)
  // file icon on a plan row, folder icon on a folder row
  expect(container.querySelector('.trow-main .row-icon')).toBeInTheDocument()
  expect(container.querySelector('.folder-toggle .folder-icon')).toBeInTheDocument()
})
```

> Why query by class, not role: iconoir icons are decorative (`aria-hidden`), so they have no accessible role/name — class selectors are the correct, stable hook here.

- [ ] **Step 3: Run the focused suite**

```bash
npm test -- src/renderer/src/components/VaultTree.test.tsx
```

Expected: PASS — all prior tests plus the new one. If the collapse test (`'collapses and expands a folder'`) fails because content stays mounted, STOP: that means `global.css` is being loaded into the test environment and the animation is blocking Radix `Presence`. Report back rather than deleting the animation — the fix is to keep CSS out of the unit DOM, not to drop the feature.

---

## Task 5: Verify end-to-end (+ optional rail consistency)

**Files (optional step only):** `src/renderer/src/App.tsx`, `src/renderer/src/App.test.tsx`.

- [ ] **Step 1: Full verification suite**

```bash
npm test
npm run typecheck
npm run build
```

Expected: all PASS.

- [ ] **Step 2: Manual visual check**

```bash
npm run dev
```

Confirm in the left rail:

- Plan rows show a small file icon, the title, and the status pill; hovering reveals the `⋯` (MoreHoriz) actions icon.
- Folders show a rotating chevron (points down when open, right when collapsed) + a folder icon in the indigo accent; the chevron animates on toggle.
- Nested rows are indented with a faint vertical guide line down the left.
- The selected plan has the indigo `--accent-soft` background with a left accent bar; the title turns indigo.
- Expand/collapse animates smoothly (height slide), and collapse state still persists across app restart (localStorage).
- Right-click still opens the context menu; rename, move-to submenu, delete, new folder, and new subfolder all still work.
- Drag a plan onto a folder still moves it.
- Overall palette still reads as warm cream/ink/indigo — not shadcn neutral gray.

- [ ] **Step 3 (OPTIONAL, guarded): match the "+ New plan" rail button**

Only for visual consistency, and only if the tree result looks good. In `src/renderer/src/App.tsx`, the rail's new-plan button (around line 196) currently reads `+ New plan`. To match the tree's icon treatment:

```tsx
import { Plus } from 'iconoir-react'
// ...
;<Button type="button" variant="ghost" className="newplan" aria-label="New plan" onClick={newPlan}>
  <Plus width={14} height={14} aria-hidden />
  New plan
</Button>
```

If `App.test.tsx` queries the button by the name `'+ New plan'`, update that query to `'New plan'` (grep first: `rg "New plan" src/renderer/src/App.test.tsx`). **If this touches more than the button label and its one test assertion, STOP and leave it out** — it is not required by the goal.

- [ ] **Step 4: Commit**

```bash
git add src/renderer/src/components/VaultTree.tsx src/renderer/src/components/VaultTree.test.tsx src/renderer/src/theme/global.css
# include App.tsx/App.test.tsx only if you did the optional Step 3
git commit -m "feat(vault): redesign tree view with iconoir icons and guide lines"
```

---

## Self-Review

**Spec coverage:** The plan delivers the reference tree-view's UX hallmarks — folder/file icons, an animated rotating chevron, indent guide lines, and refined hover/selection — rendered in Planfold's existing warm palette (chosen option), using iconoir (chosen icon set). All existing behaviors (drag-move, context menu, rename, new folder/subfolder, recursive counts, localStorage collapse) are preserved because only markup wrappers and CSS change; no logic is touched.

**Behavioral safety:** Existing class names (`.trow`, `.trow-main`, `.trow-more`, `.folder-toggle`, `.chev`, `.chev.closed`, `.children`, `.name`, `.rstat`, `.folder-count`, `.folder-group`, `.folder`), `aria-label`s (`Toggle {name}`, `Actions for {title}`), and DOM structure are unchanged, so the test suite keeps passing with a single intentional label edit (New folder) plus one additive icon test.

**Aesthetic guardrails:** Every color uses an existing `--*` token or the established warm hovers (`#F1EEE8`); no neutral shadcn grays are introduced. The chevron-rotation direction is reconciled with the existing `isCollapsed ? ' closed'` logic.

**Risk register:** The one non-obvious risk — a CSS collapse animation interfering with Radix `Presence` in jsdom — is called out with an explicit STOP/escape hatch in Task 4 Step 3, and is expected not to fire because unit tests don't load `global.css`. The icon-name risk is handled by the verification + escape hatch in Task 1 Step 2.

**Placeholder scan:** No unresolved placeholders. Every step lists exact files, code, and a verification command.

## Execution Handoff

Plan complete and saved to `docs/superpowers/plans/2026-06-25-vault-tree-view-redesign.md`. Two execution options:

**1. Subagent-Driven (recommended)** — Dispatch a fresh subagent per task, review between tasks. Tasks are ordered: 1 (deps) → 2 (markup) → 3 (CSS) → 4 (tests) → 5 (verify). Tasks 2 and 3 can be done together but verify after each.

**2. Inline Execution** — Execute tasks in this session using executing-plans, with the full verification suite (Task 5) as the final checkpoint.

Which approach?
