# Plan 084: Keyboard shortcuts + a Help → "Keyboard shortcuts" dialog

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat c49af80..HEAD -- src/renderer/src/App.tsx src/renderer/src/components/Composer.tsx src/renderer/src/ui/Dialog.tsx`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts below against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P3
- **Effort**: M
- **Risk**: LOW
- **Depends on**: none (the Help dropdown and `@ui` Dialog this builds on are already shipped)
- **Category**: direction (feature)
- **Planned at**: commit `c49af80`, 2026-06-26

## Why this matters

The app is a keyboard-light desktop tool: every primary action (new plan, open
settings, toggle theme, focus the composer) requires a mouse trip to the rail.
Power users expect modifier-key shortcuts, and the Help dropdown already
advertises a "Keyboard shortcuts" item — but that item is **inert** (no
`onSelect`), so clicking it does nothing. This plan (a) adds a small set of
global shortcuts, (b) makes that Help item open a Dialog that lists them, and
(c) drives both the live key handling and the dialog list from a **single
registry** so they can never drift out of sync. Everything is renderer-only;
no main-process or IPC change.

### The proposed shortcut list

These are the bindings this plan ships. `Mod` = **⌘ on macOS, Ctrl elsewhere**
(matching the app's existing `metaKey || ctrlKey` convention). Five are newly
wired here; two already exist and are shown in the dialog for completeness.

| Action                          | Binding         | Category    | Wired by this plan?            |
| ------------------------------- | --------------- | ----------- | ------------------------------ |
| New plan                        | `Mod+N`         | Plans       | **new** (global handler)       |
| Focus the composer              | `Mod+L`         | Plans       | **new** (global handler)       |
| Generate / send plan            | `Mod+Enter`     | Plans       | existing (Composer/AskAi local)|
| Open settings                   | `Mod+,`         | Navigation  | **new** (global handler)       |
| Show keyboard shortcuts         | `Mod+/`         | General     | **new** (global handler)       |
| Toggle light / dark theme       | `Mod+Shift+D`   | General     | **new** (global handler)       |
| Close dialog / cancel inline edit | `Esc`         | General     | existing (Radix / inline edits)|

Notes that scope the design:

- **Every global shortcut requires `Mod`.** That is deliberate: a `Mod`-gated
  shortcut is safe to handle on `window` even while the user is typing in the
  composer textarea or an inline rename field, so no "is an input focused?"
  guard is needed.
- `Mod+Enter` (submit) and `Esc` (close) are **informational rows** — they are
  already handled where they belong (`Composer.tsx:79`, `AskAiPopover.tsx:46`,
  Radix Dialog/Popover, `SettingsView.tsx:106`, `VaultTree.tsx` inline edits).
  This plan does **not** re-handle them globally (doing so would double-fire and
  fight Radix). They appear in the dialog so the list is complete.

## Current state

Relevant files (renderer only; alias `@ui` → `src/renderer/src/ui`, `@shared`
→ `src/shared`):

- `src/renderer/src/App.tsx` — top-level app. Owns the actions that become
  shortcuts and renders the Help dropdown. Key facts:
  - `IS_MAC` is computed at module scope (`App.tsx:57-58`):
    ```ts
    const IS_MAC =
      typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/i.test(navigator.platform)
    ```
  - `const newPlan = (): void => setSelectedPath(null)` (`App.tsx:179`).
  - Theme toggle pattern: `setTheme(theme === 'dark' ? 'light' : 'dark')`
    (`App.tsx:388`); `theme`/`setTheme` come from `useTheme()` (`App.tsx:79`).
  - Settings open: `onClick={() => setView('settings')}` (`App.tsx:431`).
  - The Help dropdown's inert item (`App.tsx:449-452`):
    ```tsx
    <DropdownMenuItem className="flex items-center gap-2">
      <ShortcutSquare width={14} height={14} aria-hidden />
      Keyboard shortcuts
    </DropdownMenuItem>
    ```
  - The Composer is rendered once, in the workspace return (`App.tsx:504`):
    ```tsx
    <Composer mode={composerMode} busy={generatingPath !== null} onSubmit={submitComposer} />
    ```
  - There are **early returns** at `App.tsx:346` (`if (!vaultDir)`) and
    `App.tsx:362` (`if (view === 'settings')`). Any new hook MUST be called
    **before** these returns (Rules of Hooks). The handler consts
    (`newPlan`, `startResize`, etc.) are all defined before line 346.

- `src/renderer/src/components/Composer.tsx` — the composer. Already keeps a
  `const taRef = useRef<HTMLTextAreaElement>(null)` (`Composer.tsx:27`) wired to
  the `<Textarea ref={taRef} … />`. It is currently a plain function component:
  `export function Composer({ mode, busy, onSubmit }: {…}): JSX.Element {`
  (`Composer.tsx:14-22`). To support a focus shortcut it must expose an
  imperative `focus()` handle.

- `src/renderer/src/ui/Dialog.tsx` — Radix Dialog wrapper. Exports `Dialog`
  (Root), `DialogTrigger`, `DialogClose`, `DialogContent`, `DialogTitle`,
  `DialogDescription`. `Dialog` (Root) accepts controlled `open` /
  `onOpenChange` props. `DialogContent` already portals + renders an overlay.
  Re-exported from `@ui` (`src/renderer/src/ui/index.ts:12`).

- `src/renderer/src/ui/Textarea.tsx` — `forwardRef`s its `ref` to the native
  `<textarea>` (confirmed `Textarea.tsx:6-9`), so `taRef.current?.focus()`
  works.

- `src/renderer/src/version.ts` — pattern for a tiny shared renderer module:
  `export const APP_VERSION: string = pkg.version`.

### Conventions to match (with exemplars)

- **Tailwind utility classes inline on JSX** — the entire app surface uses them
  (see `App.tsx:399-408`, `Composer.tsx:64-69`). Use design tokens already in
  use: `text-ink`, `text-ink-soft`, `border-line`, `bg-card`,
  `bg-[var(--rail-bg)]`, `text-accent`. Do **not** add new CSS files or
  `global.css` rules.
- **Controlled Radix Dialog** — model the new dialog's structure on the test
  fixture in `src/renderer/src/ui/Dialog.test.tsx:13-24` (Dialog → DialogContent
  → DialogTitle → DialogDescription).
- **Co-located tests** — `*.test.ts(x)` next to source; `.tsx` tests run under
  jsdom. Use `@testing-library/react` + `vitest`. Model component tests on
  `src/renderer/src/ui/Dialog.test.tsx`; model the App integration test on the
  existing Help-menu test at `src/renderer/src/App.test.tsx:179-195`.
- **`forwardRef` + `useImperativeHandle`** for exposing an imperative handle —
  `src/renderer/src/ui/Textarea.tsx` is the repo's `forwardRef` exemplar.

## Commands you will need

Run from repo root `E:\development\projects\planfold` with **npm** (there is a
`package-lock.json`; do **not** use pnpm).

| Purpose   | Command                                                  | Expected on success      |
| --------- | -------------------------------------------------------- | ------------------------ |
| Typecheck | `npm run typecheck`                                      | exit 0, no errors        |
| Tests (all)| `npm test`                                              | all pass                 |
| Tests (scoped)| `npm test -- src/renderer/src/shortcuts`            | new tests pass           |
| Lint      | `npm run lint`                                            | exit 0                   |
| Build     | `npm run build`                                          | exit 0                   |

## Suggested executor toolkit

- If available, invoke `vercel-react-best-practices` when writing the
  `useKeyboardShortcuts` hook (stable listener, ref-held latest handlers).

## Scope

**In scope** (the only files you may create or modify):

- `src/renderer/src/shortcuts/registry.ts` (create)
- `src/renderer/src/shortcuts/registry.test.ts` (create)
- `src/renderer/src/shortcuts/useKeyboardShortcuts.ts` (create)
- `src/renderer/src/shortcuts/useKeyboardShortcuts.test.tsx` (create)
- `src/renderer/src/components/KeyboardShortcutsDialog.tsx` (create)
- `src/renderer/src/components/KeyboardShortcutsDialog.test.tsx` (create)
- `src/renderer/src/components/Composer.tsx` (convert to `forwardRef`, add a
  `focus()` handle — do not change any existing behavior)
- `src/renderer/src/App.tsx` (wire the hook, the dialog state, the Composer ref,
  and the Help item `onSelect`)
- `src/renderer/src/App.test.tsx` (add tests)
- `docs/plans/README.md` (status row only)

**Out of scope** (do NOT touch, even though they look related):

- `src/main/**`, `src/preload/**`, `src/shared/**` — no IPC, no Electron
  `Menu`/accelerator work. These shortcuts are renderer-only by design.
- `src/renderer/src/ui/Dialog.tsx` — the primitive is sufficient as-is.
- `Composer.tsx`'s submit / auto-grow / context logic — only add the ref handle.
- Do **not** add a global `Esc` handler, and do **not** wire `Mod+Enter`
  globally (both are already handled locally — see "Current state").
- Do **not** add an Electron application menu or OS-level accelerators.

## Git workflow

- Per the project CLAUDE.md: create a branch `advisor/084-keyboard-shortcuts`
  (worktree only if the operator asks).
- Commit per step or logical unit; conventional-commit style (see `git log`):
  e.g. `feat(shortcuts): add keyboard shortcut registry and global hook`.
- Do **not** push or open a PR unless the operator instructed it.

## Steps

### Step 1: Create the shortcut registry (single source of truth)

Create `src/renderer/src/shortcuts/registry.ts`. It defines the shortcut data
plus the two pure helpers used by both the hook and the dialog.

```ts
export type ShortcutId =
  | 'new-plan'
  | 'focus-composer'
  | 'submit-composer'
  | 'open-settings'
  | 'show-shortcuts'
  | 'toggle-theme'
  | 'cancel'

export interface KeyBinding {
  /** primary key; compared case-insensitively against KeyboardEvent.key */
  key: string
  /** requires the platform "mod" key: Cmd on macOS, Ctrl elsewhere */
  mod?: boolean
  shift?: boolean
}

