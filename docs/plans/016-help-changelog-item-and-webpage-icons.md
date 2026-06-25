# Plan 016: Add a Changelog item and "opens a webpage" indicators to the Help menu

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat 634b5de -- src/renderer/src/App.tsx src/renderer/src/App.test.tsx`
> If either in-scope file changed since this plan was written, compare the
> "Current state" excerpts below against the live code before proceeding; on a
> material mismatch, treat it as a STOP condition.

## Status

- **Priority**: P3
- **Effort**: S
- **Risk**: LOW
- **Depends on**: plan 009 (`docs/plans/009-help-dropdown-menu.md`, DONE) — it created the Help dropdown this plan extends.
- **Category**: feature (UI scaffolding)
- **Planned at**: commit `634b5de`, 2026-06-25

## Why this matters

The Help dropdown (shipped by plan 009 as inert scaffolding) currently has three
items — Keyboard shortcuts, Documentation, Feedback — each with a single leading
icon and no trailing affordance. The user wants two refinements:

1. **Add a Changelog item** (a fourth inert item, consistent with the other
   three), so "what changed" is a first-class destination in the menu.
2. **Add a small "this opens a webpage" indicator icon to the right of both
   Documentation and Changelog**, so users can see at a glance which items will
   redirect out to a web page (vs. opening in-app like Keyboard shortcuts).

This is still **UI scaffolding only** — the items remain inert (no `onSelect`),
matching plan 009's explicit deferral of all item wiring. The trailing arrow is
a visual affordance hint, not a behavior change.

## Current state

### File roles

| File                            | Role                                                                                                                                                     |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/renderer/src/App.tsx`      | Renders the rail footer incl. the Help `DropdownMenu`. **In scope** — add two icon imports, one new `DropdownMenuItem`, and trailing icons on two items. |
| `src/renderer/src/App.test.tsx` | Has one test for the Help menu (lines 117–127). **In scope** — extend it to cover the Changelog item.                                                    |
| `docs/plans/README.md`          | Plans index. **In scope** — add + update the status row for plan 016 when done.                                                                          |

Everything below is **out of scope** — do not modify: `src/renderer/src/ui/DropdownMenu.tsx`
(its `DropdownMenuItem` already supports everything needed), `ui/Button.tsx`,
`ui/index.ts`, `version.ts`, `theme/global.css`, any component under
`src/renderer/src/components/`, the Settings button, and any main/preload/IPC
code.

### Current icon import — `src/renderer/src/App.tsx:18`

```tsx
import { Plus, Settings, HelpCircle, ShortcutSquare, Book, ChatLines } from 'iconoir-react'
```

`iconoir-react` is already a dependency (`package.json:28`). This plan adds two
icons to this import: `ClockRotateRight` (the leading glyph for the new
Changelog item — a clock with a circular arrow, the conventional "history /
recent changes" symbol) and `ArrowUpRight` (the trailing "opens a webpage" glyph
— a diagonal arrow). **Both are confirmed present in the installed
`iconoir-react@7.11.x`** (see `node_modules/iconoir-react/dist/esm/regular/`:
`ClockRotateRight.mjs`, `ArrowUpRight.mjs`). An acceptable alternative trailing
glyph is `OpenNewWindow` (also present) — do not switch to it unless
`ArrowUpRight` fails to resolve in Step 2's typecheck.

### Current Help menu body — `src/renderer/src/App.tsx:317-334`

```tsx
<DropdownMenuContent side="top" align="start" sideOffset={6}>
  <DropdownMenuItem className="flex items-center gap-2">
    <ShortcutSquare width={14} height={14} aria-hidden />
    Keyboard shortcuts
  </DropdownMenuItem>
  <DropdownMenuItem className="flex items-center gap-2">
    <Book width={14} height={14} aria-hidden />
    Documentation
  </DropdownMenuItem>
  <DropdownMenuItem className="flex items-center gap-2">
    <ChatLines width={14} height={14} aria-hidden />
    Feedback
  </DropdownMenuItem>
  <DropdownMenuSeparator />
  <div className="px-2.5 pt-1 text-[11px] text-[var(--ink-soft)]">Planfold v{APP_VERSION}</div>
</DropdownMenuContent>
```

