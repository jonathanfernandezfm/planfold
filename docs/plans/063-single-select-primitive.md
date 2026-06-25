# Plan 063: Add a `SingleSelect` primitive and migrate the repeated "dropdown + caret + active item" pickers

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 634b5de..HEAD -- src/renderer/src/ui src/renderer/src/components/Composer.tsx src/renderer/src/components/WorkspaceHeader.tsx src/renderer/src/components/settings/SettingsView.tsx`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: LOW
- **Depends on**: none (Plan 061 recommended first; not blocking)
- **Category**: tech-debt / abstraction
- **Planned at**: commit `634b5de`, 2026-06-25

## Why this matters

The single most-repeated piece of UI in the app is "click a trigger showing the
current value + a caret, open a dropdown, pick one option, the active option is
highlighted." It is hand-rolled **four times** with the same
`<DropdownMenu>`/`<DropdownMenuTrigger asChild>`/`<DropdownMenuItem active>`
shape: the Composer **model** picker, the Composer **effort** picker, the
Settings default-**model** picker, and the workspace-header **status** picker.
Each copy builds its own trigger label and caret (`<span className="ctl-caret">▾</span>`)
and its own option loop. A `SingleSelect` primitive dedupes all four to one
well-tested component, makes the "active option" affordance consistent, and
gives future pickers (e.g. provider/model pickers from the concurrent feature
batch) a single home. (The VaultTree status _sub-menu_ is a right-click
`ContextMenuSub`, a different primitive — explicitly out of scope.)

## Current state

> Re-confirm line numbers against the live files before editing.

The library convention (`src/renderer/src/ui/Button.tsx`: `forwardRef` + `cva` +
`cn` + Tailwind-on-bridged-tokens; re-export from `index.ts`). The existing
styled wrappers already used here:

`src/renderer/src/ui/DropdownMenu.tsx:8-48` — `DropdownMenuContent` and
`DropdownMenuItem` are already styled (card popover, hover bg, `active` →
`font-semibold text-accent`):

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

The trigger button convention — `src/renderer/src/ui/Button.tsx` ghost + sm:
`<Button variant="ghost" size="sm">`. iconoir is used throughout for icons; the
project already imports `NavArrowRight` (in `VaultTree.tsx:18`), so
`NavArrowDown` from `iconoir-react` is the caret to use.

The four call sites:

**1. Composer model** — `src/renderer/src/components/Composer.tsx:89-106`:

```tsx
<DropdownMenu>
  <DropdownMenuTrigger asChild>
    <Button variant="ghost" size="sm">
      {modelLabel(model)} <span className="ctl-caret">▾</span>
    </Button>
  </DropdownMenuTrigger>
  <DropdownMenuContent>
    {MODELS.map((m) => (
      <DropdownMenuItem key={m.id} active={m.id === model} onSelect={() => setModel(m.id)}>
        {m.label}
      </DropdownMenuItem>
    ))}
  </DropdownMenuContent>
</DropdownMenu>
```

**2. Composer effort** — `Composer.tsx:107-120` (same shape; options `EFFORTS`,
value `effort`, `setEffort`, label is the raw `effort` string).

**3. Settings default model** — `src/renderer/src/components/settings/SettingsView.tsx:186-204`:

```tsx
<DropdownMenu>
  <DropdownMenuTrigger asChild>
    <Button variant="ghost" size="sm">
      {modelLabel(settings.defaultModel)} <span className="ctl-caret">▾</span>
    </Button>
  </DropdownMenuTrigger>
  <DropdownMenuContent>
    {MODELS.map((m) => (
      <DropdownMenuItem
        key={m.id}
        active={m.id === settings.defaultModel}
        onSelect={() => update({ defaultModel: m.id })}
      >
        {m.label}
      </DropdownMenuItem>
    ))}
  </DropdownMenuContent>
</DropdownMenu>
```

**4. Workspace header status** — `src/renderer/src/components/WorkspaceHeader.tsx:43-66`. Note this one uses a **`.pill` trigger** (not a ghost Button) with a status dot, and `align="start"`:

```tsx
<DropdownMenu>
  <DropdownMenuTrigger asChild>
    <button
      type="button"
      className="pill status-pill"
      aria-label={`Status: ${entry.status}. Change status`}
    >
      <span className="s" style={{ background: dotColor }} />
      {entry.status}
    </button>
  </DropdownMenuTrigger>
  <DropdownMenuContent align="start">
    {STATUS_OPTIONS.map((s) => (
      <DropdownMenuItem
        key={s.value}
        active={entry.status === s.value}
        onSelect={() => onSetStatus(entry.path, s.value)}
      >
        <span className={'rstat ' + s.value} aria-hidden />
        {s.label}
      </DropdownMenuItem>
    ))}
  </DropdownMenuContent>
