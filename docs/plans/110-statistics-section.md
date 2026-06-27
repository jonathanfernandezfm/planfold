# Plan 110 — Statistics section in Settings

**Planned at:** `4083372` · **Priority:** P2 · **Effort:** M · **Risk:** LOW · **Depends on:** —

## Why

Planfold has no overview of the vault. A user with dozens of plans cannot see how
many are To-do / Doing / Done, or which folders hold the most work. This adds a
read-only **Statistics** section to the full-screen Settings page that aggregates
the existing plan list. It is renderer-only and reuses the existing
`window.planfold.listPlans()` IPC — no main-process or IPC changes.

## Stack / conventions (match these)

- Electron 31 + React 18 + TypeScript + Tailwind v4 + Vitest. Package manager is **pnpm**.
- **All styling MUST be Tailwind utilities in JSX.** Do NOT edit `global.css`, do
  NOT add `dark:` variants (dark mode is handled by the token layer). Use existing
  theme tokens only: `text-ink`, `text-ink-soft`, `text-done`, `text-accent`,
  `bg-card`, `bg-rail`, `bg-subtle`, `bg-accent-soft`, `border-line`, `font-read`,
  `font-ui`, `font-mono`. (Grep `SettingsView.tsx` to see them in use.)
- Tests are co-located `*.test.ts(x)`; `.tsx` uses jsdom. Path aliases: `@shared`
  → `src/shared`, `@ui` → `src/renderer/src/ui`.
- Each Settings section is a local function component inside
  `src/renderer/src/components/settings/SettingsView.tsx` (see `ModelsSection`,
  `ContextSection`). Follow that exact shape: an `<h2>` title, a `<p>` subtitle,
  then content rows.

## Current state

`src/renderer/src/components/settings/SettingsView.tsx` defines a `SectionId`
union, a `NAV` array of nav groups, and renders the active section in `<main>`.
Relevant excerpts (verify against the live file with your drift check first):

```tsx
type SectionId =
  | 'general' | 'appearance' | 'providers' | 'models' | 'context'
  | 'developer' | 'integrations' | 'account' | 'experimentals'
```

The `NAV` "Preferences" group lists Appearance / Providers / Models / Context.
The render switch in `<main>` is:

```tsx
{section === 'general' && (<GeneralSection .../>) }
{section === 'appearance' && <AppearanceSection />}
{section === 'providers' && <ProvidersSection />}
{section === 'models' && <ModelsSection />}
{section === 'context' && <ContextSection />}
{section === 'developer' && <DeveloperSection />}
{isStub(section) && <StubSection id={section} />}
```

`window.planfold.listPlans()` returns `VaultEntry[]` where each entry is
`{ path, relPath, folder, title, status }` (see `src/shared/ipc.ts`). `status`
is a free-form string from the plan's YAML frontmatter; in practice the values
are `'todo'`, `'doing'`, `'done'` (lowercase) but treat unknown values
gracefully. `folder` is `''` for root-level plans.

## Files in scope

- `src/renderer/src/components/settings/SettingsView.tsx` — add `'statistics'`
  to `SectionId`, a nav item, the render arm, and a new `StatisticsSection`
  component.
- `src/renderer/src/settings/planStats.ts` — **new** pure helper that aggregates
  `VaultEntry[]` into stats.
- `src/renderer/src/settings/planStats.test.ts` — **new** unit tests for the helper.
- `src/renderer/src/components/settings/SettingsView.test.tsx` — extend with one
  test that the Statistics nav item renders the section.

## Files explicitly OUT of scope

- `src/main/**`, `src/shared/**`, `src/preload/**` — no IPC/main changes.
- `global.css`, `tailwind.css` — no CSS/token changes.
- Any other Settings section's behavior.

## Steps

### 1. Pure aggregation helper (`src/renderer/src/settings/planStats.ts`)

Create a pure function with no React/DOM imports:

```ts
import type { VaultEntry } from '@shared/ipc'

export interface PlanStats {
  total: number
  /** status (lowercased) -> count, e.g. { todo: 3, doing: 1, done: 5 } */
  byStatus: Record<string, number>
  /** folder -> count; root plans grouped under '' */
  byFolder: Record<string, number>
  /** distinct folder count (excluding the implicit root '') */
  folderCount: number
}

export function computePlanStats(entries: VaultEntry[]): PlanStats {
  const byStatus: Record<string, number> = {}
  const byFolder: Record<string, number> = {}
  for (const e of entries) {
    const status = (e.status || 'unknown').toLowerCase()
    byStatus[status] = (byStatus[status] ?? 0) + 1
    byFolder[e.folder] = (byFolder[e.folder] ?? 0) + 1
  }
  const folderCount = Object.keys(byFolder).filter((f) => f !== '').length
  return { total: entries.length, byStatus, byFolder, folderCount }
}

/** Ordered status rows for display: known statuses first, then the rest. */
export const STATUS_ORDER = ['todo', 'doing', 'done'] as const

export function orderedStatuses(byStatus: Record<string, number>): [string, number][] {
  const known = STATUS_ORDER.filter((s) => byStatus[s] != null).map(
    (s) => [s, byStatus[s]] as [string, number]
  )
  const extra = Object.entries(byStatus)
    .filter(([s]) => !STATUS_ORDER.includes(s as (typeof STATUS_ORDER)[number]))
    .sort((a, b) => a[0].localeCompare(b[0]))
  return [...known, ...extra]
}
```