### How `DropdownMenuItem` renders — `src/renderer/src/ui/DropdownMenu.tsx:33-48`

```tsx
export function DropdownMenuItem({
  className,
  active,
  ...props
}: DropdownMenuItemProps): JSX.Element {
  return (
    <RD.Item
      className={cn(
        'cursor-pointer select-none rounded-lg px-2.5 py-1.5 text-[12.5px] text-ink outline-none data-[highlighted]:bg-[var(--hover-bg)]',
        active && 'font-semibold text-accent',
        className
      )}
      {...props}
    />
  )
}
```

Two facts that matter for this plan:

- `className` is **merged** onto the Radix `Item`, so the existing per-item
  `flex items-center gap-2` classes work. Keep using exactly that pattern.
- The bare label text (e.g. `Documentation`) is already a flex child. Adding a
  trailing `<ArrowUpRight .../>` after the text makes it a middle flex child,
  and `gap-2` (8px) applies uniformly between leading-icon ↔ text ↔
  trailing-icon. **Do not add `justify-between` or `ml-auto`** — the user asked
  for the icon "to the right of the button", i.e. immediately after the label,
  not pinned to the far edge. Uniform `gap-2` keeps it consistent with the other
  items.

Icons render with `currentColor` (no explicit color class on the existing
leading icons), so the trailing arrow inherits the item's `text-ink` color and
recedes correctly on highlight. Do not add a `text-[var(--ink-soft)]` mute —
match the leading icons exactly for consistency.

### Accessible-name note (affects the test)

The trailing `<ArrowUpRight aria-hidden>` is ignored by the accessibility tree,
so the menu item's accessible name stays the bare label text. The existing test
queries (`findByRole('menuitem', { name: 'Documentation' })`) therefore still
match after this change. No existing assertion breaks.

## Commands you will need

This project uses **npm** (lockfile `package-lock.json`). Run from the repo
root `E:\development\projects\planfold`.

| Purpose   | Command             | Expected on success                                              |
| --------- | ------------------- | ---------------------------------------------------------------- |
| Typecheck | `npm run typecheck` | exit 0, no errors                                                |
| Tests     | `npm test`          | all pass (same count — one test is extended in place, not added) |
| Build     | `npm run build`     | completes, no errors                                             |

## Scope

**In scope** (the only files you may modify):

- `src/renderer/src/App.tsx` — extend the iconoir-react import (Step 1) and edit the Help `DropdownMenuContent` body (Step 2).
- `src/renderer/src/App.test.tsx` — extend the existing Help-menu test (Step 3).
- `docs/plans/README.md` — add the plan-016 row now, then set its status when done.

**Out of scope** (do NOT touch, even though they look related):

- `src/renderer/src/ui/DropdownMenu.tsx`, `ui/Button.tsx`, `ui/index.ts` — already support everything.
- `src/renderer/src/version.ts`, `src/renderer/src/theme/global.css`.
- Any component under `src/renderer/src/components/` (Composer, VaultTree, WorkspaceHeader, …).
- The **Settings** button, the **Keyboard shortcuts** and **Feedback** items (do not give either a trailing webpage icon — the user named only Documentation and Changelog).
- **Any behavior**: no `onSelect`, no `shell.openExternal`, no IPC/preload/main changes. The Changelog item is inert like the others.
- `package.json`, `tsconfig*.json`, `electron.vite.config.ts`.

## Git workflow

- Branch: `feat/help-changelog-item`
- Commit style: conventional commits (matches `git log`), e.g.
  `feat(nav): add Changelog item and webpage indicators to Help menu`.
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Extend the iconoir-react import in `src/renderer/src/App.tsx`

Change `src/renderer/src/App.tsx:18` from:

```tsx
import { Plus, Settings, HelpCircle, ShortcutSquare, Book, ChatLines } from 'iconoir-react'
```

