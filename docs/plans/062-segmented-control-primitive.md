# Plan 062: Add a `SegmentedControl` primitive and migrate Settings theme/effort to it

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat 634b5de..HEAD -- src/renderer/src/ui src/renderer/src/components/settings/SettingsView.tsx src/renderer/src/components/settings/SettingsView.test.tsx`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding.

## Status

- **Priority**: P2
- **Effort**: S-M
- **Risk**: LOW
- **Depends on**: none (Plan 061 recommended first so tokens are single-source, but not blocking — this primitive works either way)
- **Category**: tech-debt / abstraction
- **Planned at**: commit `634b5de`, 2026-06-25

## Why this matters

The "pick exactly one from a small fixed set, shown as a pill toggle group"
pattern is hand-rolled twice in Settings — once for theme (Light/Dark) and once
for thinking effort (low/medium/high/…). Each copy is a `<div className="settings-seg" role="radiogroup">`
with raw `<button role="radio">` children and an `.on` class, backed by the
`.settings-seg` CSS in `global.css`. There is no reusable primitive, the markup
is duplicated, and the buttons use `all:unset` which (per Plan 064) strips their
focus ring. This plan adds one `SegmentedControl` to the `@ui` library (matching
the existing cva + `cn()` convention), migrates both call sites, and removes the
now-dead `.settings-seg` CSS. Future single-choice toggle groups (e.g. a future
"system/light/dark" theme control, density, etc.) get one well-tested component.

## Current state

> Re-confirm line numbers against the live files before editing.

The library lives in `src/renderer/src/ui/`, barrel-exported from
`src/renderer/src/ui/index.ts`. The authoring convention (see
`src/renderer/src/ui/Button.tsx`) is:

- `forwardRef` component,
- `class-variance-authority` (`cva`) for variants when there is more than one shape,
- `cn(...)` from `./lib/cn` to merge classes,
- Tailwind utilities referencing bridged tokens (`bg-accent-soft`, `text-ink`, `border-line`, …),
- re-exported from `index.ts`.

Example — `src/renderer/src/ui/Button.tsx:6-23` (the cva + token pattern to match):

```tsx
const button = cva(
  'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full font-ui font-medium transition-opacity disabled:cursor-default disabled:opacity-40',
  {
    variants: {
      variant: {
        primary: 'bg-accent text-white hover:opacity-90',
        ghost:
          'border border-line bg-paper text-ink-soft hover:bg-[var(--hover-bg)] hover:text-ink',
        danger:
          'border border-[var(--danger-border)] bg-card text-[var(--danger-text)] hover:bg-[var(--danger-bg)]'
      },
      size: {
        sm: 'px-3 py-1 text-xs',
        md: 'px-4 py-2 text-[13px]',
        icon: 'h-7 w-7 p-0 text-[13px]'
      }
    },
    defaultVariants: { variant: 'primary', size: 'md' }
  }
)
```

The two call sites today (both in `src/renderer/src/components/settings/SettingsView.tsx`):

Theme — `SettingsView.tsx:138-172` (the `AppearanceSection`), the control is at lines 154–167:

```tsx
<div className="settings-seg" role="radiogroup" aria-label="Theme">
  {opts.map((o) => (
    <button
      key={o.id}
      type="button"
      role="radio"
      aria-checked={theme === o.id}
      className={theme === o.id ? 'on' : ''}
      onClick={() => setTheme(o.id)}
    >
      {o.label}
    </button>
  ))}
</div>
```

Effort — `SettingsView.tsx:206-225` (inside `ModelsSection`), lines 212–225:

```tsx
<div className="settings-seg" role="radiogroup" aria-label="Default effort">
  {EFFORTS.map((e) => (
    <button
      key={e}
      type="button"
      role="radio"
      aria-checked={settings.defaultEffort === e}
      className={settings.defaultEffort === e ? 'on' : ''}
      onClick={() => update({ defaultEffort: e })}
    >
      {e}
    </button>
  ))}
