# Plan 114 — Quick-open palette (Cmd/Ctrl-K plan switcher)

**Planned at:** `4083372` · **Priority:** P2 · **Effort:** M · **Risk:** LOW · **Depends on:** —

## Why

As a vault grows, the only way to a plan is scrolling the tree. This adds a
**quick-open command palette** (Cmd/Ctrl-K) — a centered modal with a fuzzy
filter over plan titles; Up/Down to move, Enter to open, Esc to close. It is
renderer-only and reuses the already-loaded `entries: VaultEntry[]` and the
existing `openPlan(path)` callback in `App.tsx`. It also registers a new
keyboard shortcut so it shows up in the Keyboard Shortcuts dialog.

## Stack / conventions (match these)

- React 18 + TS + Tailwind v4 + Vitest. Package manager **pnpm**.
- Keyboard shortcuts are registry-driven: `src/renderer/src/shortcuts/registry.ts`
  defines the `ShortcutId` union + `SHORTCUTS` array + `eventMatchesBinding`;
  `src/renderer/src/shortcuts/useKeyboardShortcuts.ts` is the global hook that
  maps ids → handlers (read it to see how `App.tsx` passes handlers). The
  Keyboard Shortcuts dialog renders from `SHORTCUTS`.
- Styling: **Tailwind utilities only**, existing tokens, no `global.css`, no
  `dark:`. Reuse the `@ui` `Dialog` primitives (see `KeyboardShortcutsDialog.tsx`)
  for the modal shell so focus-trap/escape/overlay come for free.
- Tests co-located; `.tsx` jsdom. Aliases `@shared`, `@ui`.

## Current state

`App.tsx` holds `const [entries, setEntries] = useState<VaultEntry[]>([])`
(line ~69) and:

```tsx
const openPlan = useCallback(async (path: string): Promise<void> => {
  // background generation keeps running; we just change what is shown
  setSelectedPath(path)
  setRaw(await window.planfold.readPlan(path))
}, [])
```

`VaultEntry = { path, relPath, folder, title, status }`. A
`<KeyboardShortcutsDialog open={shortcutsOpen} … />` is rendered near the end of
the JSX; add the palette next to it. `useKeyboardShortcuts` is already wired in
`App.tsx` with handlers for the existing shortcut ids.

`registry.ts` `ShortcutId` union currently:
`'new-plan' | 'focus-composer' | 'submit-composer' | 'open-settings' |
'show-shortcuts' | 'toggle-theme' | 'cancel'`.

## Files in scope

- `src/renderer/src/shortcuts/registry.ts` — add `'quick-open'` to `ShortcutId`
  and a `SHORTCUTS` entry (`{ key: 'k', mod: true }`, category `'Navigation'`,
  description `'Quick-open a plan'`, `global: true`).
- `src/renderer/src/components/QuickOpen.tsx` — **new** palette component.
- `src/renderer/src/components/QuickOpen.test.tsx` — **new** tests.
- `src/renderer/src/components/quickOpenFilter.ts` — **new** pure fuzzy/substring
  filter+rank helper (so ranking is unit-testable without the DOM).
- `src/renderer/src/components/quickOpenFilter.test.ts` — **new** tests.
- `src/renderer/src/App.tsx` — palette open state, register the `quick-open`
  handler, render `<QuickOpen … />`.
- `src/renderer/src/shortcuts/registry.test.ts` — add an assertion for the new
  binding if the file enumerates ids (keep existing tests passing).

## Files explicitly OUT of scope

- `VaultTree.tsx` / the sidebar — unchanged.
- No IPC / main changes (uses already-loaded `entries`).
- No `global.css` / token changes.

## Steps

### 1. Filter helper (`quickOpenFilter.ts`)

A pure, dependency-free ranked filter:

```ts
import type { VaultEntry } from '@shared/ipc'

export interface QuickOpenItem {
  path: string
  title: string
  folder: string
}

/** Subsequence (fuzzy) match of `query` against `title` (case-insensitive). */
export function fuzzyMatch(query: string, title: string): boolean {
  const q = query.toLowerCase()
  const t = title.toLowerCase()
  let i = 0
  for (const ch of t) { if (i < q.length && ch === q[i]) i++ }
  return i === q.length
}

/** Filter + rank entries by a query. Empty query returns all, original order. */
export function filterPlans(entries: VaultEntry[], query: string): QuickOpenItem[] {
  const items = entries.map((e) => ({ path: e.path, title: e.title, folder: e.folder }))
  const q = query.trim()
  if (!q) return items
  const scored = items
    .map((it) => ({ it, score: scoreMatch(q, it.title) }))
    .filter((s) => s.score >= 0)
    .sort((a, b) => b.score - a.score || a.it.title.localeCompare(b.it.title))
  return scored.map((s) => s.it)
}

/** Higher is better; -1 means no match. Prefix > word-start > substring > fuzzy. */
export function scoreMatch(query: string, title: string): number {
  const q = query.toLowerCase()
  const t = title.toLowerCase()
  if (t.startsWith(q)) return 100
  const idx = t.indexOf(q)
  if (idx === 0) return 100
  if (idx > 0) return /\s/.test(t[idx - 1]) ? 70 : 40
  return fuzzyMatch(q, t) ? 10 : -1
}
```