to:

```tsx
import {
  Plus,
  Settings,
  HelpCircle,
  ShortcutSquare,
  Book,
  ChatLines,
  ClockRotateRight,
  ArrowUpRight
} from 'iconoir-react'
```

**Verify**: `npm run typecheck` → exit 0 (confirms both `ClockRotateRight` and
`ArrowUpRight` resolve from the installed `iconoir-react`).

**Escape hatch**: if typecheck reports that `ArrowUpRight` is not exported (it
will not — it is confirmed present), substitute `OpenNewWindow` for it
**everywhere** in Steps 1 and 2. If `ClockRotateRight` is not exported (it will
not), STOP and report — do not pick a different changelog icon unprompted.

### Step 2: Add the Changelog item and trailing webpage icons

In `src/renderer/src/App.tsx`, replace the entire `DropdownMenuContent` body
(currently lines 317–334 — see "Current Help menu body" above) with this block:

```tsx
<DropdownMenuContent side="top" align="start" sideOffset={6}>
  <DropdownMenuItem className="flex items-center gap-2">
    <ShortcutSquare width={14} height={14} aria-hidden />
    Keyboard shortcuts
  </DropdownMenuItem>
  <DropdownMenuItem className="flex items-center gap-2">
    <Book width={14} height={14} aria-hidden />
    Documentation
    <ArrowUpRight width={14} height={14} aria-hidden />
  </DropdownMenuItem>
  <DropdownMenuItem className="flex items-center gap-2">
    <ClockRotateRight width={14} height={14} aria-hidden />
    Changelog
    <ArrowUpRight width={14} height={14} aria-hidden />
  </DropdownMenuItem>
  <DropdownMenuItem className="flex items-center gap-2">
    <ChatLines width={14} height={14} aria-hidden />
    Feedback
  </DropdownMenuItem>
  <DropdownMenuSeparator />
  <div className="px-2.5 pt-1 text-[11px] text-[var(--ink-soft)]">Planfold v{APP_VERSION}</div>
</DropdownMenuContent>
```

Notes for the executor:

- **Item order** is now: Keyboard shortcuts, Documentation, Changelog,
  Feedback. Documentation and Changelog are adjacent so the two
  webpage-indicator items sit together. Keep this exact order — the test
  (Step 3) asserts Changelog by name and the structural assertions depend on
  Documentation/Changelog each having two icons.
- Only **Documentation** and **Changelog** get a trailing `<ArrowUpRight>`.
  Keyboard shortcuts and Feedback keep a single (leading) icon. This is
  intentional per the user's instruction; do not "be consistent" by adding the
  arrow to Feedback.
- Every icon (leading and trailing) is `width={14} height={14} aria-hidden`,
  matching the existing items exactly. No extra className on any icon.
- All four items remain **inert** (no `onSelect`, no `disabled`, no handler).
  Radix still closes the menu on item click; that is fine and unchanged.
- `side="top" align="start" sideOffset={6}`, the `<DropdownMenuSeparator>`,
  and the version `<div>` are **unchanged** from plan 009 — copy them verbatim.

**Verify**: `npm run typecheck` → exit 0.

### Step 3: Extend the Help-menu test in `src/renderer/src/App.test.tsx`

The existing test at `src/renderer/src/App.test.tsx:117-127` is:

```tsx
it('opens the Help menu showing the version and the inert items', async () => {
  const user = userEvent.setup()
  render(<App />)
  // Wait until the vault has loaded and the rail (incl. footer) is rendered.
  await screen.findByRole('button', { name: 'Plan A todo' })
  await user.click(screen.getByRole('button', { name: 'Help' }))
  expect(await screen.findByRole('menuitem', { name: 'Keyboard shortcuts' })).toBeInTheDocument()
  expect(screen.getByRole('menuitem', { name: 'Documentation' })).toBeInTheDocument()
  expect(screen.getByRole('menuitem', { name: 'Feedback' })).toBeInTheDocument()
  expect(screen.getByText(/Planfold v/)).toBeInTheDocument()
})
```

