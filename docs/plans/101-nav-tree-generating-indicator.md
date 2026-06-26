# Plan 101: Show an animated "working" star on the nav-tree row of the plan being drafted or edited

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md` — unless a reviewer dispatched you and told you
> they maintain the index.
>
> **Drift check (run first)**:
> `git diff --stat 1b22dc2..HEAD -- src/renderer/src/App.tsx src/renderer/src/components/VaultTree.tsx src/renderer/src/components/VaultTree.test.tsx`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P3
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: dx (UI feedback)
- **Planned at**: commit `1b22dc2`, 2026-06-26

## Why this matters

When the agent is drafting a new plan or editing an existing one, the only
"working" feedback lives in the main pane (`StreamingPlanView` + `RunStatusBar`).
If the user navigates to a different plan while generation runs in the
background, the navigation panel gives **no indication** of which file is still
being worked on. This plan adds a small animated star to the nav-tree row of
the plan that is currently generating, so the working state is visible at a
glance from the file list — including while the user is looking at a different
plan. The app already tracks exactly which plan is generating
(`generatingPath` in `App.tsx`) and already has an established "AI working"
visual (an animated `Spark` icon); this plan just wires the two together in the
tree.

## Current state

Files involved:

- `src/renderer/src/App.tsx` — top-level app. Holds `generatingPath` state (the
  path of the plan currently being drafted/revised/edited) and renders
  `<VaultTree>`. It does **not** currently pass `generatingPath` to `VaultTree`.
- `src/renderer/src/components/VaultTree.tsx` — the navigation panel. Renders one
  row per plan via `renderRow`; each row ends with a status dot.
- `src/renderer/src/components/VaultTree.test.tsx` — co-located unit tests.
- `src/renderer/src/components/InlineActivity.tsx` — **exemplar** for the
  "AI working" visual (the `Spark` icon + `animate-spark-twinkle`).

### `generatingPath` is the right signal (App.tsx)

`generatingPath` is set to the plan's path when a create / revise / edit run
starts and cleared (set to `null`) when the run finishes, errors, or is
cancelled. It survives navigation — opening another plan does not clear it
(`openPlan` only changes `selectedPath`). So a row keyed on
`e.path === generatingPath` correctly highlights the background-generating plan
even when a different plan is selected.

`App.tsx:72` declares it:

```tsx
const [generatingPath, setGeneratingPath] = useState<string | null>(null)
```

`App.tsx:503-515` renders the tree **without** the new prop (current state):

```tsx
          <VaultTree
            entries={entries}
            folders={folders}
            selectedPath={selectedPath}
            onSelect={openPlan}
            onMove={onMove}
            onRename={onRename}
            onDelete={onDelete}
            onSetStatus={onSetStatus}
            onNewFolder={onNewFolder}
            onRenameFolder={onRenameFolder}
            onDeleteFolder={onDeleteFolder}
          />