export type ShortcutCategory = 'Plans' | 'Navigation' | 'General'

export interface Shortcut {
  id: ShortcutId
  description: string
  category: ShortcutCategory
  binding: KeyBinding
  /** true = dispatched by the global keyboard hook; false = handled locally / informational */
  global: boolean
}

export const IS_MAC =
  typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/i.test(navigator.platform)

export const SHORTCUTS: Shortcut[] = [
  { id: 'new-plan',        description: 'New plan',                  category: 'Plans',      binding: { key: 'n', mod: true },             global: true },
  { id: 'focus-composer',  description: 'Focus the composer',        category: 'Plans',      binding: { key: 'l', mod: true },             global: true },
  { id: 'submit-composer', description: 'Generate / send plan',      category: 'Plans',      binding: { key: 'Enter', mod: true },         global: false },
  { id: 'open-settings',   description: 'Open settings',             category: 'Navigation', binding: { key: ',', mod: true },             global: true },
  { id: 'show-shortcuts',  description: 'Show keyboard shortcuts',   category: 'General',    binding: { key: '/', mod: true },             global: true },
  { id: 'toggle-theme',    description: 'Toggle light / dark theme', category: 'General',    binding: { key: 'd', mod: true, shift: true },global: true },
  { id: 'cancel',          description: 'Close dialog / cancel inline edit', category: 'General', binding: { key: 'Escape' },          global: false }
]

