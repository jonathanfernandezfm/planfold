# Plan 008: Full-screen Settings page (left section nav + right content)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat c7dd24c..HEAD -- src/renderer/src/App.tsx src/renderer/src/components/Composer.tsx src/renderer/src/theme/useTheme.ts src/renderer/src/theme/global.css src/shared/agent.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts below against the live code before proceeding; on a
> material mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: MED
- **Depends on**: none (plan 005 already shipped the inert Settings button this plan wires up)
- **Category**: feature (settings UI + settings store)
- **Planned at**: commit `c7dd24c`, 2026-06-25 (re-verified at `c7dd24c` — drift
  since the original `5a1025e` is non-overlapping with this plan's edits: per-block
  Ask-AI CSS appended at `global.css` EOF, an unrelated `onSetStatus` prop on
  `WorkspaceHeader` in `App.tsx`, and the Help button is now wrapped in a
  `DropdownMenu` by plan 009. None touch the `loadGenDefaults` / `askAi` regions
  or the Settings button. Excerpts below reflect the current code.)

## Why this matters

Today the Settings button pinned to the nav-rail footer (plan 005) is inert:
clicking it does nothing. Meanwhile the app's few user preferences are scattered
and duplicated — the default model/effort/context-dirs live in `localStorage`
key `planfold.genDefaults`, which is read by **two copies of the same loader**
(`loadDefaults` in `Composer.tsx:33` and `loadGenDefaults` in `App.tsx:24`),
and the theme lives under a separate `planfold.theme` key with its own hook.

This plan delivers a **full-screen Settings page** (left section nav + right
content panel, taking over the whole window when active), wires up the existing
Settings button to open it, and introduces a single typed `useSettings` store
that becomes the one source of truth for generation defaults. The sections that
need deeper backend work (Developer mode, API keys/CLIs, Account, Integrations,
Experimentals — per `docs/to-do.md`) are included in the nav as clearly-marked
"Coming soon" stubs so the structure is in place for future plans without
inventing dead controls. The four sections that already have backing storage
(General/vault, Appearance/theme, Models, Context dirs) ship fully working.

## Current state

### File roles