</DropdownMenu>
```

`MODELS`, `EFFORTS`, `modelLabel` come from `src/renderer/src/models.ts`.
`STATUS_OPTIONS` is a local const in `WorkspaceHeader.tsx:12-16`.

## Commands you will need

| Purpose   | Command                                                            | Expected on success       |
| --------- | ------------------------------------------------------------------ | ------------------------- |
| Typecheck | `npm run typecheck`                                                | exit 0                    |
| Tests     | `npm test`                                                         | all pass                  |
| One test  | `npm test -- src/renderer/src/ui/SingleSelect.test.tsx`            | pass                      |
| Composer  | `npm test -- src/renderer/src/components/Composer.test.tsx`        | pass                      |
| Header    | `npm test -- src/renderer/src/components/WorkspaceHeader.test.tsx` | pass                      |
| Grep      | `rg -n "ctl-caret" src/`                                           | (used to confirm removal) |

## Scope

**In scope**:

- `src/renderer/src/ui/SingleSelect.tsx` — create.
- `src/renderer/src/ui/SingleSelect.test.tsx` — create.
- `src/renderer/src/ui/index.ts` — barrel export.
- `src/renderer/src/components/Composer.tsx` — migrate model + effort pickers.
- `src/renderer/src/components/settings/SettingsView.tsx` — migrate default-model picker.
- `src/renderer/src/components/WorkspaceHeader.tsx` — migrate status picker (custom `.pill` trigger via the `trigger` prop).

**Out of scope** (do NOT touch):

- `src/renderer/src/components/VaultTree.tsx` status _sub-menu_ (`ContextMenuSub`, lines ~243-262) — that is a right-click context sub-menu, a different interaction; keep it on `ContextMenuSub`.
- The `.ctl-caret` CSS in `global.css` — leave it; Plan 068 may reuse/retire it. (This plan just stops emitting the `<span className="ctl-caret">`.)
- The `.pill` / `.status-pill` / `.rstat` classes in `global.css` — leave them (WorkspaceHeader keeps its pill look via the custom trigger). Migrating those to Tailwind is Plan 066/067.
- Do not change any color value or any option set.

## Git workflow

- Branch: `advisor/063-single-select`
- Commit per logical unit. Conventional messages, e.g.:
  - `feat(ui): add SingleSelect primitive`
  - `refactor(composer): use SingleSelect for model + effort`
  - `refactor(settings,header): use SingleSelect`
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Write the failing test for `SingleSelect`

Create `src/renderer/src/ui/SingleSelect.test.tsx`. Model it on
`src/renderer/src/ui/DropdownMenu.test.tsx` (Radix portals render into
`document.body`, so query via `screen`, open with `userEvent.click` on the
trigger). Cover: renders the current value's label in the trigger; clicking the
trigger opens the menu (`role="menu"`); the active option is present and marked;
clicking an option fires `onValueChange` with its value and closes the menu.

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SingleSelect } from './SingleSelect'

const OPTIONS = [
  { value: 'a', label: 'Apple' },
  { value: 'b', label: 'Banana' }
]

describe('SingleSelect', () => {
  it('shows the selected label, opens, and fires onValueChange', async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(
      <SingleSelect options={OPTIONS} value="a" onValueChange={onValueChange} ariaLabel="fruit" />
    )
    expect(screen.getByRole('button', { name: /apple/i })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /apple/i }))
    expect(await screen.findByRole('menu')).toBeInTheDocument()
    await user.click(screen.getByRole('menuitem', { name: /banana/i }))
    expect(onValueChange).toHaveBeenCalledWith('b')
  })
})
```

**Verify**: `npm test -- src/renderer/src/ui/SingleSelect.test.tsx` → FAILS
(`SingleSelect` not defined). Expected.

### Step 2: Implement `SingleSelect`