Replace that whole `it(...)` block with this expanded version (adds the Changelog
assertion, plus a structural check that the webpage indicator icons are present
on exactly the two redirect items and not the others):

```tsx
it('opens the Help menu showing the Changelog item and webpage indicators', async () => {
  const user = userEvent.setup()
  render(<App />)
  // Wait until the vault has loaded and the rail (incl. footer) is rendered.
  await screen.findByRole('button', { name: 'Plan A todo' })
  await user.click(screen.getByRole('button', { name: 'Help' }))
  const docs = await screen.findByRole('menuitem', { name: 'Documentation' })
  const changelog = screen.getByRole('menuitem', { name: 'Changelog' })
  const shortcuts = screen.getByRole('menuitem', { name: 'Keyboard shortcuts' })
  expect(screen.getByRole('menuitem', { name: 'Feedback' })).toBeInTheDocument()
  expect(screen.getByText(/Planfold v/)).toBeInTheDocument()
  // Documentation and Changelog each have a leading icon + a trailing webpage indicator (2 svgs).
  expect(docs.querySelectorAll('svg').length).toBe(2)
  expect(changelog.querySelectorAll('svg').length).toBe(2)
  // Keyboard shortcuts has only its leading icon (no webpage indicator).
  expect(shortcuts.querySelectorAll('svg').length).toBe(1)
})
```

Notes for the executor:

- Keep the existing test's name override is **not** required, but the new name
  better reflects the expanded assertions. If you prefer to keep the old name,
  that is acceptable — the assertions are what matter.
- The `querySelectorAll('svg')` counts are stable because every icon in this
  menu is an `<svg>` and `DropdownMenuItem` itself renders no svg. If a future
  change adds an icon to the item wrapper, revisit these counts.
- `findByRole('menuitem', …)` queries the Radix portal content on `<body>`, so
  the new Changelog item (rendered inside the portal once the menu is open) is
  found. The Changelog accessible name is just "Changelog" (the trailing
  `ArrowUpRight` is `aria-hidden` and does not contribute).

**Verify**: `npm test` → all pass. The Help-menu test is **extended in place**
(not added), so the total test count is unchanged from before this plan.

### Step 4: Full verification

Run, in order:

```
npm run typecheck
npm test
npm run build
```

All three must succeed. `npm test` must show the Help-menu test passing (with
its new Changelog + webpage-indicator assertions) and no previously-passing
test failing.

## Test plan

- **Extended test**: `App.test.tsx` → "opens the Help menu showing the Changelog
  item and webpage indicators" (Step 3). Covers: the Changelog item renders by
  accessible name; Documentation and Changelog each carry a trailing webpage
  indicator (2 svgs); Keyboard shortcuts does not (1 svg); the version footer
  and Feedback item are unaffected.
- **Structural pattern**: in-place extension of the existing plan-009 test at
  `App.test.tsx:117-127`. No new test file, no new `describe` block.
- **Regression check**: the other three `App` tests (incl. Settings navigation)
  are untouched and must stay green. Adding one menu item and trailing icons
  does not change any existing accessible name.
- **Verification**: `npm test` → all pass, test count unchanged vs. before this
  plan (the Help test was edited, not duplicated).

## Done criteria

Machine-checkable / observable. ALL must hold:

