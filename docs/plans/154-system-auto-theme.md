# Plan 154 — System/Auto theme option with a live `matchMedia` listener

**Planned at commit:** `e25bc94`
**Priority:** P2 · **Effort:** S · **Risk:** LOW · **Depends on:** — (062 SegmentedControl shipped)

## Why this matters

`getInitialTheme()` consults `prefers-color-scheme` **once at startup** and never
subscribes to OS changes, and the theme is a hard `'light' | 'dark'`. The
Settings copy even says "System theme is coming later." Users who switch their OS
between light/dark expect the app to follow when set to "System". This adds a
third **`system`** option that tracks the OS live via a `matchMedia` listener.

## Current state (verified at `e25bc94`)

`src/renderer/src/theme/useTheme.ts` (full file):

```ts
type Theme = 'light' | 'dark'
export const STORAGE_KEY = 'planfold.theme'

function getInitialTheme(): Theme {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (stored === 'light' || stored === 'dark') return stored
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}
function applyThemeDom(t: Theme): void {
  document.documentElement.dataset.theme = t === 'dark' ? 'dark' : ''
  try { localStorage.setItem(STORAGE_KEY, t) } catch { /* ignore */ }
}
let themeState: Theme = getInitialTheme()
const listeners = new Set<() => void>()
function emit(): void { for (const l of listeners) l() }
export function setTheme(t: Theme): void { themeState = t; applyThemeDom(t); emit() }
function subscribe(cb: () => void): () => void { listeners.add(cb); return () => { listeners.delete(cb) } }
export function _resetThemeStore(): void { themeState = getInitialTheme(); emit() }
export function useTheme(): { theme: Theme; setTheme: (t: Theme) => void } {
  const theme = useSyncExternalStore(subscribe, () => themeState, () => themeState)
  return { theme, setTheme }
}
```

The Settings theme control is in
`src/renderer/src/components/settings/SettingsView.tsx` (search for the
"System theme is coming later." copy and the theme `SegmentedControl`/control).
`useTheme` is also consumed in `App.tsx` (rail theme toggle — search `useTheme`).

## Design (keep it minimal)

Introduce a stored **preference** that can be `'light' | 'dark' | 'system'`, but
keep the **resolved** theme applied to the DOM as `'light' | 'dark'`.

- `ThemePreference = 'light' | 'dark' | 'system'` (persisted under `STORAGE_KEY`).
- `Theme = 'light' | 'dark'` (resolved, applied to `documentElement.dataset.theme`).
- When preference is `'system'`, resolve from `matchMedia('(prefers-color-scheme:
  dark)')` AND attach a `change` listener that re-resolves + re-emits live. When
  preference is light/dark, the listener is detached/ignored.
- `useTheme()` must keep working for existing call sites. Return both the
  resolved `theme` and the `preference` (e.g. `{ theme, preference, setPreference }`),
  and keep a backward-compatible `setTheme` that maps a concrete light/dark to a
  preference. Update call sites accordingly. The rail toggle in `App.tsx` should
  continue to flip light/dark (it can ignore `system`).

## Scope

**In scope:**
- `src/renderer/src/theme/useTheme.ts` — the preference/resolve/listener logic.
- `src/renderer/src/theme/useTheme.test.tsx` — extend tests.
- `src/renderer/src/components/settings/SettingsView.tsx` — add the third
  "System" option to the theme control; remove the "coming later" copy.
- `src/renderer/src/App.tsx` — only if a call-site signature change is required;
  keep the edit minimal (the rail toggle region only).

**Out of scope:** any new token, `dark:` variant (forbidden by conventions —
dark mode is token-layer only), or main-process change.

## Steps

1. Refactor `useTheme.ts` to the preference/resolved model above. Guard
   `window.matchMedia` existence (jsdom supports it but `addEventListener` on the
   MediaQueryList must be feature-detected; fall back to `addListener` only if
   needed, else no-op). Attach the OS listener once at module load; it only
   affects state when the stored preference is `'system'`.
2. Persist the **preference** (not the resolved value) under `STORAGE_KEY`.
   Migrate gracefully: an existing stored `'light'`/`'dark'` is a valid
   preference already.
3. Update `SettingsView.tsx`: theme control now has three options
   (Light / Dark / System) wired to `setPreference`; delete the "coming later"
   sentence.
4. Update `App.tsx` rail toggle if the hook signature changed.
5. Tests in `useTheme.test.tsx`:
   - preference `'system'` resolves to dark when matchMedia matches dark, light
     otherwise;
   - simulating an OS `change` event while in `'system'` updates the resolved
     theme and emits;
   - preference `'light'`/`'dark'` ignores OS changes;
   - `STORAGE_KEY` stores the preference.
   Mock `window.matchMedia` per the existing test setup (check how the current
   `useTheme.test.tsx` / jsdom config handles it; add a matchMedia mock if absent).

## Verification (from the worktree root)

```
pnpm install        # first run only
pnpm typecheck
pnpm test
pnpm build
```

## Done criteria

- Settings theme control offers Light / Dark / **System**; "coming later" copy
  gone.
- With preference = System, changing the OS scheme flips the app live (covered by
  a test simulating the `matchMedia` change event).
- All existing `useTheme` consumers compile and behave (rail toggle still works).
- `pnpm typecheck && pnpm test && pnpm build` green.

## STOP conditions

- If existing `useTheme` consumers are too many to update safely within this
  scope (more than ~3 call sites with divergent expectations), STOP and report —
  prefer a backward-compatible hook return shape over a wide refactor.

## Maintenance note

`system` resolves only via `prefers-color-scheme`; if an in-app "auto by time of
day" mode is ever wanted, it extends this same preference union.