Create `src/renderer/src/ui/SingleSelect.tsx`. It composes the existing styled
`DropdownMenu` parts and `Button`. API: `options`, `value`, `onValueChange`, an
`ariaLabel`, and an optional `trigger` (to support the header's `.pill`) and
optional `align`. Default trigger = ghost Button showing `selectedLabel` + a
`NavArrowDown` caret.

```tsx
import * as React from 'react'
import { Button } from './Button'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem
} from './DropdownMenu'
import { NavArrowDown } from 'iconoir-react'

export interface SingleSelectOption {
  value: string
  label: string
}

export interface SingleSelectProps {
  options: SingleSelectOption[]
  value: string
  onValueChange: (value: string) => void
  ariaLabel: string
  /** Override the trigger button entirely (e.g. the header status .pill). */
  trigger?: React.ReactNode
  align?: 'start' | 'center' | 'end'
}

export function SingleSelect({
  options,
  value,
  onValueChange,
  ariaLabel,
  trigger,
  align = 'start'
}: SingleSelectProps): JSX.Element {
  const selectedLabel = options.find((o) => o.value === value)?.label ?? value
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {trigger ?? (
          <Button type="button" variant="ghost" size="sm" aria-label={ariaLabel}>
            {selectedLabel}
            <NavArrowDown width={11} height={11} aria-hidden className="opacity-60" />
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align}>
        {options.map((o) => (
          <DropdownMenuItem
            key={o.value}
            active={o.value === value}
            onSelect={() => onValueChange(o.value)}
          >
            {o.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
```

Add `export * from './SingleSelect'` to `src/renderer/src/ui/index.ts`.

**Verify**:

- `npm test -- src/renderer/src/ui/SingleSelect.test.tsx` → PASSES.
- `npm run typecheck` → exit 0.

### Step 3: Migrate Composer (model + effort)

In `src/renderer/src/components/Composer.tsx`:

1. Add `SingleSelect` to the `@ui` import (line 3-13). You can drop the now-unused
   `DropdownMenu`/`DropdownMenuTrigger`/`DropdownMenuContent`/`DropdownMenuItem`
   imports **only if** the Context popover (lines ~121-146) doesn't use them — it
   uses `Popover` instead, so the DropdownMenu imports become unused after this
   step and may be removed. (Keep `Popover`, `PopoverTrigger`,
   `PopoverContent`, `Textarea`, `Button`.)

2. Replace the model `<DropdownMenu>…</DropdownMenu>` block (lines ~89-106) with:

```tsx
<SingleSelect
  ariaLabel="Model"
  value={model}
  onValueChange={setModel}
  options={MODELS.map((m) => ({ value: m.id, label: m.label }))}
/>
```

3. Replace the effort `<DropdownMenu>…</DropdownMenu>` block (lines ~107-120) with:

```tsx
<SingleSelect
  ariaLabel="Thinking effort"
  value={effort}
  onValueChange={(v) => setEffort(v as Effort)}
  options={EFFORTS.map((e) => ({ value: e, label: e }))}
/>
```

`Effort` is already imported (`Composer.tsx:2`). `MODELS`/`EFFORTS` from `../models`.

**Verify**:

- `npm run typecheck` → exit 0.
- `npm test -- src/renderer/src/components/Composer.test.tsx` → PASS (6 tests). If a test opened the menu by texting `▾`/`.ctl-caret`, update it to click the trigger button by its accessible name (e.g. `getByRole('button', { name: /opus/i })`); keep the behavior assertion intact.

### Step 4: Migrate Settings default model

In `src/renderer/src/components/settings/SettingsView.tsx`:

1. Add `SingleSelect` to the `@ui` import (line 7). The file's other DropdownMenu
   usage (the same default-model block) is the only DropdownMenu here — after
   migration the `DropdownMenu*` imports are unused and may be removed (confirm
   with typecheck).
2. Replace the default-model `<DropdownMenu>…</DropdownMenu>` block (lines ~186-204) with:

```tsx
<SingleSelect
  ariaLabel="Default model"
  value={settings.defaultModel}
  onValueChange={(v) => update({ defaultModel: v })}
  options={MODELS.map((m) => ({ value: m.id, label: m.label }))}
/>
```

**Verify**:

- `npm run typecheck` → exit 0.
- `npm test -- src/renderer/src/components/settings/SettingsView.test.tsx` → PASS.

### Step 5: Migrate WorkspaceHeader status (custom trigger)

In `src/renderer/src/components/WorkspaceHeader.tsx`:

1. Replace the import on line 4 (`DropdownMenu, DropdownMenuTrigger,
DropdownMenuContent, DropdownMenuItem`) with `SingleSelect`.
2. Replace the whole status `<DropdownMenu>…</DropdownMenu>` block (lines ~43-66)
   with a `SingleSelect` that passes its existing `.pill` markup as the `trigger`
   (keeps the status dot + `.pill` look unchanged):

```tsx
<SingleSelect
  ariaLabel={`Status: ${entry.status}. Change status`}
  value={entry.status}
  onValueChange={(v) => onSetStatus(entry.path, v)}
  align="start"
  options={STATUS_OPTIONS.map((s) => ({ value: s.value, label: s.label }))}
  trigger={
    <button
      type="button"
      className="pill status-pill"
      aria-label={`Status: ${entry.status}. Change status`}
    >
      <span className="s" style={{ background: dotColor }} />
      {entry.status}
    </button>
  }
/>
```

Note: the current items also render `<span className={'rstat ' + s.value} />` before
the label. `SingleSelect` renders only `o.label`. To preserve the colored status
dot inside each menu item, EITHER (a) keep it simple and accept label-only items
(the active item is already indicated by `DropdownMenuItem`'s `active` styling),
OR (b) if the per-item dot is desired, extend `SingleSelectOption` with an
optional `leading?: React.ReactNode` rendered before the label. Prefer (a) for
this plan (the header pill already shows the current color; the active item
affordance is enough in the menu). If the reviewer wants the per-item dot, do
(b) as a follow-up. Keep `STATUS_COLORS` / `dotColor` (still used by the trigger).

**Verify**:

- `npm run typecheck` → exit 0.
- `npm test -- src/renderer/src/components/WorkspaceHeader.test.tsx` → PASS (3 tests). Adjust any class/menu-item-text query to match the new menu-item rendering; preserve the behavior assertion.

### Step 6: Final verification + caret cleanup

**Verify**:

- `npm run typecheck` → exit 0.
- `npm test` → all pass.
- `npm run build` → exit 0.
- `rg -n "ctl-caret" src/renderer/src/components/` → no matches in Composer/Settings/Header (the caret is now `NavArrowDown` inside `SingleSelect`). The `.ctl-caret` CSS in `global.css` may remain; leave it (Plan 068 decides).

## Test plan

- New: `SingleSelect.test.tsx` (Step 1).
- Existing: `Composer.test.tsx` (6), `SettingsView.test.tsx` (5), `WorkspaceHeader.test.tsx` (3) stay green; update queries that depended on `.ctl-caret` or raw menu-item structure to role/name-based queries without weakening them.

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` exits 0 including the new `SingleSelect` tests.
- [ ] `npm run build` exits 0.
- [ ] `SingleSelect` is exported from `@ui` and used by Composer (model + effort), Settings (default model), and WorkspaceHeader (status).
- [ ] No remaining hand-rolled `<DropdownMenu>…active…</DropdownMenu>` model/effort/status picker blocks in those three files.
- [ ] `rg -n "ctl-caret" src/renderer/src/components/Composer.tsx src/renderer/src/components/settings/SettingsView.tsx src/renderer/src/components/WorkspaceHeader.tsx` returns no matches.
- [ ] `docs/plans/README.md` status row updated.

## STOP conditions

Stop and report back (do not improvise) if:

- A call site's structure differs from the excerpts (e.g. an option set is
  dynamic, or a picker has extra behavior like "Add folder…" inside the menu) —
  `SingleSelect` is for plain option lists only; do not force-fit. Leave that
  site hand-rolled and report.
- Removing the per-item status dot (Step 5 option a) is unacceptable and option
  (b) (`leading` node) is needed — implement (b) and report; it is a small,
  self-contained extension.
- An existing test depends on the literal `▾` caret text and cannot be ported to
  a role/name query without weakening it — report the assertion.

## Maintenance notes

- `SingleSelect` is the home for "choose one from a dropdown" everywhere. The
  concurrent feature batch's model/provider pickers should use it rather than
  re-rolling; if they need a `leading` icon, add the option from Step 5(b).
- The custom-`trigger` escape hatch keeps `SingleSelect` usable for non-Button
  triggers (the status pill). Keep that prop when extending.
- Plan 068 may swap the `NavArrowDown` caret styling; it lives in one place now,
  so the change is centralized — that is a direct benefit of this plan.
- Reviewer: confirm no behavior regression in the four pickers (`npm run dev`,
  exercise composer model/effort, settings model, header status).
