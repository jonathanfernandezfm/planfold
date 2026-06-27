# Plan 196 — E2E tests: keyboard shortcuts, theme toggle/system, onboarding vault-picker + empty-vault states

**Priority:** P2  
**Effort:** M  
**Depends on:** 190 (E2E foundation, PR #107)  
**Status:** DONE — PR #113

---

## Goal

Add Playwright E2E tests that cover three feature areas not exercised by the
foundation spec (`workspace.spec.ts`):

1. **Keyboard shortcuts** — every globally-registered shortcut fires and
   produces the expected DOM/UI state change.
2. **Theme** — the Toggle-theme rail button + the `Ctrl/Cmd+Shift+D` shortcut
   flip `document.documentElement.dataset.theme` between `''` (light) and
   `'dark'`; theme is retained during within-session Settings navigation;
   the system/auto preference (plan 154) is selectable without crash.
3. **Onboarding** — two new empty-state launch paths: (a) no vault configured →
   vault-picker button visible, no workspace; (b) configured vault pointing at
   an empty temp dir → workspace shows empty-plan message, zero plan rows.

---

## Files delivered

| File | Role |
|------|------|
| `tests/e2e/shortcuts-theme-onboarding.spec.ts` | Main spec |
| `tests/e2e/support/launch-empty.ts` | Helper: `launchNoVault()` + `launchEmptyVault()` |
| `docs/plans/196-e2e-shortcuts-theme-onboarding.md` | This plan doc |

No existing E2E support files were modified.

---

## Shortcut registry (at time of writing)

From `src/renderer/src/shortcuts/registry.ts`:

| id | binding | global |
|----|---------|--------|
| `new-plan` | `Ctrl/Cmd+N` | ✓ |
| `focus-composer` | `Ctrl/Cmd+L` | ✓ |
| `open-settings` | `Ctrl/Cmd+,` | ✓ |
| `quick-open` | `Ctrl/Cmd+K` | ✓ |
| `show-shortcuts` | `Ctrl/Cmd+/` | ✓ |
| `toggle-theme` | `Ctrl/Cmd+Shift+D` | ✓ |
| `submit-composer` | `Ctrl/Cmd+Enter` | ✗ (handled locally) |
| `cancel` | `Escape` | ✗ (handled locally) |

Only globally-registered shortcuts (`global: true`) are covered here; local
shortcuts are tested at the unit level via `useKeyboardShortcuts.test.tsx`.

---

## Theme DOM contract

`useTheme.ts → applyThemeDom()`:
```
document.documentElement.dataset.theme = t === 'dark' ? 'dark' : ''
```

Tests assert `html[data-theme="dark"]` for dark mode and
`html:not([data-theme="dark"])` for light.  No Tailwind class assertions.

---

## Windows skip

Playwright ≤1.61 + Electron 31 on Windows rejects `--remote-debugging-port=0`.
`isWindowsRemoteDebuggingIncompat()` is exported from `launch-empty.ts` (same
implementation as `workspace.spec.ts`) and applied at file level with
`test.skip(SKIP_WINDOWS_INCOMPAT, SKIP_REASON)`.  The suite runs as expected
on CI Linux with a compatible Playwright/Electron pair.

---

## localStorage persistence limitation

The foundation fixtures create a fresh `userData` dir per test, so any
`localStorage` written during a test is discarded after a cold relaunch.
Cross-relaunch theme persistence is therefore not directly testable in this
E2E harness.  A comment in the spec documents this; within-session retention
IS tested (navigate to Settings and back, assert `data-theme` unchanged).

---

## Verification

```
pnpm typecheck                           # tsc --noEmit — must be clean
pnpm build                              # electron-vite build — must succeed
pnpm exec playwright test --list        # shortcuts-theme-onboarding.spec.ts must appear
pnpm test:e2e                           # SKIP on Windows OK, exit 0
```
