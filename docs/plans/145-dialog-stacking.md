# Plan 145 — Exclusive-open dialog coordination (dialog stacking fix)

**Planned at:** 3eb62b3

## Goal

Prevent the Command Palette (QuickOpen) and the Keyboard Shortcuts dialog from
being open simultaneously. Opening any one modal dialog/palette must close all
others in the exclusive set.

## Current state

`App.tsx` holds two independent `useState(false)` open-flags — `shortcutsOpen`
and `quickOpen` — with no coordination. Each handler (`useKeyboardShortcuts`,
the Help menu `onSelect`) calls `setX(true)` without touching the other, so
both can be open at the same time.

## Files in scope

- `src/renderer/src/App.tsx` — add `openModal` helper; route all exclusive-open
  call sites through it
- `src/renderer/src/App.test.tsx` — new mutual-exclusion test

## Exclusivity rule

Only **true modal dialogs / command palettes** that render a full-screen
overlay are coordinated:

| Name | State var | Included |
|------|-----------|----------|
| Keyboard Shortcuts dialog | `shortcutsOpen` | YES |
| Quick Open palette | `quickOpen` | YES |

Items intentionally excluded: inline editor popovers, dropdown menus (Radix
auto-manages their own portal state), non-modal toasts.

If a future modal dialog is added to `App.tsx`, route its open call through
`openModal` and extend the union type.

## Implementation steps

1. **Add `openModal` helper in `App.tsx`** (near `shortcutsOpen` / `quickOpen`
   state declarations, ~line 85):

   ```ts
   type ModalName = 'quick' | 'shortcuts'
   const openModal = useCallback((name: ModalName) => {
     setShortcutsOpen(name === 'shortcuts')
     setQuickOpen(name === 'quick')
   }, [])
   ```

2. **Route keyboard shortcuts hook** (~line 572):
   - `'quick-open': () => setQuickOpen(true)` → `'quick-open': () => openModal('quick')`
   - `'show-shortcuts': () => setShortcutsOpen(true)` → `'show-shortcuts': () => openModal('shortcuts')`

3. **Route Help menu** (~line 708):
   - `onSelect={() => setShortcutsOpen(true)}` → `onSelect={() => openModal('shortcuts')}`

4. **Preserve toggle behavior** — toggling a dialog that is already open must
   close it. The keyboard hook fires even when the dialog is open (e.g. pressing
   Ctrl+/ while shortcuts dialog is visible). With the above implementation,
   calling `openModal('shortcuts')` when `shortcutsOpen` is already `true`
   re-sets it to `true` (no change) — the dialog's own `onOpenChange(false)` /
   Escape key closes it normally. This is acceptable (the shortcut opens; Escape
   closes), and matches the existing behavior before this fix.

5. **Keep `onOpenChange` close paths unchanged** — `<KeyboardShortcutsDialog
   onOpenChange={setShortcutsOpen}>` and `<QuickOpen onOpenChange={setQuickOpen}>` stay
   as-is; only the open paths are coordinated.

## Verification

```
pnpm typecheck
pnpm test
pnpm build
```

New test: open Keyboard Shortcuts dialog → fire `quick-open` shortcut → assert
Keyboard Shortcuts dialog is closed and Quick Open is open. And the reverse.

## Done criteria

- `pnpm typecheck`, `pnpm test`, `pnpm build` all pass
- The new mutual-exclusion test passes
- QuickOpen and KeyboardShortcutsDialog cannot be simultaneously visible
