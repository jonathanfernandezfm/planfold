# Plan 006: Change a plan's status from the navigation tree

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md` — unless a reviewer dispatched you and told you
> they maintain the index.
>
> **Drift check (run first)**:
> `git diff --stat deb0914..HEAD -- src/renderer/src/components/VaultTree.tsx src/renderer/src/components/VaultTree.test.tsx src/renderer/src/App.tsx`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts below against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: feature (direction)
- **Planned at**: commit `deb0914`, 2026-06-25

## Why this matters

Every plan has a status (`todo` / `doing` / `done`) shown as a colored badge on
its row in the left navigation tree, but there is no way to **change** that
status from the tree — the only way today is to hand-edit the `status:`
frontmatter line in the file. A planner app should let you flip a plan from
"todo" to "doing" to "done" in one click where you already see the badge. This
plan adds a **"Status" submenu** to the existing right-click context menu on
each plan row (alongside Rename / Move to / Delete), so status becomes a
first-class, discoverable action in the navigation panel.

## Current state

Relevant files (all in the renderer; no main-process / IPC changes needed):

- `src/renderer/src/components/VaultTree.tsx` — the navigation tree. Renders one
  row per plan via `renderRow`, each wrapped in a Radix `ContextMenu` with
  Rename / Move to / Delete items. Already renders the status badge.
- `src/renderer/src/App.tsx` — owns vault state and passes handler props
  (`onRename`, `onMove`, `onDelete`, …) into `<VaultTree>`. Each handler calls a
  `window.planfold.*` API then `refresh()`.
- `src/shared/plan-format/index.ts` — re-exports `parsePlan`, `serializePlan`,
  and the `withStatus` mutation. **`withStatus` already exists** — use it.
- `src/renderer/src/components/PlanDocument.tsx` — the precedent for this plan's
  approach: it edits plans entirely in the renderer with
  `serializePlan(withX(parsePlan(raw)))` then calls `onChange` (which writes the
  file). We mirror that for status.

### The status vocabulary (exactly three values)

From `src/renderer/src/theme/global.css:24-26`:

```css
.rstat.todo {
  color: #8f8a80;
}
.rstat.todo::before {
  background: var(--todo);
}
.rstat.doing {
  color: #9a6a12;
}
.rstat.doing::before {
  background: var(--doing);
}
.rstat.done {
  color: #3f7a57;
}
.rstat.done::before {
  background: var(--done);
}
```

These three — `todo`, `doing`, `done` — are the only statuses the app styles.
Do not invent others. (`createPlan` in `src/main/vault.ts:112` seeds new plans
with `status: doing`, and `parse.ts` defaults a missing status to `todo`.)

### The mutation already exists — `src/shared/plan-format/mutations.ts:30-32`

```ts
export function withStatus(doc: PlanDoc, status: string): PlanDoc {
  return { ...doc, meta: { ...doc.meta, status } }
}
```

Exported at `src/shared/plan-format/index.ts:4`:

```ts
export { withForkSelection, withTaskStatus, withStatus, withProseEdit } from './mutations'
```

### The exemplar pattern — `src/renderer/src/components/PlanDocument.tsx:27-32`

Every in-app edit in this codebase is "parse → mutate → serialize → onChange",
which writes the whole file back. Status change follows the identical pattern:

```ts
const toggleTask = (index, itemIndex, next) =>
  onChange(serializePlan(withTaskStatus(doc, index, itemIndex, next)))