| File                                                         | Role                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/renderer/src/App.tsx`                                   | Top-level shell. Renders `.app` → `.rail` + `.stage`. Owns vault state, the `askAi` flow, and the inert Settings button in `.rail-footer`. **In scope** — add a `view` state, render `<SettingsView>` when active, consume `useSettings` for `askAi`. |
| `src/renderer/src/components/Composer.tsx`                   | Command bar. Defines `MODELS`/`EFFORTS` inline and its own `loadDefaults()` reading `planfold.genDefaults`. **In scope** — extract constants, seed from `useSettings`, stop writing to localStorage.                                                  |
| `src/renderer/src/theme/useTheme.ts`                         | `useTheme()` hook owning `planfold.theme` + the `<html data-theme>` side effect. **Out of scope (unchanged)** — the Appearance section _consumes_ it, does not modify it.                                                                             |
| `src/renderer/src/theme/global.css`                          | All design tokens + unlayered hand-written CSS. **In scope** — add the settings-page CSS.                                                                                                                                                             |
| `src/renderer/src/models.ts`                                 | **CREATE.** Shared `MODELS` / `EFFORTS` / defaults / `modelLabel`.                                                                                                                                                                                    |
| `src/renderer/src/settings/useSettings.ts`                   | **CREATE.** Typed `Settings` + `useSettings()` hook (localStorage-backed, migrates `planfold.genDefaults`).                                                                                                                                           |
| `src/renderer/src/settings/useSettings.test.ts`              | **CREATE.** Tests for the hook.                                                                                                                                                                                                                       |
| `src/renderer/src/components/settings/SettingsView.tsx`      | **CREATE.** Full-screen shell + all section components (co-located).                                                                                                                                                                                  |
| `src/renderer/src/components/settings/SettingsView.test.tsx` | **CREATE.** Tests for the shell + nav + working sections.                                                                                                                                                                                             |
| `src/renderer/src/App.test.tsx`                              | Existing renderer tests. **In scope** — add one test that the Settings button opens the page.                                                                                                                                                         |
| `src/shared/agent.ts`                                        | Defines `Effort` (`'low'\|'medium'\|'high'\|'xhigh'\|'max'`). **Out of scope** — import the type only.                                                                                                                                                |

### Path aliases (confirmed in `tsconfig.web.json:15-19`)

- `@shared/*` → `src/shared/*`
- `@ui` → `src/renderer/src/ui/index.ts`

Local renderer modules use **relative** imports (e.g. `'./components/Composer'`,
`'../models'`). Match that — do not invent new aliases.

### The inert Settings button — `src/renderer/src/App.tsx:293-327`

The Settings button (lines 294-303) still has **no `onClick`** — this plan wires
it up. The Help button beside it has since been wrapped in a `DropdownMenu` by
plan 009 (already present in the working tree); leave that block untouched.

```tsx
<div className="rail-footer">
  <Button
    type="button"
    variant="ghost"
    size="icon"
    className="rail-foot-btn"
    aria-label="Settings"
    title="Settings"
  >
    <Settings width={16} height={16} aria-hidden />
  </Button>
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="rail-foot-btn"
        aria-label="Help"
        title="Help"
      >
        <HelpCircle width={16} height={16} aria-hidden />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent side="top" align="start" sideOffset={6}>
      <DropdownMenuItem>Keyboard shortcuts</DropdownMenuItem>
      <DropdownMenuItem>Documentation</DropdownMenuItem>
      <DropdownMenuItem>Feedback</DropdownMenuItem>
      <DropdownMenuSeparator />
      <div className="px-2.5 pt-1 text-[11px] text-[var(--ink-soft)]">Planfold v{APP_VERSION}</div>
    </DropdownMenuContent>
  </DropdownMenu>
</div>
```

The `Help` dropdown is **out of scope** — do not modify it (see plan 009).

### The duplicated defaults loader — `src/renderer/src/App.tsx:32-46`

```tsx
function loadGenDefaults(): { model: string; effort: Effort; contextDirs: string[] } {
  try {
    const d = JSON.parse(localStorage.getItem('planfold.genDefaults') ?? '') as Partial<{
      model: string
      effort: Effort
      contextDirs: string[]
    }>
    return {
      model: d.model ?? 'claude-opus-4-8',
      effort: d.effort ?? 'medium',
      contextDirs: d.contextDirs ?? []
    }
  } catch {
    return { model: 'claude-opus-4-8', effort: 'medium', contextDirs: [] }
  }
}
```

It is consumed only in `askAi` — `src/renderer/src/App.tsx:167-185`:

```tsx
const askAi = async (instruction: string, focus: string): Promise<void> => {
  if (!selectedPath) return
  if (generatingPath !== null) return
  const trimmed = instruction.trim()
  if (!trimmed) return
  const d = loadGenDefaults()
  const contextDirs = d.contextDirs.length ? d.contextDirs : vaultDir ? [vaultDir] : []
  setStreamModel(d.model)
  setReviseFallback(raw)
  setGeneratingPath(selectedPath)
  await gen.start({
    task: buildScopedTask(trimmed, focus),
    mode: 'revise',
    currentPlan: raw,
    model: d.model,
    effort: d.effort,
    contextDirs
  })
}
```

This plan deletes `loadGenDefaults` and reads from `useSettings()` instead.

### The Composer's own copy + persistence — `src/renderer/src/components/Composer.tsx:22-40`

```tsx
const MODELS = [
  { id: 'claude-opus-4-8', label: 'Opus 4.8' },
  { id: 'claude-sonnet-4-6', label: 'Sonnet 4.6' },
  { id: 'claude-haiku-4-5-20251001', label: 'Haiku 4.5' }
]
const EFFORTS: Effort[] = ['low', 'medium', 'high', 'xhigh', 'max']
const DEFAULTS_KEY = 'planfold.genDefaults'

function modelLabel(id: string): string {
  return MODELS.find((m) => m.id === id)?.label ?? id
}
function loadDefaults(): { model: string; effort: Effort; contextDirs: string[] } {
  try {
    const d = JSON.parse(localStorage.getItem(DEFAULTS_KEY) ?? '') as Partial<ComposerConfig>
    return {
      model: d.model ?? 'claude-opus-4-8',
      effort: d.effort ?? 'medium',
      contextDirs: d.contextDirs ?? []
    }
  } catch {
    return { model: 'claude-opus-4-8', effort: 'medium', contextDirs: [] }
  }
}
```

And it persists on submit — `src/renderer/src/components/Composer.tsx:80-85`:

```tsx
const submit = (): void => {
  if (!canSubmit) return
  localStorage.setItem(DEFAULTS_KEY, JSON.stringify({ model, effort, contextDirs }))
  onSubmit({ task: trimmed, model, effort, contextDirs })
  setTask('')
}
```

**Behavior change (intended):** after this plan, the Composer no longer
persists its in-bar model/effort/context choices. Those become _per-generation
overrides_; the **Settings page** is the only place defaults are set. This is
cleaner (a one-off override no longer silently becomes the global default) and
removes the duplicated loader + the two-writer bug surface. The legacy
`planfold.genDefaults` key is read **once** for migration by `useSettings`.

### Theme hook — `src/renderer/src/theme/useTheme.ts` (unchanged)

```tsx
type Theme = 'light' | 'dark'
export function useTheme(): { theme: Theme; setTheme: (t: Theme) => void } { ... }
```

The Appearance section calls `useTheme()` and renders a Light/Dark segmented
control. Do **not** add a `'system'` option here — that would require listening
to `matchMedia` changes and is out of scope (note it as a follow-up).

### Styling conventions (read before writing CSS)

From plan 001/005, documented and still true: `global.css` is **unlayered**, and
Tailwind utilities live in `layer(utilities)`. **Unlayered CSS always beats
layered CSS regardless of specificity.** That is why all app chrome is styled
via classes in `global.css` using design tokens, not Tailwind utility classes.
The settings page must follow the same rule: drive appearance from `global.css`
classes that reference tokens (`--rail-bg`, `--hover-bg`, `--accent-soft`,
`--line`, `--code-bg`, `--subtle-bg`, `--ink`, `--ink-soft`, `--paper`, `--card`,
`--accent`). Doing so gives correct dark-mode colors for free — every token is
re-mapped under `html[data-theme="dark"]` (`global.css:281-323`).

### Available UI primitives (import from `@ui`)

`Button`, `DropdownMenu`(+`Trigger`/`Content`/`Item`), `Popover`(+`Trigger`/
`Content`), `ToggleGroup`(+`Item`), `Checkbox`, `Label`, `TextField`, `Textarea`,
`Dialog`, `Tooltip`. See `src/renderer/src/ui/index.ts:1-14` for the full export
list. The Composer (`Composer.tsx:107-164`) is the best exemplar of a
DropdownMenu + Popover layout — mirror its patterns.

### Icons — `iconoir-react`

`Settings`, `Plus`, `Folder`, `HelpCircle` are confirmed exports (used today).
For the settings nav you will use a few more. **Verify each name resolves via
`npm run typecheck` after Step 1; if any is missing, see the STOP condition.**

## Commands you will need

This project uses **npm** (lockfile is `package-lock.json`). Run from the repo
root `E:\development\projects\planfold`.

| Purpose   | Command             | Expected on success          |
| --------- | ------------------- | ---------------------------- |
| Typecheck | `npm run typecheck` | exit 0, no errors            |
| Tests     | `npm test`          | all pass                     |
| Build     | `npm run build`     | completes, no errors         |
| Dev       | `npm run dev`       | app opens, no console errors |

## Scope

**In scope** (the only files you may create or modify):

- `src/renderer/src/models.ts` (create)
- `src/renderer/src/settings/useSettings.ts` (create)
- `src/renderer/src/settings/useSettings.test.ts` (create)
- `src/renderer/src/components/settings/SettingsView.tsx` (create)
- `src/renderer/src/components/settings/SettingsView.test.tsx` (create)
- `src/renderer/src/App.tsx` (wire button, add view state, consume `useSettings`)
- `src/renderer/src/components/Composer.tsx` (extract constants, consume `useSettings`, drop localStorage write)
- `src/renderer/src/theme/global.css` (add settings CSS)
- `src/renderer/src/App.test.tsx` (add one navigation test)
- `docs/plans/README.md` (update this plan's status row)

**Out of scope** (do NOT touch, even though they look related):

- `src/renderer/src/theme/useTheme.ts` — Appearance section consumes it; do not modify its logic or add a `'system'` theme.
- The `Help` rail button — leave it inert. A help surface is a separate plan.
- Any main-process / preload / IPC changes. Vault path display reuses the existing `getVault`/`pickVault` IPC (`src/shared/ipc.ts:13-14`). Do **not** add new IPC channels, a keychain store, CLI detection, or account/auth — those are future plans (the stubs exist precisely to stage them).
- `src/renderer/src/components/VaultTree.tsx`, `PlanDocument.tsx`, `StreamingPlanView.tsx`, `WorkspaceHeader.tsx`, and the `ui/` primitives — do not modify.
- The plan-format / agent code under `src/shared/`.

## Git workflow

- Branch: `feat/settings-page`
- Commit style: conventional commits (matches `git log`, e.g.
  `feat(settings): add full-screen settings page with section nav`).
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1 — Create `src/renderer/src/models.ts`

This becomes the single home for the model/effort constants currently duplicated
in `Composer.tsx`. Create the file with exactly:

```ts
import type { Effort } from '@shared/agent'

export const MODELS = [
  { id: 'claude-opus-4-8', label: 'Opus 4.8' },
  { id: 'claude-sonnet-4-6', label: 'Sonnet 4.6' },
  { id: 'claude-haiku-4-5-20251001', label: 'Haiku 4.5' }
] as const

export const DEFAULT_MODEL = 'claude-opus-4-8'
export const DEFAULT_EFFORT: Effort = 'medium'
export const EFFORTS: Effort[] = ['low', 'medium', 'high', 'xhigh', 'max']

export function modelLabel(id: string): string {
  return MODELS.find((m) => m.id === id)?.label ?? id
}
```

Keep the `id`/`label` values **identical** to the current `Composer.tsx:22-26`
literals — `Composer.test.tsx:40-44` queries the `Opus 4.8` / `Sonnet 4.6`
labels by name and will break if they change.

**Verify**: `npm run typecheck` → exit 0 (also confirms `Effort` resolves).

### Step 2 — Create `src/renderer/src/settings/useSettings.ts`

The new single source of truth for generation defaults. Create:

```ts
import { useCallback, useState } from 'react'
import type { Effort } from '@shared/agent'
import { DEFAULT_MODEL, DEFAULT_EFFORT } from '../models'

export interface Settings {
  defaultModel: string
  defaultEffort: Effort
  defaultContextDirs: string[]
}

export const SETTINGS_KEY = 'planfold.settings'
const LEGACY_KEY = 'planfold.genDefaults'

export const DEFAULT_SETTINGS: Settings = {
  defaultModel: DEFAULT_MODEL,
  defaultEffort: DEFAULT_EFFORT,
  defaultContextDirs: []
}

/** One-time migration of the pre-plan-008 `planfold.genDefaults` key. */
function readLegacy(): Partial<Settings> {
  try {
    const d = JSON.parse(localStorage.getItem(LEGACY_KEY) ?? '') as Partial<{
      model: string
      effort: Effort
      contextDirs: string[]
    }>
    return {
      ...(d.model != null ? { defaultModel: d.model } : null),
      ...(d.effort != null ? { defaultEffort: d.effort } : null),
      ...(d.contextDirs != null ? { defaultContextDirs: d.contextDirs } : null)
    }
  } catch {
    return {}
  }
}

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (raw) return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) }
  } catch {
    /* fall through to legacy */
  }
  return { ...DEFAULT_SETTINGS, ...readLegacy() }
}

