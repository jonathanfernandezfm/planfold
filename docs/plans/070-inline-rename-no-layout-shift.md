# Plan 070: Rename plans and folders inline without layout shift

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 0078a14..HEAD -- src/renderer/src/components/VaultTree.tsx src/renderer/src/components/VaultTree.test.tsx src/renderer/src/theme/global.css`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S-M
- **Risk**: LOW
- **Depends on**: none
- **Category**: dx (UX polish)
- **Planned at**: commit `0078a14`, 2026-06-25

## Why this matters

Today, renaming a tree node replaces whole chunks of the UI with a bare text
field:

- Renaming a **plan** removes the file icon, the "more" (⋯) button, and the
  status dot from the row — only the input remains, so the row visually jumps.
- Renaming a **folder** does an early `return` of a lone `<TextField>`,
  **hiding the entire folder subtree** (chevron, count, and all child plans
  and subfolders) for the duration of the edit.

Both behaviors cause visible layout shift and lose surrounding context the user
just clicked near. The goal is to edit the name **exactly where it sits**: keep
the row, the icon, the status dot, the "more" button, the chevron, the folder
count, and — critically — all children mounted; swap only the name text node
for an input. After this lands, entering rename mode changes nothing about the
tree except that the name becomes an editable field in the same position.

## Current state

All excerpts are from `src/renderer/src/components/VaultTree.tsx` at commit
`0078a14`. The whole file is 440 lines; the rename logic lives in
`renderRow` (plan rows) and `renderFolder` (folder rows).

### State + helpers (lines 111-165)

```tsx
const [renaming, setRenaming] = useState<Menu | null>(null)
const [renameText, setRenameText] = useState('')
// ...
const commitRename = (): void => {
  if (renaming && renameText.trim()) {
    if (renaming.kind === 'plan') onRename(renaming.path, renameText.trim())
    else onRenameFolder(renaming.folder, renameText.trim())
  }
  setRenaming(null)
}
const startRename = (target: Menu): void => {
  setRenaming(target)
  const text =
    target.kind === 'plan' ? target.title : (target.folder.split('/').pop() ?? target.folder)
  setRenameText(text)
}
```

`commitRename`, `startRename`, and the `renaming` / `renameText` state are
correct and stay as-is. Only how the input is *rendered* changes.

### Plan-row early return — THE BUG (lines 167-184)

`renderRow` begins with an early return that replaces the entire `.trow` with a
lone `TextField` (icon, more-button, status dot all dropped):

```tsx
const renderRow = (e: VaultEntry): JSX.Element => {
  if (renaming?.kind === 'plan' && renaming.path === e.path) {
    return (
      <div key={e.path} className="trow">
        <TextField
          className="rename-input"
          autoFocus
          value={renameText}
          onChange={(ev) => setRenameText(ev.target.value)}
          onBlur={commitRename}
          onKeyDown={(ev) => {
            if (ev.key === 'Enter') commitRename()
            if (ev.key === 'Escape') setRenaming(null)
          }}
        />
      </div>
    )
  }
```

The normal plan-row markup it should instead stay inside of (lines 204-244):

```tsx
return (
  <ContextMenu key={e.path}>
    <ContextMenuTrigger asChild>
      <div
        className={'trow' + (e.path === selectedPath ? ' on' : '')}
        draggable
        onDragStart={(ev) => ev.dataTransfer.setData('text/plain', e.path)}
        onContextMenu={(ev) => ev.stopPropagation()}
      >
        <Button
          type="button"
          variant="ghost"
          className="trow-main"
          onClick={() => onSelect(e.path)}
        >
          <Page className="row-icon" width={15} height={15} aria-hidden />
          <span className="name">{e.title}</span>
        </Button>
        <Button type="button" variant="ghost" size="icon" className="trow-more" ...>
          <MoreHoriz width={16} height={16} aria-hidden />
        </Button>
        <span className={'rstat ' + e.status} aria-label={e.status} />
      </div>
    </ContextMenuTrigger>
    <ContextMenuContent>
      <ContextMenuItem onSelect={() => startRename(target)}>Rename</ContextMenuItem>
      ...
```

### Folder-row early return — THE WORSE BUG (lines 313-328)

`renderFolder` early-returns a lone input, which means the `Collapsible`, the
chevron, the folder icon, the count, **and the entire `CollapsibleContent`
holding all children** are all unmounted while renaming:

```tsx
if (renaming?.kind === 'folder' && renaming.folder === node.path) {
  return (
    <TextField
      key={node.path}
      className="rename-input folder-rename"
      autoFocus
      value={renameText}
      onChange={(ev) => setRenameText(ev.target.value)}
      onBlur={commitRename}
      onKeyDown={(ev) => {
        if (ev.key === 'Enter') commitRename()
        if (ev.key === 'Escape') setRenaming(null)
      }}
    />
  )
}
```

The surrounding folder markup that must stay mounted (lines 330-377, abridged):

```tsx
return (
  <ContextMenu key={node.path}>
    <ContextMenuTrigger asChild>
      <div className="folder-group" onContextMenu={(ev) => ev.stopPropagation()}>
        <Collapsible open={!isCollapsed} onOpenChange={() => toggle(node.path)}>
          <div className="trow folder" onDragOver={allowDrop} onDrop={dropTo(node.path)}>
            <CollapsibleTrigger asChild>
              <Button type="button" variant="ghost" className="folder-toggle"
                aria-label={`Toggle ${node.name}`}>
                <span className={'chev' + (isCollapsed ? ' closed' : '')}>
                  <NavArrowRight width={14} height={14} aria-hidden />
                </span>
                <Folder className="row-icon folder-icon" width={15} height={15} aria-hidden />
                <span className="name">{node.name}</span>
              </Button>
            </CollapsibleTrigger>
            <span className="folder-count">{countEntries(node) || ''}</span>
          </div>
          {(hasContent || newSubfolder === node.path) && (
            <CollapsibleContent className="children">
              {node.entries.map(renderRow)}
              {node.children.map(renderFolder)}
              {newSubfolder === node.path && ( ...new subfolder TextField... )}
            </CollapsibleContent>
          )}
        </Collapsible>
      </div>
    </ContextMenuTrigger>
    <ContextMenuContent> ...Rename folder / New subfolder / Delete folder... </ContextMenuContent>
  </ContextMenu>
)
```

### CSS context

`src/renderer/src/theme/global.css`:

```css
/* line 163 */
.name {
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* line 659 */
.trow-main {
  display: flex; align-items: center; gap: 7px; flex: 1; min-width: 0;
  background: none; border: none; text-align: left; cursor: pointer;
  font-family: var(--ui); font-size: 13px; color: var(--ink); padding: 0;
}
/* line 712 — the current full-width rename input; KEEP for new-folder/subfolder inputs */
.rename-input {
  width: 100%; font-family: var(--ui); font-size: 13px; padding: 5px 8px;
  border: 1px solid var(--accent); border-radius: 7px; background: var(--card);
}
/* line 133-146 — shared focus ring; .rename-input is listed there */
.rail-foot-btn:focus-visible, ..., .rename-input:focus-visible, .newfolder-input:focus-visible, ... {
  outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 8px;
}
```

`.folder-rename` (referenced at `VaultTree.tsx:317`) has **no CSS rule anywhere**
— it is a dead class. (`git grep -n "folder-rename" -- src/` returns only that
one JSX line.)

### Key constraint: `Button` renders a native `<button>`

`src/renderer/src/ui/Button.tsx:33` renders `<Primitive.button>` (a native
`<button>`). **An `<input>` cannot validly nest inside a `<button>`** (invalid
HTML; browsers may drop focus or mis-fire clicks). Therefore the inline input
must *replace* the `Button` element during editing (reuse the same slot +
class), not sit inside it. This is why the fix swaps the whole `.trow-main` /
`.folder-toggle` element for a non-button container while renaming, keeping the
same className so the flexbox/typography styling is identical.

### Repo conventions to match

- This is renderer-only React + Tailwind-v4-on-the-way-in, but **`VaultTree`
  still uses the legacy `global.css` classes** (the Tailwind migration of the
  rail+tree is tracked separately as plan 066, status TODO — do NOT do that
  migration here). Match the existing class-based style in this file.
- UI primitives are imported from `@ui` (`Button`, `TextField`,
  `Collapsible*`, `ContextMenu*`). Reuse `TextField` for the inline input.
- Tests are co-located as `*.test.tsx` next to source, jsdom env, using
  `@testing-library/react` + `@testing-library/user-event`. See
  `src/renderer/src/components/VaultTree.test.tsx` for the pattern.
- Commit style: conventional prefixes (`feat:`, `fix:`, `style:`, …) — see
  `git log --oneline`. This change is `fix:` or `feat:` (UX behavior change).

## Commands you will need

| Purpose   | Command                                              | Expected on success            |
|-----------|------------------------------------------------------|--------------------------------|
| Typecheck | `npm run typecheck`                                  | exit 0, no errors              |
| Tests     | `npm test -- VaultTree`                              | all pass, incl. new tests      |
| Lint      | `npm run lint`                                       | exit 0                         |
| Build     | `npm run build`                                      | exit 0                         |

(Commands verified in recon against `package.json` scripts and `CLAUDE.md`.
This project uses **npm**, not pnpm. Run from repo root
`E:\development\projects\planfold`.)

## Scope

**In scope** (the only files you should modify):

- `src/renderer/src/components/VaultTree.tsx` — remove the two rename
  early-returns; render the input inline in place of the name.
- `src/renderer/src/components/VaultTree.test.tsx` — add tests for the new
  inline behavior.
- `src/renderer/src/theme/global.css` — add a `.rename-inline` rule; add
  `.rename-inline:focus-visible` to the shared focus-ring selector list;
  remove the now-unused `.folder-rename` (it has no rule — see Step 4 note).

**Out of scope** (do NOT touch, even though they look related):

- The new-folder and new-subfolder inputs (`VaultTree.tsx:357-371` and
  `412-425`). Those are *full-width* inputs that intentionally replace a row
  that does not exist yet. They keep `className="rename-input"` /
  `"newfolder-input"`. Leave them alone.
- `commitRename`, `startRename`, the `renaming`/`renameText` state, and all
  IPC/main-process rename logic (`src/main/vault.ts`, `src/shared/ipc.ts`,
  `App.tsx` handlers). The backend is correct; this plan is renderer-only.
- The Tailwind migration (plan 066). Keep `global.css` class-based styling.
- Any change to `Button.tsx` or `TextField.tsx`.

## Git workflow

- Create a worktree and branch for the plan (per project `CLAUDE.md`): branch
  `advisor/069-inline-rename-no-layout-shift`.
- Commit per logical step; conventional-commit message style, e.g.
  `fix(vault-tree): rename plans inline without layout shift`. (Match the tone
  of recent log entries like `fix(plan-format): handle CRLF…`.)
- Open a PR when green. Do NOT merge or push to `main`.

## Steps

### Step 1: Inline the plan-row rename

In `src/renderer/src/components/VaultTree.tsx`, inside `renderRow`:

1. **Delete** the entire early-return block (the `if (renaming?.kind === 'plan' && renaming.path === e.path) { return ( … ) }` shown in "Current state" → "Plan-row early return").
2. Immediately after `const target: Menu = …` (currently line 185), add:
   ```tsx
   const renamingThis = renaming?.kind === 'plan' && renaming.path === e.path
   ```
3. In the returned `.trow` `<div>` (the normal markup), make the row
   non-draggable while editing and guard drag-start:
   - change `draggable` → `draggable={!renamingThis}`
   - change `onDragStart={(ev) => ev.dataTransfer.setData('text/plain', e.path)}`
     → `onDragStart={(ev) => { if (!renamingThis) ev.dataTransfer.setData('text/plain', e.path) }}`
   (This prevents a text-selection drag inside the input from starting a row
   drag — a real edge case since the `.trow` is `draggable`.)
4. Replace the `<Button className="trow-main" …>` block with a conditional that
   swaps the **whole element** (button vs. div+input), reusing `.trow-main` so
   flex/typography is identical:

   ```tsx
   {renamingThis ? (
     <div className="trow-main">
       <Page className="row-icon" width={15} height={15} aria-hidden />
       <TextField
         className="rename-inline"
         autoFocus
         value={renameText}
         onChange={(ev) => setRenameText(ev.target.value)}
         onBlur={commitRename}
         onKeyDown={(ev) => {
           if (ev.key === 'Enter') commitRename()
           if (ev.key === 'Escape') setRenaming(null)
         }}
       />
     </div>
   ) : (
     <Button
       type="button"
       variant="ghost"
       className="trow-main"
       onClick={() => onSelect(e.path)}
     >
       <Page className="row-icon" width={15} height={15} aria-hidden />
       <span className="name">{e.title}</span>
     </Button>
   )}
   ```

   Keep the existing `ContextMenuTrigger asChild` wrapper, the `.trow-more`
   button, and the `.rstat` span **exactly as they are** — they must remain
   mounted during rename (that is the whole point).

**Verify**: `npm run typecheck` → exit 0, no errors.

### Step 2: Inline the folder-row rename (children stay mounted)

In the same file, inside `renderFolder`:

1. **Delete** the entire early-return block (the
   `if (renaming?.kind === 'folder' && renaming.folder === node.path) { return ( … ) }`
   shown in "Current state" → "Folder-row early return"). This is the change
   that stops children from disappearing.
2. Add a local flag near the other folder locals (e.g. right after
   `const folderMenuTarget: Menu = …`):
   ```tsx
   const renamingThis = renaming?.kind === 'folder' && renaming.folder === node.path
   ```
3. Replace the `<CollapsibleTrigger asChild><Button className="folder-toggle" …>…</Button></CollapsibleTrigger>`
   block with a conditional. When renaming, render a **non-button** container
   (so the input is not nested in a `<button>`, and so clicks in the input do
   not toggle the collapsible):

   ```tsx
   {renamingThis ? (
     <div className="folder-toggle">
       <span className={'chev' + (isCollapsed ? ' closed' : '')}>
         <NavArrowRight width={14} height={14} aria-hidden />
       </span>
       <Folder className="row-icon folder-icon" width={15} height={15} aria-hidden />
       <TextField
         className="rename-inline"
         autoFocus
         value={renameText}
         onChange={(ev) => setRenameText(ev.target.value)}
         onBlur={commitRename}
         onKeyDown={(ev) => {
           if (ev.key === 'Enter') commitRename()
           if (ev.key === 'Escape') setRenaming(null)
         }}
       />
     </div>
   ) : (
     <CollapsibleTrigger asChild>
       <Button
         type="button"
         variant="ghost"
         className="folder-toggle"
         aria-label={`Toggle ${node.name}`}
       >
         <span className={'chev' + (isCollapsed ? ' closed' : '')}>
           <NavArrowRight width={14} height={14} aria-hidden />
         </span>
         <Folder className="row-icon folder-icon" width={15} height={15} aria-hidden />
         <span className="name">{node.name}</span>
       </Button>
     </CollapsibleTrigger>
   )}
   ```

   Keep the surrounding `<Collapsible>`, the `.trow.folder` div, the
   `.folder-count` span, and the `<CollapsibleContent className="children">`
   (which renders `node.entries.map(renderRow)`, `node.children.map(renderFolder)`,
   and the new-subfolder input) **exactly as they are**. The children must stay
   mounted and visible during the rename.

Note: `.folder-toggle` CSS (`global.css:939`) is element-agnostic
(`display:flex; …`), so it styles the `<div>` identically to the `<Button>`.

**Verify**: `npm run typecheck` → exit 0, no errors.

### Step 3: Add the `.rename-inline` style

In `src/renderer/src/theme/global.css`:

1. Add a new rule immediately after the existing `.rename-input` rule (after
   line 720). The input must occupy the same flex slot as `.name` (`flex:1;
   min-width:0`), use a **transparent 1px border by default** so the box
   reserves space and there is zero layout shift on entering edit mode, then
   show the accent border + card background only while focused:

   ```css
   .rename-inline {
     flex: 1;
     min-width: 0;
     width: auto;
     padding: 0 4px;
     border: 1px solid transparent;
     border-radius: 5px;
     background: transparent;
     font-family: var(--ui);
     font-size: 13px;
     color: var(--ink);
   }
   .rename-inline:focus {
     border-color: var(--accent);
     background: var(--card);
   }
   ```

2. Add `.rename-inline:focus-visible` to the shared focus-ring selector list
   (the block at `global.css:133-146`) so it receives the same 2px accent
   outline as the other reset/inline controls. Insert `.rename-inline:focus-visible,`
   next to the existing `.rename-input:focus-visible,` entry.

**Verify**: `npm run build` → exit 0 (confirms CSS compiles).

### Step 4: Drop the dead `.folder-rename` class

`git grep -n "folder-rename" -- src/` currently returns one line:
`VaultTree.tsx:317` (inside the folder early-return you deleted in Step 2).
After Step 2 there should be **no** remaining reference. Confirm:

**Verify**: `git grep -n "folder-rename" -- src/` → no output (empty).

(There is no CSS rule for `.folder-rename`, so nothing to remove from
`global.css`. If this command prints anything, a reference was missed — find
and remove it before continuing.)

### Step 5: Tests for the inline behavior

In `src/renderer/src/components/VaultTree.test.tsx`, add tests modeled on the
existing context-menu tests (e.g. "deletes a folder via folder right-click"
and "opens a context menu on right-click and deletes"). Use the same
`fireEvent.contextMenu(<closest('.trow'|'.folder-group')>)` +
`fireEvent.click(screen.getByRole('menuitem', { name: … }))` pattern.

Add these cases inside the existing `describe('VaultTree', () => { … })` block:

1. **Plan rename keeps surrounding row chrome and commits.** Right-click the
   `Loose` plan row, click the `Rename` menu item. Assert:
   - the input is visible (`screen.getByDisplayValue('Loose')` or
     `screen.getByRole('textbox')`),
   - the row **still** has its status dot (`container.querySelector('.trow .rstat')`
     is present),
   - the row **still** has its "more" button
     (`screen.getByRole('button', { name: /Actions for Loose/ })` present),
   - fire `fireEvent.change(input, { target: { value: 'Loose Renamed' } })`
     then `fireEvent.keyDown(input, { key: 'Enter' })`, and assert
     `onRename` was called with `('/v/loose.md', 'Loose Renamed')`.
2. **Folder rename keeps children mounted and commits.** Use the
   `nestedEntries` + `folders={['Empty','Portal','Portal/API']}` setup already
   defined at the top of the test file. Right-click the `Portal` folder
   (`.folder-group`), click `Rename folder`. Assert:
   - the child plan `Auth` is **still in the document** while renaming
     (`expect(screen.getByText('Auth')).toBeInTheDocument()` — this is the
     regression guard for the "children disappear" bug),
   - the folder count is still visible
     (`screen.getByText('Portal').closest('.folder')?.querySelector('.folder-count')`
     has text),
   - `fireEvent.change` + `keyDown Enter` calls `onRenameFolder` with
     `('Portal', 'New Portal')`.
3. **Escape cancels the plan rename.** Enter plan-rename on `Loose`, then
   `fireEvent.keyDown(input, { key: 'Escape' })`. Assert the input is gone
   (`screen.queryByRole('textbox')` is null) and `onRename` was **not** called.

Note on Radix ContextMenu in jsdom: a plain (non-submenu) item like `Rename` /
`Rename folder` is clickable directly with `fireEvent.click` — follow the
existing `Delete` / `Delete folder` tests, which already do exactly this
without `userEvent.hover`.

**Verify**: `npm test -- VaultTree` → all tests pass, including the 3 new ones.

## Test plan

- New tests: the three cases above in `VaultTree.test.tsx`.
- Structural pattern to model: the existing
  "opens a context menu on right-click and deletes" and
  "deletes a folder via folder right-click" tests in the same file.
- Regression guard that must pass: the folder-rename test's
  `screen.getByText('Auth')` assertion — this fails against the *current* code
  (children unmount) and passes after the fix, so it locks the behavior.
- Verification: `npm test -- VaultTree` → all pass.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `npm run typecheck` exits 0
- [ ] `npm test` exits 0; 3 new tests in `VaultTree.test.tsx` pass
- [ ] `npm run lint` exits 0
- [ ] `npm run build` exits 0
- [ ] No rename early-return remains:
      `git grep -n "return.*TextField" -- src/renderer/src/components/VaultTree.tsx`
      → no output (the two `return (` blocks wrapping a lone `TextField` are gone)
- [ ] Dead class gone: `git grep -n "folder-rename" -- src/` → no output
- [ ] Inline class present: `git grep -n "rename-inline" -- src/` → matches in
      `VaultTree.tsx` (≥2) and `global.css` (≥1)
- [ ] No files outside the in-scope list are modified (`git status`)
- [ ] `docs/plans/README.md` status row for 070 updated

## STOP conditions

Stop and report back (do not improvise) if:

- The code at the locations in "Current state" doesn't match the excerpts
  (the codebase has drifted since this plan was written — re-run the drift
  check at the top).
- The `Button` primitive no longer renders a native `<button>` (check
  `src/renderer/src/ui/Button.tsx`), or `TextField` no longer renders an
  `<input>`. The whole "replace the element, don't nest" approach depends on
  this; if it changed, the invalid-nesting concern may no longer apply and the
  design should be revisited.
- The Radix `ContextMenu` in jsdom refuses to surface the `Rename` /
  `Rename folder` menuitem by role (the existing delete tests pass with this
  pattern, so this is unlikely — but if it fails, report rather than
  switching to a different test harness).
- A step's verification fails twice after a reasonable fix attempt.

## Maintenance notes

- **Interacts with plan 066** (rail + VaultTree Tailwind migration, TODO).
  When 066 migrates this surface, the `.rename-inline` rule should move to a
  utility/`@theme` style along with the rest; the conditional
  button-vs-div swap is structural and stays as JSX.
- **Interacts with plan 050** (streaming render perf / memoization, TODO).
  The two new `renamingThis` booleans are cheap locals, but if `renderRow` /
  `renderFolder` get memoized, ensure `renaming` and `renameText` are accounted
  for in the props/identity (otherwise rename edits won't re-render).
- A reviewer should eyeball that, during a folder rename, the chevron still
  toggles collapse on click in the non-editing case (Step 2 only swaps the
  trigger when `renamingThis`; the `Collapsible`/`toggle` wiring is untouched).
- Deferred out of this plan: making the new-folder / new-subfolder inputs
  inline too. They were intentionally left as full-width inputs (they create a
  row that doesn't exist yet, so there is no surrounding chrome to preserve).
  Revisit only if the folder-creation UX is later reconsidered.