/** Does this keyboard event match the binding? `isMac` is injectable for tests. */
export function eventMatchesBinding(e: KeyboardEvent, b: KeyBinding, isMac: boolean = IS_MAC): boolean {
  const modActive = isMac ? e.metaKey : e.ctrlKey
  const otherMod = isMac ? e.ctrlKey : e.metaKey
  if (Boolean(b.mod) !== modActive) return false
  // when a mod is required, the opposite platform mod must NOT also be held
  if (b.mod && otherMod) return false
  if (Boolean(b.shift) !== e.shiftKey) return false
  return e.key.toLowerCase() === b.key.toLowerCase()
}

/** Render a binding as display tokens, e.g. ['⌘','N'] on mac, ['Ctrl','N'] elsewhere. */
export function formatBinding(b: KeyBinding, isMac: boolean = IS_MAC): string[] {
  const tokens: string[] = []
  if (b.mod) tokens.push(isMac ? '⌘' : 'Ctrl')
  if (b.shift) tokens.push(isMac ? '⇧' : 'Shift')
  tokens.push(displayKey(b.key))
  return tokens
}

function displayKey(key: string): string {
  if (key === 'Enter') return 'Enter'
  if (key === 'Escape') return 'Esc'
  return key.length === 1 ? key.toUpperCase() : key
}
```

**Verify**: `npm run typecheck` → exit 0.

### Step 2: Test the registry helpers

Create `src/renderer/src/shortcuts/registry.test.ts`. Cover: a mod match on
non-mac (ctrl) and mac (meta); a shift-required binding; the `otherMod`
rejection (Ctrl held on mac for a mod binding must NOT match); case-insensitive
key match; and `formatBinding` token output for mac vs non-mac.

Pattern (a non-mac KeyboardEvent in jsdom; pass `isMac` explicitly for
determinism):

```ts
import { describe, it, expect } from 'vitest'
import { eventMatchesBinding, formatBinding } from './registry'