```

### The row's trailing status slot (VaultTree.tsx)

`Props` (VaultTree.tsx:22-34) currently has no `generatingPath`:

```tsx
interface Props {
  entries: VaultEntry[]
  folders: string[]
  selectedPath: string | null
  onSelect: (path: string) => void
  onMove: (path: string, folder: string) => void
  onRename: (path: string, title: string) => void
  onDelete: (path: string) => void
  onSetStatus: (path: string, status: string) => void
  onNewFolder: (name: string) => void
  onRenameFolder: (folder: string, newName: string) => void
  onDeleteFolder: (folder: string) => void
}
```

The destructure (VaultTree.tsx:109-122) lists the same props:

```tsx
export const VaultTree = memo(function VaultTree(props: Props): JSX.Element {
  const {
    entries,
    folders,
    selectedPath,
    onSelect,
    onMove,
    onRename,
    onDelete,
    onSetStatus,
    onNewFolder,
    onRenameFolder,
    onDeleteFolder
  } = props
```

The icon import line (VaultTree.tsx:20) — note `Spark` is **not** yet imported here:

```tsx
import { Folder, Page, NavArrowRight, MoreHoriz, Plus, Check } from 'iconoir-react'
```

The trailing status dot inside `renderRow` (VaultTree.tsx:284) — this is the
element to make conditional:

```tsx
            <span className={'rstat ' + e.status} aria-label={e.status} />
```

`.rstat` is a CSS class defined in `src/renderer/src/theme/global.css:68-97`
(`display:inline-flex; padding-right:2px;` plus a 9px `::before` dot). Leave it
untouched — the new star renders **instead of** this span while generating, and
the span renders unchanged otherwise.

### The established "AI working" visual (InlineActivity.tsx:30-32)

Match this exactly — same icon, same animation utility, same accent color:

```tsx
        <span className={cn('inline-flex text-accent', active && 'animate-spark-twinkle')}>
          <Spark width={14} height={14} aria-hidden />
        </span>
```

`animate-spark-twinkle` is a real Tailwind utility, mapped from a keyframe:
`src/renderer/src/theme/tailwind.css:82` (`--animate-spark-twinkle: spark-twinkle 1.6s ease-in-out infinite;`)
and `src/renderer/src/theme/global.css:216-226` (the `@keyframes spark-twinkle`).
No new CSS or token is needed.

### Styling convention (mandatory — from CLAUDE.md / docs/conventions/styling.md)

- **All styling is Tailwind utilities in JSX.** Do not add selectors to
  `global.css` and do not add a new `@theme` token — everything needed already
  exists.
- **Never use `dark:` variants** — dark mode is handled by the token layer; use
  the semantic token classes (`text-accent`, etc.).
- `cn(...)` is the class-merge helper, already imported in `VaultTree.tsx` from
  `@ui` (see the import block at lines 3-19).

## Commands you will need

Run from the repo root with **pnpm**:

| Purpose   | Command                                       | Expected on success |
|-----------|-----------------------------------------------|---------------------|
| Typecheck | `pnpm typecheck`                              | exit 0, no errors   |
| Tests     | `pnpm test -- VaultTree`                      | all pass            |
| Full test | `pnpm test`                                   | all pass            |
| Build     | `pnpm build`                                  | exit 0              |

## Scope

**In scope** (the only files you should modify):

- `src/renderer/src/components/VaultTree.tsx`
- `src/renderer/src/App.tsx`
- `src/renderer/src/components/VaultTree.test.tsx`

**Out of scope** (do NOT touch, even though they look related):

- `src/renderer/src/theme/global.css` and `tailwind.css` — the keyframe,
  animation utility, and tokens you need already exist. Adding anything here
  violates the styling convention.
- `src/renderer/src/components/InlineActivity.tsx`, `RunStatusBar.tsx`,
  `StreamingPlanView.tsx` — the main-pane streaming UI is unchanged.
- Folder rows (`renderFolder`) — do **not** propagate the indicator up to the
  parent folder in this plan. (Deferred — see Maintenance notes.)
- The status-dot CSS (`.rstat` rules) — leave as-is.

## Git workflow

- Branch: `advisor/101-nav-tree-generating-indicator`
- Commit message style: conventional commits (see `git log --oneline`), e.g.
  `feat(nav): show working star on the plan being generated`.
- Do NOT push or open a PR unless the operator instructed it.

> Note: this repo's `CLAUDE.md` says plan execution normally creates a worktree
> + branch + PR. Only do the push/PR part if the operator running you asked for
> it; otherwise commit locally on the branch above and stop.

## Steps

### Step 1: Add `generatingPath` to `VaultTree`'s props and import `Spark`

In `src/renderer/src/components/VaultTree.tsx`:

1. Add `Spark` to the iconoir import (VaultTree.tsx:20):

```tsx
import { Folder, Page, NavArrowRight, MoreHoriz, Plus, Check, Spark } from 'iconoir-react'
```

2. Add `generatingPath` to the `Props` interface (after `selectedPath`):

```tsx
  selectedPath: string | null
  /** Path of the plan currently being drafted/edited, or null. Drives the working star. */
  generatingPath: string | null
  onSelect: (path: string) => void
```

3. Add `generatingPath` to the destructure in the component body (after
   `selectedPath`):

```tsx
    selectedPath,
    generatingPath,
    onSelect,
```

**Verify**: `pnpm typecheck` → fails with an error at the `<VaultTree ...>` call
site in `App.tsx` complaining that `generatingPath` is missing. This is
expected — it is fixed in Step 3. (If it fails anywhere *else*, STOP.)

### Step 2: Render the animated star instead of the status dot while generating

In `src/renderer/src/components/VaultTree.tsx`, inside `renderRow`, replace the
single trailing status span (VaultTree.tsx:284):

```tsx
            <span className={'rstat ' + e.status} aria-label={e.status} />
```

with a conditional that shows the working star for the generating row and the
normal status dot otherwise:

```tsx
            {e.path === generatingPath ? (
              <span
                data-testid="generating-indicator"
                className="inline-flex shrink-0 items-center pr-0.5 text-accent animate-spark-twinkle"
                role="status"
                aria-label="Working"
                title="Working…"
              >
                <Spark width={14} height={14} aria-hidden />
              </span>
            ) : (
              <span className={'rstat ' + e.status} aria-label={e.status} />
            )}
```

Notes for the executor:
- `pr-0.5` (2px) matches the `.rstat` `padding-right` so the row's right edge
  does not shift when the indicator swaps in.
- Keep this block as the **last child** of the row `<div>`, exactly where the
  old `rstat` span was — it must stay after the `MoreHoriz` actions button.
- Use the `Spark` icon at `14`×`14`, `text-accent`, `animate-spark-twinkle` —
  identical to the exemplar in `InlineActivity.tsx:30-32`.

**Verify**: still expect the App.tsx typecheck error from Step 1 (not fixed
until Step 3). No *new* errors in `VaultTree.tsx` itself.

### Step 3: Pass `generatingPath` from `App.tsx`

In `src/renderer/src/App.tsx`, in the `<VaultTree ... />` element
(App.tsx:503-515), add the prop right after `selectedPath`:

```tsx
          <VaultTree
            entries={entries}
            folders={folders}
            selectedPath={selectedPath}
            generatingPath={generatingPath}
            onSelect={openPlan}
```

(`generatingPath` is already a state variable in `App.tsx` — no other change
needed.)

**Verify**: `pnpm typecheck` → exit 0, no errors.

### Step 4: Add a unit test

Add a test to `src/renderer/src/components/VaultTree.test.tsx`. The test file's
`base` props object (lines 28-40) does **not** include `generatingPath`, so add
it there too (the prop is required):

1. In the `base` object add `generatingPath: null,` (e.g. right after
   `selectedPath: null,`).
2. Add this test inside the `describe('VaultTree', ...)` block:

```tsx
  it('shows the working star on the generating plan row and not on others', () => {
    render(<VaultTree {...base} generatingPath="/v/loose.md" />)
    const looseRow = screen.getByText('Loose').closest('[data-testid="plan-row"]')!
    const authRow = screen.getByText('Auth').closest('[data-testid="plan-row"]')!
    // generating row shows the animated star instead of the status dot
    expect(looseRow.querySelector('[data-testid="generating-indicator"]')).toBeInTheDocument()
    expect(looseRow.querySelector('.rstat')).toBeNull()
    // a non-generating row keeps its normal status dot and no star
    expect(authRow.querySelector('[data-testid="generating-indicator"]')).toBeNull()
    expect(authRow.querySelector('.rstat')).toBeInTheDocument()
  })
```

(Note: `Auth` lives in the `Portal` folder, which renders expanded by default in
these tests — see the existing `collapses and expands a folder` test, which
finds `Auth` without expanding anything first. If `Auth` is not found, STOP.)

**Verify**: `pnpm test -- VaultTree` → all tests pass, including the new one.

### Step 5: Full verification

**Verify**:
- `pnpm typecheck` → exit 0
- `pnpm test` → all pass
- `pnpm build` → exit 0

## Test plan

- New test in `src/renderer/src/components/VaultTree.test.tsx`:
  - the row whose `path === generatingPath` renders
    `[data-testid="generating-indicator"]` and **not** `.rstat`;
  - a different row renders `.rstat` and **not** the indicator.
- Update the shared `base` props object in that file to include
  `generatingPath: null` (required prop).
- Structural pattern to follow: the existing tests in the same file (e.g.
  `renames a plan inline without dropping row chrome`, which already queries
  `[data-testid="plan-row"]` and `.rstat`).
- Verification: `pnpm test -- VaultTree` → all pass, including 1 new test.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `pnpm typecheck` exits 0
- [ ] `pnpm test` exits 0; the new VaultTree test exists and passes
- [ ] `pnpm build` exits 0
- [ ] `src/renderer/src/components/VaultTree.tsx` imports `Spark` from
      `iconoir-react` and renders it with `animate-spark-twinkle` for the
      `generatingPath` row
- [ ] `App.tsx` passes `generatingPath={generatingPath}` to `<VaultTree>`
- [ ] No files outside the in-scope list are modified (`git status`)
- [ ] No new selectors or tokens added to `theme/global.css` / `tailwind.css`
- [ ] `docs/plans/README.md` status row for plan 101 updated

## STOP conditions

Stop and report back (do not improvise) if:

- The drift check shows `VaultTree.tsx` or `App.tsx` changed and the "Current
  state" excerpts no longer match (e.g. the trailing `rstat` span at line 284
  is gone, or `generatingPath` no longer exists in `App.tsx`).
- `animate-spark-twinkle` is not a recognized utility (it should be — confirm
  via `tailwind.css:82`). If it's missing, STOP rather than adding CSS.
- A verification command fails twice after a reasonable fix attempt.
- Implementing this appears to require touching any out-of-scope file.

## Maintenance notes

For whoever owns this next:

- **What interacts with this**: the indicator is driven entirely by
  `App.tsx`'s `generatingPath`. If that state's lifecycle changes (e.g. a future
  multi-run / queue feature lets several plans generate at once), this single-
  path check needs to become a set membership check.
- **What a reviewer should scrutinize**: that the star renders in the same DOM
  slot as the old status dot (no row layout shift), and that it disappears when
  generation finishes (i.e. `generatingPath` returns to `null` on done / error /
  cancel — verified in `App.tsx`'s done-effect and `stopGeneration`).
- **Deferred on purpose**:
  - Propagating the indicator to the **parent folder row** (so activity is
    visible when the folder is collapsed) — left out to keep this change small;
    add it in `renderFolder` keyed on "any descendant entry's path ===
    generatingPath" if wanted.
  - A `prefers-reduced-motion` guard for `spark-twinkle` — the existing
    `InlineActivity`/`RunStatusBar` animations don't have one either, so this
    plan matches current behavior rather than introducing a new convention. If
    reduced-motion support is added, do it once for all `animate-*` spinners.
