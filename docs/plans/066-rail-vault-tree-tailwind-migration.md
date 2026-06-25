# Plan 066: Migrate the navigation surface (rail + VaultTree) from global CSS to Tailwind

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 634b5de..HEAD -- src/renderer/src/App.tsx src/renderer/src/components/VaultTree.tsx src/renderer/src/theme/global.css`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding.

## Status

- **Priority**: P3
- **Effort**: L
- **Risk**: MED (large surface; tests don't assert pixels — visual review required)
- **Depends on**: `061-single-source-of-truth-design-tokens.md` (tokens bridged). Plan 068 (icons) should land AFTER this to avoid double-editing the same JSX.
- **Category**: migration / refactor
- **Planned at**: commit `634b5de`, 2026-06-25

## Why this matters

The left navigation — the resizable rail (brand, New plan, tree, footer) and the
`VaultTree` (folders, plan rows, inline rename/new-folder inputs, drag handles) —
is the app's most-touched surface and its biggest god-component. It is styled
entirely by ~90 lines of global classnames in `global.css`. Several of those
classes (`newplan`, `rail-foot-btn`, `trow-main`, `trow-more`, `newfolder`,
`folder-toggle`) are applied to `<Button>` components where they **override** the
Button's cva variant via `all:unset` or specificity, so the variant system is not
actually in control. This plan converts the rail + tree chrome to Tailwind
utilities (same bridged tokens) and deletes the dead CSS, leaving only the small
residue that genuinely needs CSS (the `::before` status dots and the Radix
collapse/expand keyframes). This is the largest single migration in the UI batch
and is deliberately scoped to ONE navigation surface so it can land and be
reviewed independently of 065 (Composer) and 067 (Settings).

## Current state

> Re-confirm line numbers against `global.css`, `App.tsx`, `VaultTree.tsx`.

The two components and the CSS that styles them:

- `src/renderer/src/App.tsx:259-362` — the rail `<aside className="rail">`, `.brand`, `.theme-toggle`, `<Button className="newplan">`, `.rail-body`, `.rail-footer`, two `<Button className="rail-foot-btn">`, `.rail-resizer`, `.stage`, `.stage-scroll`, `.welcome`. (The empty state `.empty` is at `App.tsx:235-243`.)
- `src/renderer/src/components/VaultTree.tsx` — `<nav className="tree">`, `.tree-root`, `.folder-group`, `.trow` (+ `.on`, `.folder`), `<Button className="trow-main">`, `.row-icon`, `<Button className="trow-more">`, `.menu-sub-label`, `<TextField className="rename-input">`, `<Button className="newfolder">`, `<TextField className="newfolder-input">`, `.folder-toggle`, `.chev` (+ `.closed`), `.folder-count`, `.children`, `.name`, `.rstat`.
- `src/renderer/src/theme/global.css` — the rules are scattered across lines ~33-56, 98-102, 183-277, 284-285.

**Load-bearing excerpts (the ambiguous ones — convert exactly these ways):**

`.trow` and its selected state (`global.css:251-257`):

```css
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
  background: var(--hover-bg);
}
.trow.on {
  background: var(--accent-soft);
}
.trow.on .name {
  color: var(--accent);
  font-weight: 500;
}
```

Becomes (on the `<div>` / via `cn()`):

```
cn('relative flex w-full items-center gap-[7px] rounded-lg border-none bg-transparent px-2 py-1.5 text-left font-ui text-[13px] text-ink transition-colors duration-100 hover:bg-[var(--hover-bg)]',
   selected && 'bg-accent-soft')