export function useSettings(): {
  settings: Settings
  update: (patch: Partial<Settings>) => void
} {
  const [settings, setSettings] = useState<Settings>(loadSettings)

  const update = useCallback((patch: Partial<Settings>): void => {
    setSettings((prev) => {
      const next = { ...prev, ...patch }
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(next))
      } catch {
        /* ignore quota / private-mode errors */
      }
      return next
    })
  }, [])

  return { settings, update }
}
```

Notes:

- `loadSettings` runs in `useState`'s lazy initializer, so it reads once on
  mount (mirrors how `useTheme` works).
- Spread-merging `null`-guarded partials avoids `undefined` clobbering defaults
  if the legacy payload is half-populated.
- `update` merges a patch and persists synchronously.

**Verify**: `npm run typecheck` → exit 0.

### Step 3 — Create `src/renderer/src/settings/useSettings.test.ts`

Model after the existing `src/main/config.test.ts` (vitest, `beforeEach` clears
storage). Cover: defaults when empty, patch + persist, migration from legacy
key, and that legacy is ignored once the new key exists.

```ts
import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useSettings, SETTINGS_KEY, DEFAULT_SETTINGS } from './useSettings'

beforeEach(() => {
  localStorage.clear()
})

describe('useSettings', () => {
  it('returns defaults when nothing is stored', () => {
    const { result } = renderHook(() => useSettings())
    expect(result.current.settings).toEqual(DEFAULT_SETTINGS)
  })

  it('persists a patch and reads it back on next mount', () => {
    const { result } = renderHook(() => useSettings())
    act(() => result.current.update({ defaultModel: 'claude-sonnet-4-6' }))
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}')).toMatchObject({
      defaultModel: 'claude-sonnet-4-6'
    })
    const { result: second } = renderHook(() => useSettings())
    expect(second.current.settings.defaultModel).toBe('claude-sonnet-4-6')
  })

  it('migrates the legacy planfold.genDefaults key on first read', () => {
    localStorage.setItem(
      'planfold.genDefaults',
      JSON.stringify({ model: 'claude-haiku-4-5-20251001', effort: 'high', contextDirs: ['/r'] })
    )
    const { result } = renderHook(() => useSettings())
    expect(result.current.settings).toEqual({
      defaultModel: 'claude-haiku-4-5-20251001',
      defaultEffort: 'high',
      defaultContextDirs: ['/r']
    })
  })

  it('prefers the new key over the legacy key when both exist', () => {
    localStorage.setItem('planfold.genDefaults', JSON.stringify({ model: 'legacy' }))
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ defaultModel: 'new' }))
    const { result } = renderHook(() => useSettings())
    expect(result.current.settings.defaultModel).toBe('new')
  })
})
```

`renderHook` is exported by `@testing-library/react` (already a dependency;
used transitively by the existing component tests' React Testing Library).

**Verify**: `npm test -- useSettings` → 4 tests pass.

### Step 4 — Refactor `Composer.tsx` to consume `useSettings`

This removes the duplicated loader and the localStorage write. Make these edits
to `src/renderer/src/components/Composer.tsx`:

**4a.** Replace the inline constants/loader (`Composer.tsx:22-40`, the `MODELS`,
`EFFORTS`, `DEFAULTS_KEY`, `modelLabel`, `loadDefaults` block) with imports:

```ts
import { useSettings } from '../settings/useSettings'
import { MODELS, EFFORTS, modelLabel } from '../models'
```

(Keep the existing `import type { Effort } from '@shared/agent'` line.)

**4b.** Inside the component, replace the `loadDefaults()` effect
(`Composer.tsx:57-62`) with a read from the hook:

```ts
const { settings } = useSettings()