- [ ] `src/renderer/src/App.tsx` line 18 imports `ClockRotateRight` and `ArrowUpRight` from `iconoir-react` (alongside the existing icons).
- [ ] The Help `DropdownMenuContent` contains exactly four `DropdownMenuItem`s in this order: "Keyboard shortcuts" (1 icon), "Documentation" (2 icons), "Changelog" (2 icons), "Feedback" (1 icon) — followed by the unchanged `DropdownMenuSeparator` + version `<div>`.
- [ ] The trailing webpage indicator is `<ArrowUpRight width={14} height={14} aria-hidden />` placed immediately after the "Documentation" and "Changelog" labels, inside items using `className="flex items-center gap-2"`. No `justify-between`, `ml-auto`, or mute class on these icons.
- [ ] The new Changelog item's leading icon is `<ClockRotateRight width={14} height={14} aria-hidden />`.
- [ ] No item has an `onSelect` (or any other handler). All four remain inert.
- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` passes; the Help-menu test now asserts Changelog + the 2-svg / 1-svg counts.
- [ ] `npm run build` completes without errors.
- [ ] Manual check (`npm run dev`): clicking Help opens the menu above the button; four items appear; "Documentation" and "Changelog" each show a small diagonal arrow to the right of their label; "Keyboard shortcuts" and "Feedback" do not; the version footer and dark-mode coloring are unchanged; the Settings button is unchanged.
- [ ] Only `src/renderer/src/App.tsx`, `src/renderer/src/App.test.tsx`, and `docs/plans/README.md` are modified (`git status`).
- [ ] `docs/plans/README.md` has a plan-016 row and its status is updated when complete.

## STOP conditions

Stop and report back (do not improvise) if:

- The code at the locations in "Current state" doesn't match the excerpts (the
  codebase has drifted since `634b5de`) — in particular if the Help menu no
  longer has the three items `Keyboard shortcuts` / `Documentation` / `Feedback`
  each with a single leading 14×14 icon, or if the iconoir-react import line has
  moved/been split.
- Step 1's `npm run typecheck` fails because `ClockRotateRight` or
  `ArrowUpRight` is not exported by `iconoir-react`. For `ArrowUpRight` only,
  apply the documented `OpenNewWindow` substitution before reporting; for
  `ClockRotateRight`, report without substituting.
- The structural svg-count assertions in Step 3 cannot be satisfied (e.g. an
  item renders an unexpected number of svgs) after one fix attempt — report the
  actual counts per item.
- The work appears to require touching any file outside the in-scope list, or
  wiring real behavior to any menu item.

## Maintenance notes

- **Item order & grouping**: Documentation and Changelog are deliberately
  adjacent because they are the two webpage items (both carry the trailing
  `ArrowUpRight`). If a future change reorders the menu, keep these two together
  — otherwise the visual grouping of the webpage indicators breaks. The test
  does not lock the order, so reviewers must.
- **Feedback is NOT marked as a webpage item** here, even though plan 009's
  maintenance note speculated Feedback may also call `openExternal`. The user
  explicitly named only Documentation and Changelog. If/when Feedback is wired
  to a webpage, add the same trailing `<ArrowUpRight>` and bump its expected
  svg count in the test from 1 to 2.
- **Wiring the items** (the deferred plan 009 follow-up): when real `onSelect`
  handlers land, "Documentation" and "Changelog" will call a new `openExternal`
  IPC (preload at `src/preload/index.ts` does not yet expose
  `shell.openExternal`; it needs a new channel in `src/shared/ipc.ts` + a
  main-process handler). Keep the trailing `ArrowUpRight` on exactly those two
  items at that point — the icon already advertises the behavior. "Changelog"
  most naturally points at the project's release notes / CHANGELOG URL; there is
  no `CHANGELOG.md` in the repo today, so wiring will also decide the target.
- **Icon choice**: `ClockRotateRight` was chosen for Changelog (history glyph)
  and `ArrowUpRight` for the webpage indicator (clean diagonal arrow, the
  convention used by Linear/Vercel/GitHub). `OpenNewWindow` is an acceptable
  swap for the latter if the design language ever shifts toward the box+arrow
  "new window" idiom — swap all `ArrowUpRight` occurrences together and update
  the test counts (they stay the same: it is still one svg).
- **Theme**: trailing icons inherit `currentColor` like the leading ones, so
  dark-mode recoloring is automatic. If a future plan mutes the trailing
  indicator (e.g. `text-[var(--ink-soft)]`) to read as a secondary affordance,
  apply it to both Documentation and Changelog trailing icons together for
  consistency — and note the theme gotcha from plan 009 (use
  `text-[var(--ink-soft)]`, not `text-ink-soft`, so it follows dark mode).