```

and the `.name` span gets `cn('flex-1 truncate …', selected && 'font-medium text-accent')` (`truncate` = `overflow:hidden; text-overflow:ellipsis; white-space:nowrap`).

`.rail-foot-btn` override on `<Button>` (`global.css:43-47`) — `all:unset` strips the Button; after migration drop `all:unset` entirely and express the icon-button look on the ghost/icon Button:

```css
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
  background: var(--hover-bg);
  color: var(--ink);
}
```

Becomes `<Button variant="ghost" size="icon" className="h-[30px] w-[30px] rounded-lg text-ink-soft hover:bg-[var(--hover-bg)] hover:text-ink">` (drop `rail-foot-btn`). Plan 064's `.rail-foot-btn:focus-visible` rule becomes dead here and should be removed in this plan's CSS cleanup.

`.newplan` override on `<Button variant="ghost">` (`global.css:98-102`) — a dashed full-width row:

```css
.newplan {
  margin: 8px 6px 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border: 1px dashed var(--line);
  border-radius: 9px;
  color: var(--ink-soft);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  background: none;
  width: calc(100% - 12px);
  font-family: var(--ui);
}
.newplan:hover {
  background: #f1eee8;
  color: var(--ink);
  border-color: var(--ink-soft);
}
```

Becomes `<Button variant="ghost" className="mx-1.5 mt-2 flex w-[calc(100%-12px)] items-center gap-2 rounded-[9px] border-dashed border-line bg-transparent px-2.5 py-2 font-ui text-[12.5px] font-medium text-ink-soft hover:border-ink-soft hover:bg-[var(--hover-bg)] hover:text-ink">` (note: override the ghost variant's solid border with `border-dashed`; tailwind-merge keeps `border` from ghost and swaps line-style). The literal `#F1EEE8` in the original `:hover` is the same value as `var(--hover-bg)` — use `bg-[var(--hover-bg)]` (single source of truth; this also fixes a latent inconsistency noted in plan 001's maintenance note).

`.children` + Radix collapse animation (`global.css:260-277`) — **KEEP as CSS residue** (keyframes + `prefers-reduced-motion` are genuinely CSS; do not port to Tailwind):