const ev = (init: Partial<KeyboardEvent>): KeyboardEvent =>
  new KeyboardEvent('keydown', init as KeyboardEventInit)

describe('eventMatchesBinding', () => {
  it('matches Ctrl+N on non-mac', () => {
    expect(eventMatchesBinding(ev({ key: 'n', ctrlKey: true }), { key: 'n', mod: true }, false)).toBe(true)
  })
  it('matches Cmd+N on mac', () => {
    expect(eventMatchesBinding(ev({ key: 'n', metaKey: true }), { key: 'n', mod: true }, true)).toBe(true)
  })
  it('does not match Ctrl+N on mac (wrong mod key)', () => {
    expect(eventMatchesBinding(ev({ key: 'n', ctrlKey: true }), { key: 'n', mod: true }, true)).toBe(false)
  })
  it('requires shift when the binding requires it', () => {
    const b = { key: 'd', mod: true, shift: true }
    expect(eventMatchesBinding(ev({ key: 'D', ctrlKey: true, shiftKey: true }), b, false)).toBe(true)
    expect(eventMatchesBinding(ev({ key: 'd', ctrlKey: true }), b, false)).toBe(false)
  })
})

describe('formatBinding', () => {
  it('renders mac glyphs', () => {
    expect(formatBinding({ key: 'd', mod: true, shift: true }, true)).toEqual(['⌘', '⇧', 'D'])
  })
  it('renders text modifiers off-mac', () => {
    expect(formatBinding({ key: ',', mod: true }, false)).toEqual(['Ctrl', ','])
  })
})
```

**Verify**: `npm test -- src/renderer/src/shortcuts/registry.test.ts` → all pass.

### Step 3: Create the global keyboard hook

Create `src/renderer/src/shortcuts/useKeyboardShortcuts.ts`. It registers a
single `window` `keydown` listener once and dispatches to the latest handlers
held in a ref (so passing fresh inline handlers each render does not re-bind the
listener).

```ts
import { useEffect, useRef } from 'react'
import { SHORTCUTS, eventMatchesBinding, type ShortcutId } from './registry'

