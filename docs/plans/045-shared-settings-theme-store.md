# Plan 045: Share settings and theme state across components via a single store

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat c7dd24c..HEAD -- src/renderer/src/settings/useSettings.ts src/renderer/src/theme/useTheme.ts src/renderer/src/App.tsx src/renderer/src/components/Composer.tsx src/renderer/src/components/settings/SettingsView.tsx src/renderer/src/models.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW
- **Depends on**: none
- **Category**: bug
- **Planned at**: commit `c7dd24c`, 2026-06-25

## Why this matters

`useSettings` and `useTheme` each hold their state in a local `useState`,
so every caller gets its own independent copy. `App.tsx`, `Composer.tsx`,
and `SettingsView.tsx` all call `useSettings()` separately; `App.tsx` and
`SettingsView.tsx` each call `useTheme()` separately. When the user changes
the default model/effort/context-dirs (or the theme) in Settings, that
update writes to `SettingsView`'s local state and to `localStorage` — but
`App`'s separate instance never re-reads it. The result: changing Settings
has zero effect on subsequent "Ask AI" revisions and on the Composer's
seeded defaults until the app is fully reloaded. The feature silently
appears to do nothing. Theme can also desync between the rail toggle and
the Settings panel.

This plan replaces the two per-instance hooks with a single shared store
each (module-level observer backing `useSyncExternalStore`, keyed off the
same `localStorage`), so all callers read one source of truth that updates
live. It also fixes a related tech-debt nit: the default-model id is
hardcoded as a literal in two components instead of using `DEFAULT_MODEL`.

## Current state

`src/renderer/src/settings/useSettings.ts:47-65` — local-state hook:

```ts
export function useSettings(): { settings: Settings; update: (patch: Partial<Settings>) => void } {
  const [settings, setSettings] = useState<Settings>(loadSettings)
  const update = useCallback((patch: Partial<Settings>): void => {
    setSettings((prev) => {
      const next = { ...prev, ...patch }
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(next))
      } catch {
        /* ignore */
      }
      return next
    })
  }, [])
  return { settings, update }
}
```

`src/renderer/src/theme/useTheme.ts:12-25` — same pattern:

```ts
export function useTheme(): { theme: Theme; setTheme: (t: Theme) => void } {
  const [theme, setThemeState] = useState<Theme>(getInitialTheme)
  useEffect(() => {
    document.documentElement.dataset.theme = theme === 'dark' ? 'dark' : ''
    localStorage.setItem(STORAGE_KEY, theme)
  }, [theme])
  function setTheme(t: Theme): void {
    setThemeState(t)
  }
  return { theme, setTheme }
}
```

Callers (each instantiates independently):

- `App.tsx:55` `const { settings } = useSettings()` — feeds `askAi` at `App.tsx:158-173`.
- `App.tsx:58` `const { theme, setTheme } = useTheme()` — rail toggle at `App.tsx:267`.
- `Composer.tsx` (reads default model/effort/context — verify exact line in the live file).
- `SettingsView.tsx:139` (theme) and `SettingsView.tsx:175` (settings) — the write side.

`src/renderer/src/models.ts:9` — `export const DEFAULT_MODEL = 'claude-opus-4-8'`.
`src/renderer/src/App.tsx:52` — `const [streamModel, setStreamModel] = useState('claude-opus-4-8')` (literal, should import `DEFAULT_MODEL`).
`src/renderer/src/components/Composer.tsx` (~line 34) — same `'claude-opus-4-8'` literal.

Conventions: React 18.3 (so `useSyncExternalStore` is available from `react` directly). localStorage is the persistence layer; keys are `planfold.settings`, `planfold.theme`, legacy `planfold.genDefaults`. The FOUC-prevention inline script in `src/renderer/index.html` reads the theme before React mounts — keep the storage key and `document.documentElement.dataset.theme` semantics identical so that script keeps working.

## Commands you will need

| Purpose   | Command             | Expected on success |
| --------- | ------------------- | ------------------- |
| Install   | `npm install`       | exit 0              |
| Typecheck | `npm run typecheck` | exit 0              |
| Tests     | `npm test`          | all pass            |

## Scope

**In scope**:

- `src/renderer/src/settings/useSettings.ts` — rewrite to a module-level store backing `useSyncExternalStore`. Keep the exported `Settings`/`SETTINGS_KEY`/`DEFAULT_SETTINGS` types/values and the `useSettings()` signature.
- `src/renderer/src/theme/useTheme.ts` — same treatment; keep the `STORAGE_KEY` and `dataset.theme` side-effect semantics.
- `src/renderer/src/settings/useSettings.test.tsx` — extend for cross-component live updates.
- `src/renderer/src/App.tsx` and `src/renderer/src/components/Composer.tsx` — replace the `'claude-opus-4-8'` literals with `DEFAULT_MODEL` imports (small dedup, TECHDEBT-03).

**Out of scope**:

- Do NOT change `SettingsView.tsx` or `App.tsx` call sites' usage of `useSettings()`/`useTheme()` — the hook signatures stay the same so callers are untouched.
- Do NOT move settings to the main process / config file (vault path stays in main; this is renderer-local user prefs only).
- Do NOT add new settings keys.

## Git workflow

- Branch: `advisor/045-shared-settings-theme-store`
- Commit per logical unit. Conventional messages:
  `fix(settings): share settings and theme via useSyncExternalStore`
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Rewrite `useSettings` as a shared store

Convert the module to a module-level store with subscribe/getSnapshot, and keep the legacy-key migration in the initial load. Skeleton:

```ts
import { useCallback, useSyncExternalStore } from 'react'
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

// (keep readLegacy + loadSettings helpers as-is)

let settingsState: Settings = loadSettings()
const listeners = new Set<() => void>()

function emit(): void {
  for (const l of listeners) l()
}

function setSettings(next: Settings): void {
  settingsState = next
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next))
  } catch {
    /* ignore */
  }
  emit()
}

export function updateSettings(patch: Partial<Settings>): void {
  setSettings({ ...settingsState, ...patch })
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

export function useSettings(): { settings: Settings; update: (patch: Partial<Settings>) => void } {
  const settings = useSyncExternalStore(
    subscribe,
    () => settingsState,
    () => settingsState
  )
  const update = useCallback((patch: Partial<Settings>) => updateSettings(patch), [])
  return { settings, update }
}
```

Also add a `storage` event listener at module scope so changes in another window sync (optional but cheap): `if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === SETTINGS_KEY) { settingsState = loadSettings(); emit() } })`.

**Verify**: `npm run typecheck` → exit 0. `npm test` → existing tests pass (update any test that asserted the old local-state internals).

### Step 2: Rewrite `useTheme` as a shared store, preserving the DOM side effect

Apply the same pattern. The DOM mutation (`document.documentElement.dataset.theme = ...`) and the `localStorage.setItem` must run whenever the theme changes — move them into the store's `setTheme` (the writer) rather than a component `useEffect`, so they fire regardless of which caller updates the theme. Keep the FOUC inline script in `index.html` working by using the same `STORAGE_KEY` and setting `dataset.theme` to `'dark'` or `''` exactly as before.

```ts
let themeState: Theme = getInitialTheme()
// ...subscribe/emit as above...
function applyThemeDom(t: Theme): void {
  document.documentElement.dataset.theme = t === 'dark' ? 'dark' : ''
  try {
    localStorage.setItem(STORAGE_KEY, t)
  } catch {
    /* ignore */
  }
}
export function setTheme(t: Theme): void {
  themeState = t
  applyThemeDom(t)
  emit()
}
export function useTheme(): { theme: Theme; setTheme: (t: Theme) => void } {
  const theme = useSyncExternalStore(
    subscribe,
    () => themeState,
    () => themeState
  )
  return { theme, setTheme }
}
```

Important: keep the `getInitialTheme` function reading `localStorage` + `matchMedia` so first paint matches the FOUC script. Do not introduce a flash.

**Verify**: `npm run typecheck` → exit 0. `npm test` → existing theme tests pass.

### Step 3: Replace the hardcoded model literals

- In `src/renderer/src/App.tsx:52`: change `useState('claude-opus-4-8')` to `useState(DEFAULT_MODEL)` and add `DEFAULT_MODEL` to the import from `./models` (alongside the existing import, if any — check the live file).
- In `src/renderer/src/components/Composer.tsx`: same replacement of the `'claude-opus-4-8'` literal with `DEFAULT_MODEL` and add the import.

**Verify**: `npm run typecheck` → exit 0. `Select-String -Path src/renderer/src/App.tsx,src/renderer/src/components/Composer.tsx -Pattern "claude-opus-4-8"` returns no matches (the literal is gone; only `models.ts` keeps it).

### Step 4: Cross-component live-update tests

In `src/renderer/src/settings/useSettings.test.tsx` (extend):

- Render two components (or call `useSettings()` via `renderHook` twice in the same document). Assert that calling `update({ defaultModel: 'X' })` from one causes the other to re-render with `settings.defaultModel === 'X'` — this is the regression that proves the shared-store fix.
- Assert persistence: after `update`, `localStorage.getItem('planfold.settings')` contains the new value.
- Assert legacy migration still runs when only `planfold.genDefaults` is present (existing behavior).

Add a parallel theme test if a `useTheme.test.ts(x)` does not exist (or extend the nearest existing theme test) asserting two `useTheme()` callers stay in sync after `setTheme('dark')` and that `document.documentElement.dataset.theme === 'dark'` after the call.

**Verify**: `npm test` → all pass, including the new cross-instance sync tests.

### Step 5: Full verification

**Verify**:

- `npm run typecheck` → exit 0.
- `npm test` → all pass.

## Test plan

- New cross-component sync tests in `useSettings.test.tsx` (and a theme equivalent).
- Existing settings/theme tests remain green after adapting to the new module structure.
- Manual smoke (note in PR): change default model in Settings, immediately trigger an "Ask AI" revision on a plan, confirm the new model is used (previously it was not).

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` exits 0 including the new cross-instance sync tests.
- [ ] `useSettings` and `useTheme` no longer hold local `useState`; both use `useSyncExternalStore`.
- [ ] Two concurrent callers of `useSettings()` stay in sync after `update` (covered by a test).
- [ ] `claude-opus-4-8` literal removed from `App.tsx` and `Composer.tsx`.
- [ ] `dataset.theme` / `STORAGE_KEY` semantics unchanged (FOUC script still works).
- [ ] `docs/plans/README.md` status row updated.

## STOP conditions

Stop and report back (do not improvise) if:

- The hooks' exported signatures cannot be kept stable (callers would need changes) — report and rescope.
- The FOUC inline script in `src/renderer/index.html` reads the theme in a way that conflicts with the new store (report the script's exact logic before changing storage semantics).
- `useSyncExternalStore` is not available (it is in React 18.3 per `package.json:47`; if the installed version differs, report).

## Maintenance notes

- The two stores are now the single source of truth for renderer user prefs. New user prefs should follow the same module-level-store pattern (or be consolidated into one generic store).
- The vault path deliberately stays in main-process config (`planfold.json`) and is NOT part of this store — keep that boundary.
- If settings move to main-process persistence later (for cross-window or account sync), the `storage` event listener added in Step 1 is the hook point to extend.