```css
.children {
  position: relative;
  margin-left: 15px;
  padding-left: 9px;
  margin-top: 0;
  border-left: 1px solid var(--line);
  overflow: hidden;
}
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

You MAY move the layout part of `.children` to a `className` on `<CollapsibleContent>` (`relative ml-[15px] mt-0 border-l border-line pl-[9px] overflow-hidden`) and keep ONLY the three animation/keyframe rules + the reduced-motion block as residue. The reduced-motion selectors that reference `.chev`/`.trow`/`.trow-more` become no-ops once those classes are gone — simplify that block to just the `.children[data-state]` animation cancel.

`.rstat` + `::before` dots (`global.css:51-56`) — **KEEP as CSS residue** (shared by VaultTree, WorkspaceHeader, and the status menus; `::before` dot is pseudo-element decoration):

```css
.name {
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
} /* port to .name className: truncate + flex-1; then DELETE this rule */
.rstat {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  padding-right: 2px;
}
.rstat::before {
  content: '';
  width: 9px;
  height: 9px;
  border-radius: 50%;
}
.rstat.todo {
  color: var(--ink-soft);
}
.rstat.todo::before {
  background: var(--todo);
}
.rstat.doing {
  color: var(--rstat-doing-text);
}
.rstat.doing::before {
  background: var(--doing);
}
.rstat.done {
  color: var(--rstat-done-text);
}
.rstat.done::before {
  background: var(--done);
}
```

Keep `.rstat`/`.rstat::before`/`.rstat.<status>` rules (used in 3 places). Port `.name` to a `truncate flex-1` className and delete the `.name` CSS rule.

**Token mapping (bridged by Plan 061):** `var(--line)`→`border-line`; `var(--ink)`→`text-ink`; `var(--ink-soft)`→`text-ink-soft`; `var(--accent)`→`text-accent`/`bg-accent`; `var(--accent-soft)`→`bg-accent-soft`; `var(--card)`→`bg-card`; `var(--rail-bg)`→`bg-[var(--rail-bg)]`; `var(--paper)`→`bg-paper`; `var(--hover-bg)`→`bg-[var(--hover-bg)]`; `var(--ui)`→`font-ui`; `var(--mono)`→`font-mono`. Convert each remaining class's CSS values to utilities by direct analogy (`padding:6px 8px`→`px-2 py-1.5`; `border-radius:8px`→`rounded-lg`; etc.).

## Commands you will need

| Purpose   | Command                                                      | Expected on success      |
| --------- | ------------------------------------------------------------ | ------------------------ |
| Typecheck | `npm run typecheck`                                          | exit 0                   |
| Tests     | `npm test`                                                   | all pass                 |
| VaultTree | `npm test -- src/renderer/src/components/VaultTree.test.tsx` | pass (10)                |
| App       | `npm test -- src/renderer/src/App.test.tsx`                  | pass (5)                 |
| Build     | `npm run build`                                              | exit 0                   |
| Grep      | `rg -n "<classname>" src/`                                   | (per-step removal check) |

## Scope

**In scope**:

- `src/renderer/src/App.tsx` — port every rail/stage classname to utilities; drop the `rail-foot-btn`/`newplan` override classNames from the `<Button>`s (express them as utilities on the Button).
- `src/renderer/src/components/VaultTree.tsx` — port every tree classname to utilities (via `cn()`); drop the `trow-main`/`trow-more`/`folder-toggle`/`newfolder` override classNames from the `<Button>`s.
- `src/renderer/src/theme/global.css` — delete the ported rules; KEEP the residue (`.rstat` + `::before`/status dots; `.children` layout may be ported but the keyframes + reduced-motion stay).

**Out of scope** (do NOT touch):

- The status-menu / move-menu _behavior_ and `ContextMenu` markup in VaultTree.
- `.rstat` and the collapse/expand keyframes (kept as residue).
- WorkspaceHeader (`.topbar`/`.pill`/`.chip`), the plan blocks (`.fork`/`.task`/`.vblock`/`.prose`/`.doc`), and the streaming/activity surface (`.streaming`/`.typing-tail`/`.draftbar`/`.ia-*`) — these are **follow-up surfaces**: migrate them with the identical pattern in a later plan. Note this in the index.
- `src/renderer/src/ui/*`. Any color value. Any behavior.

## Git workflow

- Branch: `advisor/066-rail-tree-tailwind`
- Commit per logical unit. Conventional messages:
  - `refactor(rail): style app rail/stage with Tailwind utilities`
  - `refactor(tree): style VaultTree with Tailwind utilities`
  - `chore(theme): drop rail/tree global CSS (keep rstat dots + collapse keyframes)`
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Migrate the rail (`App.tsx`)

Port each rail/stage class to utilities on its element. The `<Button className="newplan">` and the two `<Button className="rail-foot-btn">` become utility-classed Buttons (drop the override className — see "Current state" for the exact target strings). The `.theme-toggle` raw `<button>` becomes a utility-classed `<button>` (keep it a raw button for now; Plan 068 swaps its glyph). `.rail-resizer`'s `::after` line + `:hover::after` accent: keep `.rail-resizer` as a **small CSS residue** (pseudo-element) OR inline via a child `<span>` — prefer keeping the 3-line `.rail-resizer` CSS rule as residue to avoid a DOM change.

**Verify**: `npm run typecheck` → exit 0. `npm test -- src/renderer/src/App.test.tsx` → PASS (5).

### Step 2: Migrate the tree (`VaultTree.tsx`)

Port each tree class to utilities. Use `cn()` (import from `@ui`) for conditional classes (`'trow' + ' on'` → `cn(base, selected && 'bg-accent-soft')`, etc.). For the `<Button className="trow-main">` / `<Button className="trow-more">` / `<Button className="folder-toggle">` / `<Button className="newfolder">`, drop the override className and express the look with utilities on the appropriate `variant`/`size` (see the `.trow` and `.newplan` worked examples; `.folder-toggle`/`.trow-main` are layout-only and become plain utility strings on `variant="ghost"`). The `<TextField className="rename-input">` / `<TextField className="newfolder-input">`: `TextField` already styles itself; pass the specifics (`rename-input`: `rounded-lg`; etc.) via `className` and delete the CSS rules.

**Verify**: `npm run typecheck` → exit 0. `npm test -- src/renderer/src/components/VaultTree.test.tsx` → PASS (10). Port any class-based test query to role/text.

### Step 3: Delete the ported CSS; keep the residue

For each class you ported, confirm removal then delete its rule from `global.css`. Run, for each classname, `rg -n "<class>" src/renderer/src/` and delete the rule only when the only remaining match is inside `global.css`. Concretely delete: `.app`, `.empty`, `.empty button` (if `rg "empty button"`/`.empty button` dead — the empty state uses `<Button>` now, so `.empty button` is dead; confirm), `.rail`, `.rail-body`, `.rail-footer`, `.rail-foot-btn` (+ `:hover`, `[data-state="open"]`), `.brand`, `.brand .dot`, `.newplan` (+ `:hover`), `.stage`, `.stage-scroll`, `.welcome`, `.theme-toggle` (+ `:hover`), `.tree`, `.tree-root`, `.folder-group` (+ nested), `.trow` (+ `:hover`/`.on`/`.on .name`/`.folder`), `.trow-main`, `.row-icon` (+ `:hover`/`.folder-icon`), `.trow-more` (+ `:hover`), `.menu-sub-label`, `.rename-input`, `.newfolder` (+ `:hover`/`svg`), `.newfolder-input`, `.folder-toggle`, `.chev` (+ `.closed`), `.folder-count`, `.name`.

KEEP: `.rstat`, `.rstat::before`, `.rstat.todo|doing|done`, `.rstat.<status>::before`; the `.children[data-state]` animation rules + `@keyframes tree-expand`/`tree-collapse` + the `prefers-reduced-motion` block (simplified to the `.children` animation cancel only). Also remove Plan 064's now-dead `.rail-foot-btn:focus-visible` (and `.trow-more:focus-visible` if the class is gone) from the focus rule; leave the Settings selectors there (Plan 067 owns those).

Also run `rg -n "\.box\b|box-done|box-doing" src/` — if `.box`/`.box-done`/`.box-doing` (`global.css:83-85`) have no references (the tasks use `<Checkbox>` now), delete them as dead CSS. Report what you find either way.

**Verify**:

- `npm run typecheck` → exit 0. `npm test` → all pass. `npm run build` → exit 0.
- `rg -n "\btrow\b|\bnewplan\b|\brail-foot-btn\b|\bfolder-toggle\b" src/renderer/src/` → no matches except residue-free `global.css` (should be none).

### Step 4: Visual confirmation (required)

`npm run dev` and verify the rail and tree look identical in both themes: brand + dot, New plan dashed row (+ hover), folder rows (chevron rotate, folder icon, count badge, hover bg), plan rows (page icon, name truncate, selected accent-soft + accent name, status dot, hover "more" button reveal), inline rename/new-folder inputs, drag-over (move) behavior, rail resize handle (line → accent on hover), footer Settings/Help buttons (+ keyboard focus ring from 064 still present on any unset buttons that remain), collapse/expand animation, reduced-motion. Resize the rail; collapse/expand folders.

**Verify**: no visible regression in light + dark; collapse animation + reduced-motion still work.

## Test plan

- Existing `VaultTree.test.tsx` (10) and `App.test.tsx` (5) stay green; port class-based queries to role/text without weakening assertions.
- No new test (styling migration).

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` exits 0.
- [ ] `npm run build` exits 0.
- [ ] No ported rail/tree classname remains in `App.tsx`/`VaultTree.tsx`: `rg -n "\btrow\b|\brail\b|\bnewplan\b|\brail-foot-btn\b|\bfolder-toggle\b|\btrow-more\b" src/renderer/src/App.tsx src/renderer/src/components/VaultTree.tsx` → no matches.
- [ ] `global.css` retains only the documented residue (`.rstat*`, `.children[data-state]` animation, keyframes, reduced-motion; optionally `.rail-resizer`).
- [ ] Plan 064's dead `.rail-foot-btn`/`.trow-more` focus selectors removed.
- [ ] Visual parity confirmed in light + dark (Step 4).
- [ ] `docs/plans/README.md` status row updated.

## STOP conditions

Stop and report back (do not improvise) if:

- Plan 061 is not merged (`@theme inline` bridge missing) — the Tailwind utilities referencing bridged tokens will not resolve correctly; do 061 first.
- A class is used in a file outside App.tsx/VaultTree.tsx (e.g. `.trow` leaked elsewhere) — do not delete its CSS; report and leave it for that surface's owner.
- The collapse/expand animation or drag-over visual breaks when `.children` layout is ported — revert that one rule to CSS residue (the keyframes must stay CSS regardless).
- A visual regression you cannot resolve appears — report; do not ship a broken nav.
- A test depends on a removed class in a way that can't be ported to a behavior assertion — report the assertion.

## Maintenance notes

- Residue left deliberately: `.rstat` status dots (shared with WorkspaceHeader/menus) and the Radix collapse keyframes. A future "purge global.css" plan can fold the dots into a `<StatusDot>` component and the keyframes into a `@theme` animation, but that is lower-value than this migration.
- Remaining surfaces to migrate with this same pattern: WorkspaceHeader (`.topbar`/`.pill`/`.chip`/`.crumb`), the plan blocks (`.fork`/`.task`/`.tstat`/`.vblock`/`.vt`/`.flow`/`.nbox`/`.arr`/`.prose`/`.doc`), and streaming/activity (`.streaming`/`.typing-tail`/`.cursor`/`.draftbar`/`.modelchip`/`.g`/`.ia-*`/`.inline-activity`). Each is a small follow-up plan; the token-mapping recipe here applies verbatim.
- Also opportunistically dead-CDSS: `.box`/`.box-done`/`.box-doing` (old hand-rolled checkbox, superseded by `<Checkbox>`).
- Reviewer: focus on selected-row accent, the "more" button reveal-on-hover, the collapse animation, and drag-over — those are the easy-to-break behaviors.