```

> **Why renderer-side (and not a new IPC):** the app already re-serializes the
> entire plan on every fork/task/prose edit via `writePlan`, so doing the same
> for status is consistent existing behavior, not a new risk. It needs **no**
> changes to `src/shared/ipc.ts`, `src/preload/index.ts`, or `src/main/`. Do not
> add a `setStatus` IPC channel — reuse `readPlan` + `writePlan`.

### VaultTree row + context menu as they exist today — `VaultTree.tsx:140-235`

The plan-row context menu currently has Rename, a "Move to" submenu, a
separator, and Delete. `renderRow(e)` has `e.path`, `e.title`, `e.folder`, and
`e.status` in scope. Note the existing **double-handler + guard** pattern used
for "Move to" (both `onClick` and `onSelect` fire a guarded `movePlan`) — mirror
it for status so behavior matches across the menu:

```tsx
let moveHandled = false
const movePlan = (folder: string): void => {
  if (moveHandled) return
  moveHandled = true
  onMove(e.path, folder)
  window.setTimeout(() => {
    moveHandled = false
  }, 0)
}
```

The `Props` interface is at `VaultTree.tsx:20-31`; module-level constants like
`COLLAPSE_KEY` are at `VaultTree.tsx:42`.

The submenu primitives are already imported at `VaultTree.tsx:3-17`
(`ContextMenuSub`, `ContextMenuSubTrigger`, `ContextMenuSubPanel`,
`ContextMenuItem`). The `.rstat` span (an empty span with class `rstat todo` etc.
renders just the colored dot via its `::before`) can be reused to show a dot
next to each status label — no new CSS required.

## Commands you will need

This repo uses **npm** (lockfile is `package-lock.json`; ignore any "pnpm"
mention in `docs/plans/README.md`, which is stale). Run from the repo root
`E:\development\projects\planfold`.

| Purpose          | Command                 | Expected on success      |
| ---------------- | ----------------------- | ------------------------ |
| Typecheck        | `npm run typecheck`     | exit 0, no errors        |
| Tests (filtered) | `npm test -- VaultTree` | all pass, incl. new test |
| Tests (full)     | `npm test`              | all pass                 |
| Build            | `npm run build`         | exit 0                   |

## Scope

**In scope** (the only files you should modify):

- `src/renderer/src/components/VaultTree.tsx`
- `src/renderer/src/components/VaultTree.test.tsx`
- `src/renderer/src/App.tsx`

**Out of scope** (do NOT touch, even though they look related):

- `src/shared/ipc.ts`, `src/preload/index.ts`, `src/main/index.ts`,
  `src/main/vault.ts` — no new IPC or main-process code is needed. If you find
  yourself adding an IPC channel, STOP (see STOP conditions).
- `src/renderer/src/theme/global.css` — reuse the existing `.rstat` class; do not
  add new CSS.
- `src/shared/plan-format/*` — `withStatus` already does everything needed.
- `src/renderer/src/App.test.tsx` — `VaultTree` is mocked there and ignores the
  new prop, so it keeps passing untouched. Do not edit it.

## Git workflow

- Branch: `advisor/005-plan-status-from-tree`
- Commit style — conventional commits, matching `git log` (e.g.
  `feat(vault): set plan status from tree context menu`).
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Add the `onSetStatus` prop and a status-options constant to VaultTree

In `src/renderer/src/components/VaultTree.tsx`:

1. Add to the `Props` interface (after `onDelete`, around line 27):

   ```ts
   onSetStatus: (path: string, status: string) => void
   ```

2. Destructure it in the component body (the `const { ... } = props` line at
   `VaultTree.tsx:87`): add `onSetStatus`.

3. Add a module-level constant near `COLLAPSE_KEY` (around `VaultTree.tsx:42`):

   ```ts
   const STATUS_OPTIONS = [
     { value: 'todo', label: 'To do' },
     { value: 'doing', label: 'Doing' },
     { value: 'done', label: 'Done' }
   ] as const
   ```

**Verify**: `npm run typecheck` → fails with an error that `onSetStatus` is
missing where `<VaultTree .../>` is rendered in `App.tsx` (expected — Step 3
fixes it). This confirms the prop is now required. Proceed to Step 2.

### Step 2: Add the "Status" submenu to the plan-row context menu

Still in `VaultTree.tsx`, inside `renderRow`, add a guarded action alongside the
existing `movePlan` closure (around `VaultTree.tsx:159-167`):

```tsx
let statusHandled = false
const setStatusAction = (status: string): void => {
  if (statusHandled) return
  statusHandled = true
  onSetStatus(e.path, status)
  window.setTimeout(() => {
    statusHandled = false
  }, 0)
}
```

Then, in the returned `<ContextMenuContent>` for the plan row, insert a Status
submenu **between the "Move to" `<ContextMenuSub>` and the `<ContextMenuSeparator />`**
(i.e. after the closing `</ContextMenuSub>` near `VaultTree.tsx:227`):

```tsx
<ContextMenuSub>
  <ContextMenuSubTrigger>Status</ContextMenuSubTrigger>
  <ContextMenuSubPanel>
    {STATUS_OPTIONS.map((s) => (
      <ContextMenuItem
        key={s.value}
        onClick={() => setStatusAction(s.value)}
        onSelect={() => setStatusAction(s.value)}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className={'rstat ' + s.value} aria-hidden />
          {s.label}
          {e.status === s.value && (
            <span aria-hidden style={{ opacity: 0.6 }}>
              ✓
            </span>
          )}
        </span>
      </ContextMenuItem>
    ))}
  </ContextMenuSubPanel>
</ContextMenuSub>
```

Notes:

- The empty `<span className={'rstat ' + s.value} aria-hidden />` shows the
  status's colored dot (from the existing `.rstat::before` CSS).
- `aria-hidden` on the dot and the `✓` keeps each item's accessible name equal to
  its label text (`To do` / `Doing` / `Done`) so it is queryable in tests by
  name.

**Verify**: `npm run typecheck` → still only the App.tsx "missing prop" error
from Step 1, no new errors in `VaultTree.tsx`.

### Step 3: Wire the handler in App.tsx

In `src/renderer/src/App.tsx`:

1. Add the import (the file currently imports nothing from plan-format — add a
   new line near the top imports, e.g. after the `@shared/ipc` import on line 2):

   ```ts
   import { parsePlan, serializePlan, withStatus } from '@shared/plan-format'
   ```

2. Add the handler near the other plan handlers (after `onDelete`, around
   `App.tsx:149`):

   ```tsx
   const onSetStatus = async (path: string, status: string): Promise<void> => {
     const current = await window.planfold.readPlan(path)
     const next = serializePlan(withStatus(parsePlan(current), status))
     await window.planfold.writePlan(path, next)
     await refresh()
     if (selectedPath === path) setRaw(next)
   }
   ```

   (The `if (selectedPath === path) setRaw(next)` keeps the open document in sync,
   mirroring how `onRename` re-reads `raw` at `App.tsx:139`.)

3. Pass it into `<VaultTree>` (the props block at `App.tsx:201-212`): add
   `onSetStatus={onSetStatus}`.

**Verify**: `npm run typecheck` → exit 0, no errors.

### Step 4: Add a test for the status submenu

In `src/renderer/src/components/VaultTree.test.tsx`:

1. Add `onSetStatus: noop` to the `base` object (around `VaultTree.test.tsx:22-33`)
   so every existing `render(<VaultTree {...base} />)` still satisfies the now-
   required prop.

2. Add a new test, modeled exactly on the existing "moves a plan via the context
   menu submenu" test (`VaultTree.test.tsx:72-80`):

   ```tsx
   it('sets a plan status via the status submenu', async () => {
     const user = userEvent.setup()
     const onSetStatus = vi.fn()
     render(<VaultTree {...base} onSetStatus={onSetStatus} />)
     fireEvent.contextMenu(screen.getByText('Loose').closest('.trow')!)
     await user.hover(await screen.findByRole('menuitem', { name: 'Status' }))
     fireEvent.click(await screen.findByRole('menuitem', { name: 'Done' }))
     expect(onSetStatus).toHaveBeenCalledWith('/v/loose.md', 'done')
   })
   ```

   (`Loose` has status `todo` in the test fixture, so `Done` is a real change.)

**Verify**: `npm test -- VaultTree` → all pass, including the new test.

### Step 5: Full verification

**Verify**:

- `npm run typecheck` → exit 0
- `npm test` → all pass (no existing test regressed)
- `npm run build` → exit 0

## Test plan

- **New test** in `src/renderer/src/components/VaultTree.test.tsx`: "sets a plan
  status via the status submenu" — opens the row context menu, hovers the
  "Status" submenu trigger, clicks "Done", asserts
  `onSetStatus('/v/loose.md', 'done')`. Structural pattern: the existing "moves a
  plan via the context menu submenu" test in the same file.
- **Regression guard**: adding `onSetStatus: noop` to `base` keeps all existing
  VaultTree tests green; `App.test.tsx` mocks `VaultTree` and ignores extra
  props, so it is unaffected.
- Verification: `npm test` → all pass, including 1 new test.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `npm run typecheck` exits 0
- [ ] `npm test` exits 0; the new "sets a plan status via the status submenu"
      test exists and passes
- [ ] `npm run build` exits 0
- [ ] `git diff --name-only` shows ONLY these three files changed:
      `src/renderer/src/components/VaultTree.tsx`,
      `src/renderer/src/components/VaultTree.test.tsx`,
      `src/renderer/src/App.tsx`
- [ ] No new IPC channel added (`git diff src/shared/ipc.ts src/preload/index.ts src/main/` is empty)
- [ ] `docs/plans/README.md` status row for plan 006 updated

## STOP conditions

Stop and report back (do not improvise) if:

- The drift check shows `VaultTree.tsx`, `App.tsx`, or `VaultTree.test.tsx`
  changed since commit `deb0914` and the "Current state" excerpts no longer
  match the live code.
- `withStatus` is no longer exported from `@shared/plan-format`, or
  `parsePlan`/`serializePlan` signatures differ from the excerpts.
- You conclude the change requires a new IPC channel or any edit under
  `src/main/` or `src/preload/` — that means an assumption here is wrong; stop
  and report rather than expanding scope.
- The status vocabulary in `global.css` is no longer `todo`/`doing`/`done`.
- Any verification fails twice after a reasonable fix attempt.

## Maintenance notes

For whoever owns this code next:

- **Status source of truth during generation**: if a plan is currently being
  (re)generated by the agent, the agent's final write includes its own
  `status:` frontmatter and will overwrite a status set from the tree. This is
  pre-existing behavior (the agent owns the file while streaming) and is out of
  scope here. If this becomes a problem, the fix is in the generation-save path
  in `App.tsx` (the `useEffect` at `App.tsx:47-72`), not in this menu.
- **Re-serialization**: setting status re-serializes the whole plan via
  `serializePlan`, exactly like every other in-app edit (`PlanDocument`). If a
  future change makes serialization lossy for some block kind, status changes
  would be affected the same way as task/fork edits — fix it in
  `src/shared/plan-format/serialize.ts`, covered by `roundtrip.test.ts`.
- **If a fourth status is ever added**, update both `STATUS_OPTIONS` in
  `VaultTree.tsx` and the `.rstat.<status>` rules in `global.css` together.
- **Reviewer should scrutinize**: that no IPC/main-process files were touched,
  and that the `if (selectedPath === path) setRaw(next)` sync line is present so
  the open document reflects a status change made from the tree.