</div>
```

The CSS backing them — `src/renderer/src/theme/global.css:419-425`:

```css
.settings-seg {
  display: inline-flex;
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 3px;
  background: var(--card);
  gap: 3px;
}
.settings-seg button {
  all: unset;
  cursor: pointer;
  font-family: var(--ui);
  font-size: 12.5px;
  padding: 7px 15px;
  border-radius: 7px;
  color: var(--ink-soft);
  transition:
    background 0.12s,
    color 0.12s;
}
.settings-seg button:hover {
  color: var(--ink);
}
.settings-seg button.on {
  background: var(--accent-soft);
  color: var(--accent);
  font-weight: 500;
}
```

`EFFORTS` is imported from `../../models` (`SettingsView.tsx:6`); `useTheme` from
`../../theme/useTheme`; `useSettings` from `../../settings/useSettings`.

## Commands you will need

| Purpose   | Command                                                                  | Expected on success       |
| --------- | ------------------------------------------------------------------------ | ------------------------- |
| Typecheck | `npm run typecheck`                                                      | exit 0, no errors         |
| Tests     | `npm test`                                                               | all pass                  |
| One test  | `npm test -- src/renderer/src/ui/SegmentedControl.test.tsx`              | pass                      |
| Settings  | `npm test -- src/renderer/src/components/settings/SettingsView.test.tsx` | pass                      |
| Grep      | `rg -n "settings-seg" src/`                                              | (used to confirm removal) |

## Scope

**In scope**:

- `src/renderer/src/ui/SegmentedControl.tsx` — create.
- `src/renderer/src/ui/SegmentedControl.test.tsx` — create.
- `src/renderer/src/ui/index.ts` — add the barrel export.
- `src/renderer/src/components/settings/SettingsView.tsx` — replace both `settings-seg` blocks with `<SegmentedControl>`.
- `src/renderer/src/theme/global.css` — delete the `.settings-seg*` rules (lines ~419–425) once no references remain.

**Out of scope** (do NOT touch):

- `src/renderer/src/ui/ToggleGroup.tsx` — that wraps Radix ToggleGroup for the fork block; it is a _different_ primitive (multi/keyboard-roving form control). `SegmentedControl` is a lighter radiogroup. Do not merge them.
- The "system theme" option (a future direction) — keep Light/Dark only for now.
- Any other surface — Composer/WorkspaceHeader/VaultTree pickers are handled by Plan 063 (`SingleSelect`), not this plan.
- Do not change any color value.

## Git workflow

- Branch: `advisor/062-segmented-control`
- Commit per logical unit. Conventional messages, e.g.:
  - `feat(ui): add SegmentedControl primitive`
  - `refactor(settings): migrate theme + effort to SegmentedControl`
  - `chore(theme): drop unused .settings-seg CSS`
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Write the failing test for `SegmentedControl`

Create `src/renderer/src/ui/SegmentedControl.test.tsx`. Model it on the existing
`src/renderer/src/ui/Button.test.tsx` (behavior assertions via
`@testing-library/react` + `@testing-library/user-event`, NOT styling). Cover:
renders the option labels; marks the selected option `aria-checked="true"` and
the others `false`; clicking an unselected option fires `onChange` with its value
and does not fire for the already-selected one; the group has
`role="radiogroup"` with the passed `aria-label`.

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SegmentedControl } from './SegmentedControl'

const OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'high', label: 'High' }
]

describe('SegmentedControl', () => {
  it('renders labels and marks the selected option', () => {
    render(<SegmentedControl options={OPTIONS} value="high" onChange={() => {}} aria-label="x" />)
    const group = screen.getByRole('radiogroup', { name: 'x' })
    expect(group).toBeInTheDocument()
    const radios = screen.getAllByRole('radio')
    expect(radios).toHaveLength(2)
    expect(radios[0]).toHaveAttribute('aria-checked', 'false')
    expect(radios[1]).toHaveAttribute('aria-checked', 'true')
  })

  it('fires onChange with the clicked value and not for the selected one', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<SegmentedControl options={OPTIONS} value="high" onChange={onChange} aria-label="x" />)
    await user.click(screen.getByRole('radio', { name: 'Low' }))
    expect(onChange).toHaveBeenCalledWith('low')
    onChange.mockClear()
    await user.click(screen.getByRole('radio', { name: 'High' }))
    expect(onChange).not.toHaveBeenCalled()
  })
})
```

**Verify**: `npm test -- src/renderer/src/ui/SegmentedControl.test.tsx` → FAILS
(`SegmentedControl` is not defined). This is expected.

### Step 2: Implement `SegmentedControl`

Create `src/renderer/src/ui/SegmentedControl.tsx`. Match the `Button.tsx`
convention (`forwardRef`, `cn`, Tailwind utilities referencing bridged tokens).
Reproduce the exact visual rules from `.settings-seg` as utilities (token
mapping: `var(--line)` → `border-line`; `var(--card)` → `bg-card`;
`var(--ink-soft)` → `text-ink-soft`; `var(--ink)` → `text-ink`;
`var(--accent-soft)` → `bg-accent-soft`; `var(--accent)` → `text-accent`;
`var(--ui)` → `font-ui`):

```tsx
import { forwardRef } from 'react'
import { cn } from './lib/cn'

export interface SegmentedOption {
  value: string
  label: string
}

export interface SegmentedControlProps {
  options: SegmentedOption[]
  value: string
  onChange: (value: string) => void
  ariaLabel: string
  className?: string
}

export const SegmentedControl = forwardRef<HTMLDivElement, SegmentedControlProps>(
  function SegmentedControl({ options, value, onChange, ariaLabel, className }, ref) {
    return (
      <div
        ref={ref}
        role="radiogroup"
        aria-label={ariaLabel}
        className={cn(
          'inline-flex gap-[3px] rounded-[10px] border border-line bg-card p-[3px]',
          className
        )}
      >
        {options.map((o) => {
          const selected = o.value === value
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => {
                if (!selected) onChange(o.value)
              }}
              className={cn(
                'cursor-pointer rounded-[7px] px-[15px] py-[7px] font-ui text-[12.5px] transition-colors',
                'outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-0',
                selected ? 'bg-accent-soft font-medium text-accent' : 'text-ink-soft hover:text-ink'
              )}
            >
              {o.label}
            </button>
          )
        })}
      </div>
    )
  }
)
```