useEffect(() => {
  setModel(settings.defaultModel)
  setEffort(settings.defaultEffort)
  setContextDirs(settings.defaultContextDirs)
}, [settings.defaultModel, settings.defaultEffort, settings.defaultContextDirs])
```

**4c.** In `submit` (`Composer.tsx:80-85`), **delete** the
`localStorage.setItem(DEFAULTS_KEY, ...)` line. The submit becomes:

```ts
const submit = (): void => {
  if (!canSubmit) return
  onSubmit({ task: trimmed, model, effort, contextDirs })
  setTask('')
}
```

The `DEFAULTS_KEY` reference is now gone — ensure no stray uses remain.

Why these deps in the effect: the settings object identity changes on each
`update`, so depending on the primitive fields (not `settings` itself) avoids
re-running when an unrelated field changes. The Composer's local `model`/
`effort`/`contextDirs` state stays the source for the current bar; it re-seeds
if the user changes a default in Settings and returns (the workspace, including
the Composer, unmounts while Settings is open, so it re-mounts and re-seeds
cleanly).

**Verify**: `npm run typecheck` → exit 0. Then `npm test -- Composer` → all
existing Composer tests still pass (defaults are unchanged; no test asserts
post-submit persistence).

### Step 5 — Create the `SettingsView` component

Create `src/renderer/src/components/settings/SettingsView.tsx`. It is the
full-screen shell (header with back arrow + a left section nav + the active
section's content panel). Co-locate the section components in this same file —
they are small and share imports.

Use this exact shape for the **shell + nav** (the load-bearing part):

```tsx
import { useEffect, useState } from 'react'
import type { JSX } from 'react'
import { ArrowLeft } from 'iconoir-react'
import { useSettings } from '../../settings/useSettings'
import { useTheme } from '../../theme/useTheme'
import { MODELS, EFFORTS, modelLabel } from '../../models'
import {
  Button,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem
} from '@ui'

type SectionId =
  | 'general'
  | 'appearance'
  | 'models'
  | 'context'
  | 'developer'
  | 'integrations'
  | 'account'
  | 'experimentals'

interface NavItem {
  id: SectionId
  label: string
  icon: JSX.Element
  stub?: boolean
}

// Section nav definition is grouped into "General", "Preferences", "Advanced".
// `stub: true` items render the Coming-soon panel and are not clickable into
// active state (they can be selected to show the stub, but do nothing else).
const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: 'General',
    items: [
      { id: 'general', label: 'General', icon: <Settings width={16} height={16} aria-hidden /> }
    ]
  },
  {
    group: 'Preferences',
    items: [
      { id: 'appearance', label: 'Appearance', icon: <Sun width={16} height={16} aria-hidden /> },
      {
        id: 'models',
        label: 'Models & generation',
        icon: <Cpu width={16} height={16} aria-hidden />
      },
      {
        id: 'context',
        label: 'Default context',
        icon: <Folder width={16} height={16} aria-hidden />
      }
    ]
  },
  {
    group: 'Advanced',
    items: [
      {
        id: 'developer',
        label: 'Developer',
        icon: <Code width={16} height={16} aria-hidden />,
        stub: true
      },
      {
        id: 'integrations',
        label: 'Integrations',
        icon: <Plug width={16} height={16} aria-hidden />,
        stub: true
      },
      {
        id: 'account',
        label: 'Account',
        icon: <User width={16} height={16} aria-hidden />,
        stub: true
      },
      {
        id: 'experimentals',
        label: 'Experimentals',
        icon: <Flask width={16} height={16} aria-hidden />,
        stub: true
      }
    ]
  }
]