### 2. Unit tests (`src/renderer/src/settings/planStats.test.ts`)

Use Vitest. Cover: empty input → `{ total: 0, byStatus: {}, byFolder: {}, folderCount: 0 }`;
mixed statuses count correctly and are lowercased; folders counted, root `''`
excluded from `folderCount`; `orderedStatuses` puts todo/doing/done first then
alphabetical extras. Example skeleton:

```ts
import { describe, it, expect } from 'vitest'
import { computePlanStats, orderedStatuses } from './planStats'

describe('computePlanStats', () => {
  it('aggregates status and folder counts', () => {
    const s = computePlanStats([
      { path: 'a', relPath: 'a.md', folder: '', title: 'A', status: 'done' },
      { path: 'b', relPath: 'x/b.md', folder: 'x', title: 'B', status: 'Doing' },
      { path: 'c', relPath: 'x/c.md', folder: 'x', title: 'C', status: 'todo' }
    ])
    expect(s.total).toBe(3)
    expect(s.byStatus).toEqual({ done: 1, doing: 1, todo: 1 })
    expect(s.byFolder).toEqual({ '': 1, x: 2 })
    expect(s.folderCount).toBe(1)
  })
})
```

### 3. `StatisticsSection` component in `SettingsView.tsx`

- Add `'statistics'` to the `SectionId` union.
- Add a nav item to the **Preferences** group (after Context is fine), using an
  iconoir icon already importable from `iconoir-react` — use `Calculator` or
  `StatsReport` (pick one that imports cleanly; `StatsReport` exists in
  iconoir-react). Import it alongside the other icons at the top.
- Add the render arm: `{section === 'statistics' && <StatisticsSection />}`.
- Implement the component: on mount, call `window.planfold.listPlans()` (it
  returns `VaultEntry[]`), store in state, compute stats with `computePlanStats`.
  Render:
  - Title `<h2>Statistics</h2>` + subtitle `<p>An overview of your vault.</p>`
    matching the exact classes used by other sections (`mb-2.5 font-read
    text-[26px] font-semibold leading-[1.15]` for h2; `mb-10 text-[13.5px]
    leading-[1.5] text-ink-soft` for p).
  - A summary row of cards: **Total plans** and **Folders** (`folderCount`).
    Use `rounded-2xl border border-line bg-card p-4` cards in a `flex gap-4`.
  - A **By status** block: for each `orderedStatuses(...)` entry render a row with
    the status label (capitalize first letter) and its count; give `done`
    `text-done`, `doing`/`todo` neutral `text-ink`. A simple proportional bar is a
    nice touch (a `bg-accent-soft` track with a `bg-accent` fill whose width is
    `count/total*100%` via an inline `style={{ width: ... }}` — inline width % is
    allowed since it is data-driven, not a static style).
  - Handle the empty case (`total === 0`) with a friendly
    "No plans yet." message in `text-ink-soft`.
- Keep it a local function component, like `ContextSection`.

### 4. Component test

In `SettingsView.test.tsx`, add a test that mocks `window.planfold.listPlans`
to resolve a small array, clicks the Statistics nav item (find by its label
text), and asserts the total count appears. Follow the existing test setup in
that file for how `window.planfold` is mocked (grep the file; it already mocks
the bridge for other sections). Use `findBy*` / `waitFor` because the data loads
asynchronously.

## Verification (run from the worktree root with pnpm)

1. `pnpm install` (first time in this worktree).
2. `pnpm typecheck` → no errors.
3. `pnpm test` → all green, including the two new test files.
4. `pnpm lint` → clean (or no new violations).
5. `pnpm build` → succeeds.

## Done criteria (machine-checkable)

- `computePlanStats([])` returns `{ total: 0, byStatus: {}, byFolder: {}, folderCount: 0 }`.
- `pnpm typecheck` and `pnpm test` both pass.
- Settings has a **Statistics** nav item that renders total/status/folder
  aggregates from `listPlans()`.

## Test plan

New: `planStats.test.ts` (pure helper, the bulk of coverage). Extend
`SettingsView.test.tsx` with one render test. Model the render test on the
existing section tests in that file.

## Maintenance notes

If a future plan adds new status values or block-derived metadata to
`VaultEntry`, extend `computePlanStats` and `STATUS_ORDER`. This section is a
natural home for future vault analytics (activity over time, average plan size).

## STOP conditions

- If `SettingsView.test.tsx` does NOT already mock `window.planfold`, do not
  invent a global mock pattern — mock `window.planfold.listPlans` locally in
  your new test only (`vi.stubGlobal` or assigning `window.planfold`), and leave
  the file's existing setup untouched. If unsure, report back.
- If `StatsReport`/`Calculator` are not exported by the installed `iconoir-react`
  version, pick any icon that IS exported (the import must compile) and proceed.