> Note: the `focus-visible:ring-2 focus-visible:ring-accent` line gives this
> primitive a keyboard focus indicator (this plan's small contribution to the
> a11y fix detailed in Plan 064 — raw `all:unset` buttons had none).

Add the barrel export in `src/renderer/src/ui/index.ts` (after the `Label` line
is fine, keep the file alphabetical-ish/order-consistent):

```ts
export * from './SegmentedControl'
```

**Verify**:

- `npm test -- src/renderer/src/ui/SegmentedControl.test.tsx` → PASSES.
- `npm run typecheck` → exit 0.

### Step 3: Migrate the two Settings call sites

In `src/renderer/src/components/settings/SettingsView.tsx`:

1. Add `SegmentedControl` to the existing `@ui` import (line 7):

```tsx
import {
  Button,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  SegmentedControl
} from '@ui'
```

2. Replace the theme `<div className="settings-seg" …>…</div>` block (lines ~154–167) with:

```tsx
<SegmentedControl
  ariaLabel="Theme"
  value={theme}
  onChange={setTheme}
  options={[
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' }
  ]}
/>
```

(The local `opts` const above it can be removed if it is now unused — confirm no
other reference before deleting.)

3. Replace the effort `<div className="settings-seg" …>…</div>` block (lines ~212–225) with:

```tsx
<SegmentedControl
  ariaLabel="Default effort"
  value={settings.defaultEffort}
  onChange={(e) => update({ defaultEffort: e as Effort })}
  options={EFFORTS.map((e) => ({ value: e, label: e }))}
/>
```

`Effort` is already imported at the top of file? Check: `SettingsView.tsx` does
not currently import `Effort`. Add `import type { Effort } from '@shared/agent'`
near the other imports. (`EFFORTS` is typed `Effort[]` in `models.ts`, so the
cast is safe; `as Effort` is acceptable here. Alternatively make
`SegmentedControl` generic over the value — see STOP/maintenance note — but keep
it `string`-typed for this plan to avoid scope creep.)

**Verify**:

- `npm run typecheck` → exit 0.
- `npm test -- src/renderer/src/components/settings/SettingsView.test.tsx` → PASS (the existing 5 settings tests). If a test queried `.settings-seg` by class string, update it to query `role="radiogroup"` instead; do not weaken the assertion.

### Step 4: Delete the dead `.settings-seg` CSS

Confirm no references remain, then remove the block.

**Verify**:

- `rg -n "settings-seg" src/` → no matches (if any remain, stop and report — a
  reference was missed).
- Delete the `.settings-seg`, `.settings-seg button`, `.settings-seg button:hover`,
  `.settings-seg button.on` rules from `src/renderer/src/theme/global.css` (lines ~419–425).
- `npm run typecheck` → exit 0. `npm test` → all pass. `npm run build` → exit 0.

## Test plan

- New: `SegmentedControl.test.tsx` (Step 1) — labels, selection state, change firing.
- Existing: `SettingsView.test.tsx` (5 tests) stays green; adapt any class-based query to role-based.
- Structural: `rg "settings-seg" src/` returns nothing after Step 4.

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` exits 0 including the new `SegmentedControl` tests.
- [ ] `npm run build` exits 0.
- [ ] `SegmentedControl` is exported from `@ui` and used by both Settings sections.
- [ ] `rg -n "settings-seg" src/` returns no matches.
- [ ] `.settings-seg*` rules removed from `global.css`; no other `global.css` rule changed.
- [ ] `docs/plans/README.md` status row updated.

## STOP conditions

Stop and report back (do not improvise) if:

- The live `SettingsView.tsx` structure differs from the excerpts (e.g. a third
  `.settings-seg` call site exists) — migrate all of them, but report the extra.
- `SettingsView.test.tsx` asserts on `.settings-seg` and the role-based rewrite
  is not straightforward — report the assertion rather than deleting it.
- `SegmentedOption`'s `string` value typing forces an unacceptable cast at a call
  site (report; a generic `<T extends string>` redesign is a valid follow-up but
  out of scope here).

## Maintenance notes

- `SegmentedControl` is the home for all small-fixed-set single-choice toggles.
  When the "system/light/dark" theme option (Direction D1) lands, extend this
  component's options — do not re-hand-roll.
- It deliberately ships with a `focus-visible` ring; keep that when restyling.
- If a future control needs multi-select or keyboard roving beyond arrow keys,
  prefer Radix `ToggleGroup` (already wrapped at `ui/ToggleGroup.tsx`) instead of
  bloating this one.
- A reviewer should confirm no pixel regression in Settings (tests don't check
  styling): `npm run dev`, open Settings → Appearance and → Models & generation.