export interface SettingsViewProps {
  vaultDir: string | null
  onChangeVault: () => void
  onBack: () => void
}

export function SettingsView({ vaultDir, onChangeVault, onBack }: SettingsViewProps): JSX.Element {
  const [section, setSection] = useState<SectionId>('general')

  // Esc returns to the workspace, mirroring the back arrow.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onBack()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onBack])

  return (
    <div className="settings-root">
      <header className="settings-header">
        <button
          type="button"
          className="settings-back"
          onClick={onBack}
          aria-label="Back to workspace"
        >
          <ArrowLeft width={16} height={16} aria-hidden />
          Back
        </button>
        <span className="settings-title">Settings</span>
      </header>
      <div className="settings-body">
        <nav className="settings-nav" aria-label="Settings sections">
          {NAV.map((grp) => (
            <div key={grp.group}>
              <div className="settings-nav-sec">{grp.group}</div>
              {grp.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={
                    'settings-nav-item' +
                    (section === item.id ? ' on' : '') +
                    (item.stub ? ' disabled' : '')
                  }
                  aria-current={section === item.id ? 'true' : undefined}
                  onClick={() => setSection(item.id)}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.stub && <span className="badge">Soon</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <main className="settings-content">
          <div className="settings-panel">
            {section === 'general' && (
              <GeneralSection vaultDir={vaultDir} onChangeVault={onChangeVault} />
            )}
            {section === 'appearance' && <AppearanceSection />}
            {section === 'models' && <ModelsSection />}
            {section === 'context' && <ContextSection />}
            {isStub(section) && <StubSection id={section} />}
          </div>
        </main>
      </div>
    </div>
  )
}

function isStub(id: SectionId): boolean {
  return id === 'developer' || id === 'integrations' || id === 'account' || id === 'experimentals'
}
```

Then add the section components below it in the same file. Each uses the
`.setting-row` / `.setting-row-info` / `.setting-row-control` classes from Step 7.

**GeneralSection** — shows the vault path (read-only) + a "Change…" button that
calls `onChangeVault` (which is `App.pickVault`, already wired to the OS dialog
via `IPC.pickVault`):

```tsx
function GeneralSection({
  vaultDir,
  onChangeVault
}: {
  vaultDir: string | null
  onChangeVault: () => void
}): JSX.Element {
  return (
    <>
      <h2 className="settings-panel-h">General</h2>
      <p className="settings-panel-sub">Where your plans live on disk.</p>
      <div className="setting-row">
        <div className="setting-row-info">
          <div className="setting-row-label">Vault folder</div>
          <div className="setting-row-desc">Plans are stored as .md files in this folder.</div>
          {vaultDir ? (
            <div className="settings-path" style={{ marginTop: 8 }}>
              {vaultDir}
            </div>
          ) : (
            <div className="setting-row-desc" style={{ marginTop: 8 }}>
              No vault selected.
            </div>
          )}
        </div>
        <div className="setting-row-control">
          <Button variant="ghost" size="sm" onClick={onChangeVault}>
            Change…
          </Button>
        </div>
      </div>
    </>
  )
}
```

**AppearanceSection** — Light/Dark segmented control bound to `useTheme`:

```tsx
function AppearanceSection(): JSX.Element {
  const { theme, setTheme } = useTheme()
  const opts: { id: 'light' | 'dark'; label: string }[] = [
    { id: 'light', label: 'Light' },
    { id: 'dark', label: 'Dark' }
  ]
  return (
    <>
      <h2 className="settings-panel-h">Appearance</h2>
      <p className="settings-panel-sub">How Planfold looks.</p>
      <div className="setting-row">
        <div className="setting-row-info">
          <div className="setting-row-label">Theme</div>
          <div className="setting-row-desc">
            Choose light or dark. (System theme is coming later.)
          </div>
        </div>
        <div className="setting-row-control">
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
        </div>
      </div>
    </>
  )
}
```

**ModelsSection** — default model (DropdownMenu, mirroring Composer's) + default
effort (segmented control of `EFFORTS`), both bound to `useSettings().update`:

```tsx
function ModelsSection(): JSX.Element {
  const { settings, update } = useSettings()
  return (
    <>
      <h2 className="settings-panel-h">Models &amp; generation</h2>
      <p className="settings-panel-sub">
        Defaults used when starting a new plan or asking the AI to revise.
      </p>
      <div className="setting-row">
        <div className="setting-row-info">
          <div className="setting-row-label">Default model</div>
          <div className="setting-row-desc">
            The planning model selected by default in the composer.
          </div>
        </div>
        <div className="setting-row-control">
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
        </div>
      </div>
      <div className="setting-row">
        <div className="setting-row-info">
          <div className="setting-row-label">Default thinking effort</div>
          <div className="setting-row-desc">Higher effort is slower but more thorough.</div>
        </div>
        <div className="setting-row-control">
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
        </div>
      </div>
    </>
  )
}
```

**ContextSection** — lists `settings.defaultContextDirs` with remove buttons +
an "Add folder…" button that calls `window.planfold.pickDirectory()` (the same
IPC the Composer's `+ Context` popover uses — `Composer.tsx:72-76`). Add before
removing; dedupe. Persist each change via `update`:

```tsx
function ContextSection(): JSX.Element {
  const { settings, update } = useSettings()
  const dirs = settings.defaultContextDirs

  const addDir = async (): Promise<void> => {
    const dir = await window.planfold.pickDirectory()
    if (dir && !dirs.includes(dir)) update({ defaultContextDirs: [...dirs, dir] })
  }
  const removeDir = (dir: string): void =>
    update({ defaultContextDirs: dirs.filter((d) => d !== dir) })

  return (
    <>
      <h2 className="settings-panel-h">Default context</h2>
      <p className="settings-panel-sub">Folders attached to every new plan by default.</p>
      <div className="setting-row" style={{ alignItems: 'stretch' }}>
        <div className="setting-row-info">
          {dirs.length === 0 ? (
            <div className="setting-row-desc">
              No default context folders. The vault is always included when this is empty.
            </div>
          ) : (
            dirs.map((d) => (
              <div key={d} className="settings-dir-row">
                <span className="settings-dir-path">{d}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${d}`}
                  onClick={() => removeDir(d)}
                >
                  ×
                </Button>
              </div>
            ))
          )}
        </div>
        <div className="setting-row-control">
          <Button variant="ghost" size="sm" onClick={addDir}>
            Add folder…
          </Button>
        </div>
      </div>
    </>
  )
}
```

**StubSection** — a single panel used for the four "Soon" sections. It names
the planned capabilities (drawn from `docs/to-do.md`) so the structure is
honest about what is deferred:

```tsx
const STUB_COPY: Record<string, { title: string; planned: string[] }> = {
  developer: {
    title: 'Developer',
    planned: [
      'Developer mode toggle',
      'Branch & repository selection',
      'Advanced agent configuration'
    ]
  },
  integrations: {
    title: 'Integrations',
    planned: ['ADO / Confluence / Jira', 'Knowledge bases', 'External source attach']
  },
  account: {
    title: 'Account',
    planned: ['Sign-in & profile', 'Sync preferences', 'Entitlements']
  },
  experimentals: {
    title: 'Experimentals',
    planned: ['Early-access features', 'Telemetry opt-in', 'Reset experiment flags']
  }
}

function StubSection({ id }: { id: SectionId }): JSX.Element {
  const copy = STUB_COPY[id]
  return (
    <>
      <h2 className="settings-panel-h">{copy.title}</h2>
      <p className="settings-panel-sub">Not built yet.</p>
      <div className="settings-stub">
        <h3>Coming soon</h3>
        <p>This section is planned but not part of this release.</p>
        <ul>
          {copy.planned.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </div>
    </>
  )
}
```

**Icon note**: the icons used are `ArrowLeft`, `Settings`, `Sun`, `Cpu`,
`Folder`, `Code`, `Plug`, `User`, `Flask`. If `npm run typecheck` reports any of
these as not exported by `iconoir-react`, see the STOP condition — pick the
closest valid name from `node_modules/iconoir-react/dist/index.d.ts` and record
the substitution in your report. Do not leave the file in a non-compiling state.

**Verify**: `npm run typecheck` → exit 0.

### Step 6 — Create `src/renderer/src/components/settings/SettingsView.test.tsx`

Cover: the back button + Esc call `onBack`; the nav switches sections; the
Models section's effort control persists via `useSettings`; the General section
shows the vault path and the Change button fires `onChangeVault`. Mirror the
mock-API + `localStorage.clear()` pattern from `App.test.tsx:40-74`.

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SettingsView } from './SettingsView'
import type { PlanfoldApi } from '@shared/ipc'

beforeEach(() => {
  localStorage.clear()
  ;(window as unknown as { planfold: Partial<PlanfoldApi> }).planfold = {
    pickDirectory: vi.fn().mockResolvedValue('/repo/y')
  }
})

describe('SettingsView', () => {
  it('calls onBack when the Back button is clicked', () => {
    const onBack = vi.fn()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={onBack} />)
    fireEvent.click(screen.getByRole('button', { name: /Back to workspace/ }))
    expect(onBack).toHaveBeenCalled()
  })

  it('calls onBack on Escape', () => {
    const onBack = vi.fn()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={onBack} />)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onBack).toHaveBeenCalled()
  })

  it('shows the vault path in General and fires onChangeVault from Change…', () => {
    const onChangeVault = vi.fn()
    render(<SettingsView vaultDir="/v/plans" onChangeVault={onChangeVault} onBack={vi.fn()} />)
    expect(screen.getByText('/v/plans')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Change/ }))
    expect(onChangeVault).toHaveBeenCalled()
  })

  it('switches to Models and persists an effort change', async () => {
    const user = userEvent.setup()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Models & generation/ }))
    fireEvent.click(screen.getByRole('radio', { name: 'high' }))
    expect(JSON.parse(localStorage.getItem('planfold.settings') ?? '{}')).toMatchObject({
      defaultEffort: 'high'
    })
  })

  it('renders the Coming-soon panel for a stub section', async () => {
    const user = userEvent.setup()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Integrations/ }))
    expect(screen.getByText('Coming soon')).toBeInTheDocument()
  })
})
```

**Verify**: `npm test -- SettingsView` → 5 tests pass.

### Step 7 — Add the settings-page CSS to `global.css`

Append (do **not** wrap in any `@layer`) to `src/renderer/src/theme/global.css`.
Every value references an existing token so dark mode works automatically.

```css
/* ===== Settings (full-screen) ===== */
.settings-root {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: var(--paper);
}
.settings-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 22px;
  border-bottom: 1px solid var(--line);
  flex: 0 0 auto;
}
.settings-back {
  all: unset;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: var(--ui);
  font-size: 13px;
  color: var(--ink-soft);
  border-radius: 8px;
  padding: 5px 8px;
  transition:
    background 0.12s,
    color 0.12s;
}
.settings-back:hover {
  background: var(--hover-bg);
  color: var(--ink);
}
.settings-title {
  font-family: var(--read);
  font-weight: 600;
  font-size: 20px;
}
.settings-body {
  flex: 1;
  min-height: 0;
  display: flex;
  overflow: hidden;
}
.settings-nav {
  flex: 0 0 220px;
  border-right: 1px solid var(--line);
  background: var(--rail-bg);
  padding: 14px 8px;
  overflow-y: auto;
}
.settings-nav-sec {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--ink-soft);
  margin: 14px 10px 4px;
}
.settings-nav-sec:first-child {
  margin-top: 2px;
}
.settings-nav-item {
  all: unset;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  text-align: left;
  font-family: var(--ui);
  font-size: 13px;
  color: var(--ink);
  padding: 7px 10px;
  border-radius: 8px;
  transition:
    background 0.12s,
    color 0.12s;
}
.settings-nav-item:hover {
  background: var(--hover-bg);
}
.settings-nav-item.on {
  background: var(--accent-soft);
  color: var(--accent);
  font-weight: 500;
}
.settings-nav-item svg {
  color: inherit;
  opacity: 0.85;
}
.settings-nav-item .badge {
  margin-left: auto;
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--ink-soft);
}
.settings-content {
  flex: 1;
  overflow-y: auto;
}
.settings-panel {
  max-width: 680px;
  padding: 28px 32px 80px;
}
.settings-panel-h {
  font-family: var(--read);
  font-weight: 600;
  font-size: 22px;
  margin: 0 0 4px;
}
.settings-panel-sub {
  font-size: 13px;
  color: var(--ink-soft);
  margin: 0 0 22px;
}
.setting-row {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 14px 0;
  border-bottom: 1px solid var(--line);
}
.setting-row:last-child {
  border-bottom: none;
}
.setting-row-info {
  flex: 1;
  min-width: 0;
}
.setting-row-label {
  font-size: 13.5px;
  font-weight: 500;
  color: var(--ink);
}
.setting-row-desc {
  font-size: 12px;
  color: var(--ink-soft);
  margin-top: 2px;
  line-height: 1.45;
}
.setting-row-control {
  flex: 0 0 auto;
}
.settings-path {
  font-family: var(--mono);
  font-size: 12px;
  color: var(--ink-soft);
  background: var(--code-bg);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 6px 9px;
  word-break: break-all;
}
.settings-stub {
  border: 1px dashed var(--line);
  border-radius: 14px;
  background: var(--subtle-bg);
  padding: 24px;
  color: var(--ink-soft);
  font-size: 13px;
}
.settings-stub h3 {
  font-family: var(--ui);
  font-size: 14px;
  color: var(--ink);
  margin: 0 0 6px;
}
.settings-stub ul {
  margin: 10px 0 0;
  padding-left: 18px;
}
.settings-seg {
  display: inline-flex;
  border: 1px solid var(--line);
  border-radius: 9px;
  padding: 2px;
  background: var(--card);
  gap: 2px;
}
.settings-seg button {
  all: unset;
  cursor: pointer;
  font-family: var(--ui);
  font-size: 12.5px;
  padding: 5px 12px;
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
.settings-dir-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 0;
  font-family: var(--mono);
  font-size: 11.5px;
  color: var(--ink-soft);
}
.settings-dir-path {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
```

**Verify**: `npm run typecheck` → exit 0 (build-chain sanity).

### Step 8 — Wire the Settings button + view state in `App.tsx`

**8a.** Add imports near the top (after the existing component imports,
`App.tsx:1-21`):

```tsx
import { SettingsView } from './components/settings/SettingsView'
import { useSettings } from './settings/useSettings'
```

**8b.** **Delete** `loadGenDefaults` (`App.tsx:32-46`) entirely. Add the settings
hook + the view state inside `App` (place near the other `useState` calls around
`App.tsx:61-72`):

```tsx
const [view, setView] = useState<'workspace' | 'settings'>('workspace')
const { settings } = useSettings()
```

**8c.** Update `askAi` (`App.tsx:167-185`) to read from `settings` instead of
`loadGenDefaults()`. Replace the `const d = loadGenDefaults()` line and the
references to `d.model` / `d.effort` / `d.contextDirs`:

```tsx
const askAi = async (instruction: string, focus: string): Promise<void> => {
  if (!selectedPath) return
  if (generatingPath !== null) return
  const trimmed = instruction.trim()
  if (!trimmed) return
  const contextDirs = settings.defaultContextDirs.length
    ? settings.defaultContextDirs
    : vaultDir
      ? [vaultDir]
      : []
  setStreamModel(settings.defaultModel)
  setReviseFallback(raw)
  setGeneratingPath(selectedPath)
  await gen.start({
    task: buildScopedTask(trimmed, focus),
    mode: 'revise',
    currentPlan: raw,
    model: settings.defaultModel,
    effort: settings.defaultEffort,
    contextDirs
  })
}
```

**8d.** Render the SettingsView. Immediately **before** the final
`return ( <div className="app">` block (`App.tsx:260`), add an early return:

```tsx
if (view === 'settings') {
  return (
    <SettingsView
      vaultDir={vaultDir}
      onChangeVault={pickVault}
      onBack={() => setView('workspace')}
    />
  )
}
```

**8e.** Wire the inert Settings button. In `.rail-footer`
(`App.tsx:294-303`), add `onClick={() => setView('settings')}` to the Settings
`Button` (the one with `aria-label="Settings"`). Leave the Help button untouched.

**Verify**: `npm run typecheck` → exit 0. Then `npm test` → the existing App
tests still pass (they never click Settings, and the new early return only fires
on `view === 'settings'`). The `loadGenDefaults` removal must not leave any
dangling reference — if typecheck flags one, you missed a call site; fix it.

### Step 9 — Add a navigation test to `App.test.tsx`

Add one test to the existing `describe('App', ...)` block
(`src/renderer/src/App.test.tsx:76-114`) confirming the Settings button opens
the page and Back returns:

```ts
  it('opens the Settings page from the rail and returns via Back', async () => {
    render(<App />)
    // wait for the workspace to mount
    await screen.findByPlaceholderText(/Describe the task/)
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(await screen.findByRole('button', { name: /Back to workspace/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Back to workspace/ }))
    await screen.findByPlaceholderText(/Describe the task/)
  })
```

Note: the rail's Settings button currently has `aria-label="Settings"` and the
Help button `aria-label="Help"`, so the role-name query is unambiguous.

**Verify**: `npm test -- App` → 4 tests pass (3 existing + this one).

### Step 10 — Full verification

Run, in order:

```
npm run typecheck
npm test
npm run build
```

All three must succeed. `npm test` must show the prior tests **plus** the new
`useSettings` (4), `SettingsView` (5), and `App` (1) tests — no existing test
regresses.

## Test plan

- **`useSettings.test.ts`** (Step 3): defaults, patch+persist, legacy migration,
  new-key-wins. Pattern source: `src/main/config.test.ts`.
- **`SettingsView.test.tsx`** (Step 6): back button + Esc, vault display +
  Change, nav switching + Models effort persistence, stub panel. Pattern
  source: `src/renderer/src/components/Composer.test.tsx` (RTL + userEvent +
  mocked `window.planfold`).
- **`App.test.tsx`** (Step 9): Settings button opens the page, Back returns.
- **No new tests for Composer**: its behavior is unchanged (defaults still
  seed, submit still emits the same shape). Existing `Composer.test.tsx`
  remains the guard. Confirm green.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `src/renderer/src/models.ts`, `src/renderer/src/settings/useSettings.ts`,
      `src/renderer/src/components/settings/SettingsView.tsx` exist with the
      shapes specified.
- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` exits 0; the new `useSettings` (4), `SettingsView` (5), and
      `App` navigation (1) tests exist and pass; the existing `Composer` (6) and
      `App` (3) tests still pass.
- [ ] `npm run build` completes without errors.
- [ ] The rail Settings button (`aria-label="Settings"`) has an `onClick` that
      switches `view` to `'settings'`; the Help `DropdownMenu` block (plan 009)
      is left unchanged — this plan did not modify it.
- [ ] `loadGenDefaults` no longer exists in `App.tsx`; `askAi` reads from
      `useSettings()`.
- [ ] `Composer.tsx` no longer defines `MODELS`/`EFFORTS`/`loadDefaults`/
      `DEFAULTS_KEY` and no longer writes to `localStorage` on submit; it
      imports from `../models` and seeds from `useSettings`.
- [ ] `grep -n "planfold.genDefaults" src/renderer` returns matches **only**
      inside `src/renderer/src/settings/useSettings.ts` (the migration read).
- [ ] No files outside the in-scope list are modified (`git status`), except
      `docs/plans/README.md`.
- [ ] `docs/plans/README.md` status row for Plan 008 updated.
- [ ] Manual check (`npm run dev`): clicking the gear opens a full-screen page
      with a left nav (General / Appearance / Models & generation / Default
      context / Developer / Integrations / Account / Experimentals); the four
      Preferences+General sections are interactive; the four Advanced sections
      show "Coming soon"; Back arrow and Esc return to the workspace; changing
      the default model/effort in Settings is reflected the next time the
      Composer mounts; toggling theme in Settings flips light/dark; dark mode
      renders the settings page correctly (all surfaces token-backed).

## STOP conditions

Stop and report back (do not improvise) if:

- Any icon (`ArrowLeft`, `Sun`, `Cpu`, `Code`, `Plug`, `User`, `Flask`) is not
  a valid `iconoir-react` export (Step 5 typecheck fails). Inspect
  `node_modules/iconoir-react/dist/index.d.ts`, choose the closest valid name,
  and report the substitution. Do not guess silently.
- The code at `App.tsx:32-46`, `App.tsx:167-185`, `App.tsx:293-327`, or
  `Composer.tsx:22-40` / `80-85` does not match the "Current state" excerpts
  (the files have drifted past `c7dd24c`) such that an edit no longer applies
  cleanly.
- `loadGenDefaults` has additional call sites beyond `askAi` after the removal
  (Step 8) — report rather than guessing how to satisfy them.
- `renderHook` is not exported by the installed `@testing-library/react`
  (Step 3 fails to compile). Report; the fallback is to test the pure
  `loadSettings`/migration logic by extracting it, but try the documented
  import first.
- A step's verification fails twice after a reasonable fix attempt.
- The work appears to require touching any file outside the in-scope list
  (notably: modifying `useTheme.ts`, adding IPC/main-process code, or changing
  the `ui/` primitives).

## Maintenance notes

- **The settings store is renderer-only** (`localStorage['planfold.settings']`).
  Anything the main process must know (e.g. API keys for the agent runner, CLI
  paths) cannot live here — those need IPC + keychain and belong to the future
  "Developer" / "Integrations" plans that will replace the stub sections.
- **One source of truth for generation defaults**: after this plan, do not
  re-introduce per-component localStorage reads for model/effort/context. New
  code reads `useSettings()`. The Composer's in-bar controls are _overrides_
  and intentionally do not persist.
- **Theme stays separate**: `useTheme` owns `planfold.theme` and the DOM side
  effect; the Appearance section only consumes it. If a `'system'` option is
  added later, it must be added to `useTheme` (listen to `matchMedia`), not to
  Settings.
- **Adding a real section**: replace the corresponding entry's `stub: true`
  flag in the `NAV` table and render a real component instead of
  `<StubSection>`. Drop its `id` from `isStub(...)`. The `.setting-row` layout
  is the reusable row primitive.
- **Icons**: if a substituted icon name was used (see STOP conditions), keep it
  stable — other plans may reference the same names.
- **Reviewer focus**: (1) that the Composer no longer writes to localStorage
  and still seeds defaults; (2) that `askAi` uses `settings.*` with no
  `loadGenDefaults` leftover; (3) that all settings CSS is unlayered and
  token-backed (dark-mode correctness); (4) that the four stub sections render
  no controls (no dead UI).