Test all four ranking tiers + empty query passthrough + no-match exclusion.

### 2. `QuickOpen.tsx`

Props: `{ open: boolean; onOpenChange: (o: boolean) => void; entries: VaultEntry[];
onSelect: (path: string) => void }`.
- Use the `@ui` Dialog shell (mirror `KeyboardShortcutsDialog`), but render a
  search `input` (autofocus when opened) at the top and a results list below.
- Local `query` state; `const results = useMemo(() => filterPlans(entries, query),
  [entries, query])`. Reset `query` and the highlighted index to 0 whenever
  `open` flips to true.
- Highlighted index state; clamp to `results.length - 1`. ArrowDown/ArrowUp move
  it (with wrap or clamp — your call), Enter calls `onSelect(results[idx].path)`
  then `onOpenChange(false)`, Escape closes (Dialog handles Esc; also handle it
  on the input to be safe). Clicking a row selects it.
- Each row shows the `title` (truncated) and a muted `folder` (if non-empty);
  highlighted row gets `bg-accent-soft text-accent`. Empty results show
  "No matching plans." in `text-ink-soft`.
- All Tailwind utilities + existing tokens. Keep it ~120 lines.

### 3. Wire into `App.tsx`

- `const [quickOpen, setQuickOpen] = useState(false)`.
- Add the `quick-open` handler to the object passed to `useKeyboardShortcuts`
  (match how the other handlers are passed — read the current call site):
  `() => setQuickOpen(true)`.
- Render near `<KeyboardShortcutsDialog … />`:
  ```tsx
  <QuickOpen
    open={quickOpen}
    onOpenChange={setQuickOpen}
    entries={entries}
    onSelect={(p) => { void openPlan(p); setView('workspace') }}
  />
  ```
  (`setView('workspace')` ensures selecting from the palette while in Settings
  returns to the workspace — `setView` already exists.)
- Import `QuickOpen`.

### 4. Registry

Add `'quick-open'` to `ShortcutId` and the `SHORTCUTS` entry described above.
Ensure `KeyboardShortcutsDialog` (which renders from `SHORTCUTS`) now lists it —
no change needed there if it maps over the array; just verify the test still
passes / update its snapshot/count if it asserts a fixed number.

### 5. Tests

- `quickOpenFilter.test.ts` — pure ranking (above).
- `QuickOpen.test.tsx` — render `open` with a few entries, type a query, assert
  matching titles show and non-matching hide; ArrowDown + Enter calls `onSelect`
  with the highlighted path and fires `onOpenChange(false)`. Mirror the harness in
  `KeyboardShortcutsDialog.test.tsx`.

## Verification (pnpm, worktree root)

1. `pnpm install`
2. `pnpm typecheck` → clean
3. `pnpm test` → all green incl. new tests; existing shortcut/dialog tests pass
4. `pnpm lint` → clean
5. `pnpm build` → succeeds

## Done criteria

- `filterPlans`/`scoreMatch` rank prefix > word-start > substring > fuzzy and
  exclude non-matches (covered by tests).
- Cmd/Ctrl-K opens a working palette; typing filters; Enter opens the highlighted
  plan; the shortcut appears in the Keyboard Shortcuts dialog.
- `pnpm typecheck` + `pnpm test` pass.

## Maintenance notes

If global generation/streaming should be reachable too, the palette could later
include actions ("New plan", "Open settings") alongside plans — keep the items
list a tagged union if you extend it. Today it is plans-only.

## STOP conditions

- If `useKeyboardShortcuts` is structured so that adding a handler requires a
  signature change rippling into other files, read it fully first and add the
  `quick-open` id following the exact pattern of an existing global shortcut
  (e.g. `open-settings`). Do not refactor the hook. If a non-trivial refactor
  seems required, STOP and report.