export type ShortcutHandlers = Partial<Record<ShortcutId, () => void>>

export function useKeyboardShortcuts(handlers: ShortcutHandlers): void {
  const handlersRef = useRef(handlers)
  useEffect(() => {
    handlersRef.current = handlers
  })

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      for (const s of SHORTCUTS) {
        if (!s.global) continue
        const handler = handlersRef.current[s.id]
        if (!handler) continue
        if (eventMatchesBinding(e, s.binding)) {
          e.preventDefault()
          handler()
          return
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
```

**Verify**: `npm run typecheck` → exit 0.

### Step 4: Test the hook

Create `src/renderer/src/shortcuts/useKeyboardShortcuts.test.tsx`. jsdom's
`navigator.platform` is not mac, so use `ctrlKey` in events. Render a tiny
harness that calls the hook, fire `keydown` on `window`, and assert dispatch.

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, fireEvent } from '@testing-library/react'
import { useKeyboardShortcuts, type ShortcutHandlers } from './useKeyboardShortcuts'

function Harness({ handlers }: { handlers: ShortcutHandlers }): JSX.Element {
  useKeyboardShortcuts(handlers)
  return <div>harness</div>
}

describe('useKeyboardShortcuts', () => {
  it('invokes the handler for a matching global shortcut (Ctrl+N → new-plan)', () => {
    const onNew = vi.fn()
    render(<Harness handlers={{ 'new-plan': onNew }} />)
    fireEvent.keyDown(window, { key: 'n', ctrlKey: true })
    expect(onNew).toHaveBeenCalledTimes(1)
  })

  it('ignores keys with no registered handler', () => {
    const onNew = vi.fn()
    render(<Harness handlers={{ 'new-plan': onNew }} />)
    fireEvent.keyDown(window, { key: ',', ctrlKey: true }) // open-settings, not provided
    expect(onNew).not.toHaveBeenCalled()
  })

  it('does not fire a mod shortcut without the mod key', () => {
    const onNew = vi.fn()
    render(<Harness handlers={{ 'new-plan': onNew }} />)
    fireEvent.keyDown(window, { key: 'n' })
    expect(onNew).not.toHaveBeenCalled()
  })
})
```

**Verify**: `npm test -- src/renderer/src/shortcuts` → all pass.

### Step 5: Create the KeyboardShortcutsDialog component

Create `src/renderer/src/components/KeyboardShortcutsDialog.tsx`. It is a
controlled Radix dialog that renders `SHORTCUTS` grouped by category, with each
binding shown as `<kbd>` chips via `formatBinding`.

```tsx
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@ui'
import { SHORTCUTS, formatBinding, type ShortcutCategory } from '../shortcuts/registry'

const CATEGORY_ORDER: ShortcutCategory[] = ['Plans', 'Navigation', 'General']

export function KeyboardShortcutsDialog({
  open,
  onOpenChange
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}): JSX.Element {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(480px,calc(100vw-32px))]">
        <DialogTitle>Keyboard shortcuts</DialogTitle>
        <DialogDescription>Work faster with these key bindings.</DialogDescription>
        <div className="mt-4 flex flex-col gap-4">
          {CATEGORY_ORDER.map((category) => {
            const items = SHORTCUTS.filter((s) => s.category === category)
            if (items.length === 0) return null
            return (
              <section key={category}>
                <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-soft">
                  {category}
                </h3>
                <ul className="flex flex-col">
                  {items.map((s) => (
                    <li
                      key={s.id}
                      className="flex items-center justify-between py-1.5 text-[13px] text-ink"
                    >
                      <span>{s.description}</span>
                      <span className="flex items-center gap-1">
                        {formatBinding(s.binding).map((token, i) => (
                          <kbd
                            key={i}
                            className="rounded border border-line bg-[var(--rail-bg)] px-1.5 py-0.5 font-mono text-[11px] leading-none text-ink-soft"
                          >
                            {token}
                          </kbd>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      </DialogContent>
    </Dialog>
  )
}
```

**Verify**: `npm run typecheck` → exit 0.

### Step 6: Test the dialog

Create `src/renderer/src/components/KeyboardShortcutsDialog.test.tsx`. Model on
`src/renderer/src/ui/Dialog.test.tsx`. Render with `open={true}` and assert it
shows the title and a couple of known descriptions, plus at least one `<kbd>`.

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { KeyboardShortcutsDialog } from './KeyboardShortcutsDialog'

describe('KeyboardShortcutsDialog', () => {
  it('lists the shortcuts when open', () => {
    render(<KeyboardShortcutsDialog open onOpenChange={vi.fn()} />)
    expect(screen.getByText('Keyboard shortcuts')).toBeInTheDocument()
    expect(screen.getByText('New plan')).toBeInTheDocument()
    expect(screen.getByText('Open settings')).toBeInTheDocument()
    expect(screen.getByText('Toggle light / dark theme')).toBeInTheDocument()
  })

  it('renders nothing when closed', () => {
    render(<KeyboardShortcutsDialog open={false} onOpenChange={vi.fn()} />)
    expect(screen.queryByText('New plan')).not.toBeInTheDocument()
  })
})
```

**Verify**: `npm test -- src/renderer/src/components/KeyboardShortcutsDialog.test.tsx` → all pass.

### Step 7: Expose a `focus()` handle on Composer

Convert `Composer` to `forwardRef` and expose `{ focus }`. Keep **all** existing
behavior (props, auto-grow, submit) unchanged — only add the handle.

In `src/renderer/src/components/Composer.tsx`:

1. Update the React import to include `forwardRef` and `useImperativeHandle`:
   `import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'`
2. Export a handle type next to `ComposerConfig`:
   ```ts
   export interface ComposerHandle {
     focus: () => void
   }
   ```
3. Change the declaration from a plain function to `forwardRef`. The props stay
   identical; add `ref` as the second arg:
   ```tsx
   export const Composer = forwardRef<ComposerHandle, {
     mode: 'create' | 'revise'
     busy?: boolean
     onSubmit: (config: ComposerConfig) => void
   }>(function Composer({ mode, busy, onSubmit }, ref): JSX.Element {
   ```
   and close it at the end with `})` instead of `}`.
4. Just after `const taRef = useRef<HTMLTextAreaElement>(null)`, add:
   ```tsx
   useImperativeHandle(ref, () => ({ focus: () => taRef.current?.focus() }), [])
   ```

**Verify**: `npm run typecheck` → exit 0. `npm test -- src/renderer/src/components/Composer.test.tsx` → existing tests still pass.

### Step 8: Wire it all into App

In `src/renderer/src/App.tsx`:

1. Add imports (top of file, near the other renderer imports):
   ```ts
   import { Composer, type ComposerConfig, type ComposerHandle } from './components/Composer'
   import { useKeyboardShortcuts } from './shortcuts/useKeyboardShortcuts'
   import { KeyboardShortcutsDialog } from './components/KeyboardShortcutsDialog'
   ```
   (The existing `import { Composer, type ComposerConfig } from './components/Composer'`
   at `App.tsx:6` should be replaced by the line above — merge, don't duplicate.)
2. Inside the component, with the other `useState`/`useRef` calls, add:
   ```ts
   const [shortcutsOpen, setShortcutsOpen] = useState(false)
   const composerRef = useRef<ComposerHandle>(null)
   ```
3. Register the shortcuts. Place this call **after** `startResize`
   (defined ~`App.tsx:330-344`) and **before** the first early return
   `if (!vaultDir)` (`App.tsx:346`). All referenced values are in scope there:
   ```ts
   useKeyboardShortcuts({
     'new-plan': newPlan,
     'focus-composer': () => composerRef.current?.focus(),
     'open-settings': () => setView('settings'),
     'show-shortcuts': () => setShortcutsOpen(true),
     'toggle-theme': () => setTheme(theme === 'dark' ? 'light' : 'dark')
   })
   ```
4. Make the Help item open the dialog — add `onSelect` to the existing
   "Keyboard shortcuts" `DropdownMenuItem` (`App.tsx:449`):
   ```tsx
   <DropdownMenuItem
     className="flex items-center gap-2"
     onSelect={() => setShortcutsOpen(true)}
   >
   ```
5. Render the dialog inside the **workspace** `return (...)`. Add it as the last
   child of the outer `<div className={'shell' …}>`, just before its closing
   `</div>` (`App.tsx:507`):
   ```tsx
       <KeyboardShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
     </div>
   )
   ```
6. Pass the ref to the Composer (`App.tsx:504`):
   ```tsx
   <Composer ref={composerRef} mode={composerMode} busy={generatingPath !== null} onSubmit={submitComposer} />
   ```

**Verify**: `npm run typecheck` → exit 0. `npm run lint` → exit 0 (watch for
`react-hooks/exhaustive-deps` on the hook call — the handlers are inline and the
hook holds them in a ref, so no deps array is needed at the call site).

### Step 9: Add App integration tests

In `src/renderer/src/App.test.tsx`, add two tests modeled on the existing
Help-menu test (`App.test.tsx:179-195`, which uses `userEvent` and waits for the
rail to render):

1. **Help → Keyboard shortcuts opens the dialog**:
   ```tsx
   it('opens the Keyboard shortcuts dialog from the Help menu', async () => {
     const user = userEvent.setup()
     render(<App />)
     await screen.findByRole('button', { name: 'Plan A todo' })
     await user.click(screen.getByRole('button', { name: 'Help' }))
     await user.click(await screen.findByRole('menuitem', { name: 'Keyboard shortcuts' }))
     expect(await screen.findByRole('dialog')).toBeInTheDocument()
     expect(screen.getByText('New plan')).toBeInTheDocument()
   })
   ```
2. **The `Mod+/` shortcut opens the dialog** (jsdom is non-mac → use `ctrlKey`):
   ```tsx
   it('opens the Keyboard shortcuts dialog via Ctrl+/', async () => {
     render(<App />)
     await screen.findByPlaceholderText(/Describe the task/)
     fireEvent.keyDown(window, { key: '/', ctrlKey: true })
     expect(await screen.findByRole('dialog')).toBeInTheDocument()
     expect(screen.getByText('Toggle light / dark theme')).toBeInTheDocument()
   })
   ```
   (`fireEvent` and `screen` are already imported in this file;
   `userEvent` is too.)

**Verify**: `npm test -- src/renderer/src/App.test.tsx` → all pass, including the
existing `opens the Help menu showing the Changelog item…` test (your `onSelect`
addition must not change the SVG counts it asserts — it doesn't).

### Step 10: Full verification + index update

Run the full gates, then mark this plan DONE in `docs/plans/README.md`
(add its row — see "Done criteria").

**Verify**:
- `npm run typecheck` → exit 0
- `npm test` → all pass (the suite was 212 green at the last index note; you add
  ~10 tests across the new files + 2 in App.test)
- `npm run lint` → exit 0
- `npm run build` → exit 0

## Test plan

New tests, each following the named exemplar:

- `src/renderer/src/shortcuts/registry.test.ts` — pure-helper unit tests
  (`eventMatchesBinding` mac/non-mac/shift/otherMod/case; `formatBinding`
  tokens). No DOM needed.
- `src/renderer/src/shortcuts/useKeyboardShortcuts.test.tsx` — hook dispatch
  (matching shortcut fires; unregistered id ignored; missing mod ignored).
  Model: a minimal harness component + `fireEvent.keyDown(window, …)`.
- `src/renderer/src/components/KeyboardShortcutsDialog.test.tsx` — dialog
  renders descriptions when open, nothing when closed. Model:
  `src/renderer/src/ui/Dialog.test.tsx`.
- `src/renderer/src/App.test.tsx` — two added tests (Help-click opens dialog;
  `Ctrl+/` opens dialog). Model: `App.test.tsx:179-195`.

Verification: `npm test` → all pass, including the new tests above.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `npm run typecheck` exits 0
- [ ] `npm run lint` exits 0
- [ ] `npm test` exits 0; the new test files exist and pass; the two added
      App tests pass; the pre-existing Help-menu test still passes
- [ ] `npm run build` exits 0
- [ ] `src/renderer/src/shortcuts/registry.ts`,
      `src/renderer/src/shortcuts/useKeyboardShortcuts.ts`, and
      `src/renderer/src/components/KeyboardShortcutsDialog.tsx` exist
- [ ] In the running app, the Help dropdown's "Keyboard shortcuts" item opens a
      dialog listing the bindings; `Mod+N` starts a new plan, `Mod+,` opens
      Settings, `Mod+Shift+D` toggles theme, `Mod+L` focuses the composer,
      `Mod+/` opens the dialog (manual smoke check via `npm run dev`)
- [ ] No files outside the in-scope list are modified (`git status`)
- [ ] `docs/plans/README.md` has an `084` row with status `DONE`

## STOP conditions

Stop and report back (do not improvise) if:

- The drift check shows `App.tsx`, `Composer.tsx`, or `Dialog.tsx` changed since
  `c49af80` in a way that makes the "Current state" excerpts (esp. the Help
  `DropdownMenuItem` block, the Composer signature, or the early-return
  structure) no longer match — re-locate the anchors before editing.
- The Help dropdown no longer contains a "Keyboard shortcuts" item, or its
  surrounding structure changed enough that adding `onSelect` is ambiguous.
- Converting `Composer` to `forwardRef` breaks `Composer.test.tsx` and the cause
  is not an obvious mechanical mismatch.
- A chosen binding collides with an Electron/OS default that preventDefault does
  not suppress (e.g. the OS swallows `Mod+,` before the renderer sees it) — note
  it and propose an alternate key rather than guessing.
- Any verification fails twice after a reasonable fix attempt.

## Maintenance notes

For whoever owns this next:

- **The registry is the single source of truth.** To add a shortcut: add a
  `Shortcut` entry (with `global: true` and a `Mod`-gated binding to stay
  input-safe), then add its handler to the `useKeyboardShortcuts({...})` call in
  `App.tsx`. The dialog updates automatically. Keep new global bindings
  `Mod`-gated unless you also add an "input focused?" guard to the hook.
- **`IS_MAC` is defined twice** — once in `App.tsx:57` (for titlebar layout) and
  once in `registry.ts` (for shortcut matching/formatting). They are
  intentionally independent; if you consolidate, have `App.tsx` import from the
  registry, and re-run `App.test.tsx`.
- **The dialog mounts only in the workspace render path.** `Mod+/` fired while
  the full-screen Settings view is open will set `shortcutsOpen` but the dialog
  is not mounted there. If that matters later, lift `<KeyboardShortcutsDialog>`
  above the `view === 'settings'` early return. Low priority — the Help menu
  that triggers it is workspace-only anyway.
- **Deferred out of scope (intentionally):** an `Esc`-cancels-generation
  shortcut (risky to globalize against Radix/inline-edit `Esc` handling), and an
  OS-level Electron application menu with accelerators (would belong in
  `src/main`, needs IPC, and duplicates these renderer bindings). Revisit if the
  product wants native menu parity.
- A reviewer should scrutinize: that the existing Help-menu SVG-count test still
  passes (the `onSelect` addition must not alter icon markup), and that the
  global `keydown` listener is added exactly once (the hook's binding effect has
  an empty deps array on purpose; latest handlers come via `handlersRef`).
```
