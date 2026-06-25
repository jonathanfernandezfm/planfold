# Planfold UI Component Library Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a reusable in-app component library wrapping Radix UI primitives, styled with Tailwind v4 + cva, and prove it by migrating the Composer's model & effort menus.

**Architecture:** Tailwind v4 is added via `@tailwindcss/vite` with a CSS-first `@theme` block that bridges the existing `global.css` design tokens (single source of truth stays in `global.css`). Components live in `src/renderer/src/ui` behind a new `@ui` alias, each a thin wrapper over an individual `@radix-ui/react-*` package, styled with Tailwind utilities and `cva` variants merged through a `cn()` helper.

**Tech Stack:** Electron + React 18 + TypeScript, electron-vite (Vite 5), Vitest + @testing-library/react (jsdom), Tailwind v4, Radix UI, class-variance-authority, clsx, tailwind-merge.

**Spec:** `docs/superpowers/specs/2026-06-25-ui-component-library-design.md`

---

## File Structure

**Created:**
- `src/renderer/src/theme/tailwind.css` — Tailwind import (no Preflight) + `@theme` token bridge.
- `src/renderer/src/ui/lib/cn.ts` — `cn()` className merge helper.
- `src/renderer/src/ui/lib/cn.test.ts` — test for `cn()`.
- `src/renderer/src/ui/Button.tsx` — cva-based Button (variant/size).
- `src/renderer/src/ui/Button.test.tsx`
- `src/renderer/src/ui/DropdownMenu.tsx` — styled Radix DropdownMenu parts.
- `src/renderer/src/ui/DropdownMenu.test.tsx`
- `src/renderer/src/ui/ContextMenu.tsx` — styled Radix ContextMenu parts.
- `src/renderer/src/ui/ContextMenu.test.tsx`
- `src/renderer/src/ui/Dialog.tsx` — styled Radix Dialog parts.
- `src/renderer/src/ui/Dialog.test.tsx`
- `src/renderer/src/ui/Tooltip.tsx` — styled Radix Tooltip parts.
- `src/renderer/src/ui/Tooltip.test.tsx`
- `src/renderer/src/ui/index.ts` — barrel export.
- `src/renderer/src/ui/index.test.ts` — barrel/alias smoke test.

**Modified:**
- `electron.vite.config.ts` — add `@tailwindcss/vite` plugin + `@ui` alias.
- `vitest.config.ts` — add `@ui` alias.
- `tsconfig.web.json` — add `@ui` path mappings.
- `src/renderer/src/main.tsx` — import `tailwind.css`.
- `vitest.setup.ts` — jsdom shims for Radix (pointer + layout APIs).
- `src/renderer/src/components/Composer.tsx` — migrate model & effort menus.
- `src/renderer/src/components/Composer.test.tsx` — update menu queries.
- `package.json` — new dependencies (via install commands).

---

## Task 1: Foundation — install deps, Tailwind v4, token bridge, aliases

**Files:**
- Modify: `package.json` (via npm install)
- Modify: `electron.vite.config.ts`
- Modify: `vitest.config.ts`
- Modify: `tsconfig.web.json`
- Create: `src/renderer/src/theme/tailwind.css`
- Modify: `src/renderer/src/main.tsx:1-7`

- [ ] **Step 1: Install runtime dependencies**

Run:
```bash
npm install @radix-ui/react-dropdown-menu @radix-ui/react-context-menu @radix-ui/react-dialog @radix-ui/react-tooltip class-variance-authority clsx tailwind-merge
```
Expected: packages added to `dependencies`, no peer-dep errors.

- [ ] **Step 2: Install dev dependencies**

Run:
```bash
npm install -D tailwindcss@^4 @tailwindcss/vite@^4 @testing-library/user-event
```
Expected: packages added to `devDependencies`.

- [ ] **Step 3: Register the Tailwind plugin and `@ui` alias in electron.vite.config.ts**

Replace the entire contents of `electron.vite.config.ts` with:

```ts
import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  main: {
    build: { rollupOptions: { input: { index: resolve('src/main/index.ts') } } }
  },
  preload: {
    build: {
      rollupOptions: {
        input: { index: resolve('src/preload/index.ts') },
        output: { format: 'cjs', entryFileNames: '[name].js' }
      }
    }
  },
  renderer: {
    root: 'src/renderer',
    resolve: {
      alias: {
        '@shared': resolve('src/shared'),
        '@ui': resolve('src/renderer/src/ui')
      }
    },
    build: { rollupOptions: { input: { index: resolve('src/renderer/index.html') } } },
    plugins: [react(), tailwindcss()]
  }
})
```

- [ ] **Step 4: Register the `@ui` alias in vitest.config.ts**

Replace the entire contents of `vitest.config.ts` with:

```ts
import { resolve } from 'path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@shared': resolve(__dirname, 'src/shared'),
      '@ui': resolve(__dirname, 'src/renderer/src/ui')
    }
  },
  test: {
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    environmentMatchGlobs: [['**/*.tsx', 'jsdom']]
  }
})
```

- [ ] **Step 5: Add `@ui` path mappings in tsconfig.web.json**

In `tsconfig.web.json`, replace the `"paths"` line:

```json
    "paths": { "@shared/*": ["src/shared/*"] }
```

with:

```json
    "paths": {
      "@shared/*": ["src/shared/*"],
      "@ui": ["src/renderer/src/ui/index.ts"],
      "@ui/*": ["src/renderer/src/ui/*"]
    }
```

- [ ] **Step 6: Create the Tailwind entry with token bridge**

Create `src/renderer/src/theme/tailwind.css`:

```css
/*
 * Tailwind v4 — imported WITHOUT Preflight so it does not reset the existing
 * global.css styling. global.css remains the single source of truth for the
 * design tokens; the @theme block below mirrors those same hex values so
 * Tailwind utilities (bg-accent, text-ink, border-line, font-ui, …) match.
 */
@layer theme, base, components, utilities;

@import 'tailwindcss/theme.css' layer(theme);
@import 'tailwindcss/utilities.css' layer(utilities);

@theme {
  --color-paper: #fcfbf9;
  --color-ink: #1e1b17;
  --color-ink-soft: #6b655c;
  --color-line: #eae6de;
  --color-card: #ffffff;
  --color-accent: #5b53e0;
  --color-accent-soft: #eeedfb;
  --color-doing: #e9a23b;
  --color-done: #4ca06a;
  --color-todo: #9a948a;

  /* shadcn-style semantic aliases mapped onto the same palette */
  --color-background: #fcfbf9;
  --color-foreground: #1e1b17;
  --color-border: #eae6de;
  --color-primary: #5b53e0;
  --color-muted-foreground: #6b655c;

  --font-ui: 'Inter', system-ui, sans-serif;
  --font-read: 'Newsreader', Georgia, serif;
  --font-mono: 'JetBrains Mono', monospace;
}

/*
 * Without Preflight, Tailwind's `border` utility sets border-width but leaves
 * border-style as the browser default (none → invisible). Restore solid so
 * `border` works. Existing global.css always uses the `border:` shorthand with
 * an explicit style, so it is unaffected.
 */
@layer base {
  *,
  ::before,
  ::after {
    border-style: solid;
  }
}
```

- [ ] **Step 7: Import tailwind.css in main.tsx**

In `src/renderer/src/main.tsx`, change the import block so it reads:

```tsx
import React from 'react'
import { createRoot } from 'react-dom/client'
import './theme/global.css'
import './theme/tailwind.css'
import App from './App'

createRoot(document.getElementById('root')!).render(<App />)
```

- [ ] **Step 8: Verify typecheck passes**

Run: `npm run typecheck`
Expected: PASS — no type errors. (Confirms the new aliases and config compile.)

- [ ] **Step 9: Verify the renderer builds with Tailwind**

Run: `npm run build`
Expected: PASS — build completes with renderer bundle emitted, no Tailwind/plugin errors.

- [ ] **Step 10: Commit**

```bash
git add package.json package-lock.json electron.vite.config.ts vitest.config.ts tsconfig.web.json src/renderer/src/theme/tailwind.css src/renderer/src/main.tsx
git commit -m "build: add Tailwind v4, Radix deps, and @ui alias foundation"
```

---

## Task 2: `cn()` className helper

**Files:**
- Create: `src/renderer/src/ui/lib/cn.ts`
- Test: `src/renderer/src/ui/lib/cn.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/renderer/src/ui/lib/cn.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { cn } from './cn'

describe('cn', () => {
  it('joins truthy class names and drops falsy ones', () => {
    expect(cn('a', false, 'b', undefined, 'c')).toBe('a b c')
  })

  it('lets later Tailwind classes win conflicts', () => {
    expect(cn('px-2 text-ink', 'px-4')).toBe('text-ink px-4')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- src/renderer/src/ui/lib/cn.test.ts`
Expected: FAIL — cannot resolve `./cn`.

- [ ] **Step 3: Implement `cn`**

Create `src/renderer/src/ui/lib/cn.ts`:

```ts
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test -- src/renderer/src/ui/lib/cn.test.ts`
Expected: PASS — both assertions green.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/ui/lib/cn.ts src/renderer/src/ui/lib/cn.test.ts
git commit -m "feat(ui): add cn() className merge helper"
```

---

## Task 3: Button component

**Files:**
- Create: `src/renderer/src/ui/Button.tsx`
- Test: `src/renderer/src/ui/Button.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `src/renderer/src/ui/Button.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { Button } from './Button'

describe('Button', () => {
  it('renders its children and fires onClick', () => {
    const onClick = vi.fn()
    render(<Button onClick={onClick}>Save</Button>)
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('applies the danger variant styling', () => {
    render(<Button variant="danger">Delete</Button>)
    expect(screen.getByRole('button', { name: 'Delete' }).className).toContain('text-[#a23b3b]')
  })

  it('forwards disabled and merges a custom className', () => {
    render(
      <Button disabled className="w-full">
        X
      </Button>
    )
    const btn = screen.getByRole('button', { name: 'X' })
    expect(btn).toBeDisabled()
    expect(btn.className).toContain('w-full')
  })

  it('defaults type to button', () => {
    render(<Button>Go</Button>)
    expect(screen.getByRole('button', { name: 'Go' })).toHaveAttribute('type', 'button')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- src/renderer/src/ui/Button.test.tsx`
Expected: FAIL — cannot resolve `./Button`.

- [ ] **Step 3: Implement Button**

Create `src/renderer/src/ui/Button.tsx`:

```tsx
import { forwardRef } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from './lib/cn'

const button = cva(
  'inline-flex items-center justify-center gap-1.5 font-ui font-medium rounded-full cursor-pointer transition-opacity disabled:opacity-40 disabled:cursor-default',
  {
    variants: {
      variant: {
        primary: 'bg-accent text-white hover:opacity-90',
        ghost: 'bg-paper text-ink-soft border border-line hover:bg-[#F1EEE8] hover:text-ink',
        danger: 'bg-white text-[#a23b3b] border border-[#eccaca] hover:bg-[#fdf5f5]'
      },
      size: {
        sm: 'text-xs px-3 py-1',
        md: 'text-[13px] px-4 py-2'
      }
    },
    defaultVariants: { variant: 'primary', size: 'md' }
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof button> {}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, type = 'button', ...props },
  ref
) {
  return (
    <button ref={ref} type={type} className={cn(button({ variant, size }), className)} {...props} />
  )
})
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test -- src/renderer/src/ui/Button.test.tsx`
Expected: PASS — all four assertions green.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/ui/Button.tsx src/renderer/src/ui/Button.test.tsx
git commit -m "feat(ui): add Button with cva variants"
```

---

## Task 4: jsdom Radix shims + DropdownMenu component

**Files:**
- Modify: `vitest.setup.ts`
- Create: `src/renderer/src/ui/DropdownMenu.tsx`
- Test: `src/renderer/src/ui/DropdownMenu.test.tsx`

- [ ] **Step 1: Add jsdom shims for Radix**

Radix menus/dialogs use pointer-capture, `PointerEvent`, `ResizeObserver`, and
`scrollIntoView`, none of which jsdom implements. Replace the entire contents of
`vitest.setup.ts` with:

```ts
import '@testing-library/jest-dom'

// --- jsdom shims for Radix UI (pointer + layout APIs jsdom lacks) ---
if (typeof globalThis.PointerEvent === 'undefined') {
  class PointerEventShim extends MouseEvent {
    public pointerId: number
    constructor(type: string, params: PointerEventInit = {}) {
      super(type, params)
      this.pointerId = params.pointerId ?? 1
    }
  }
  // @ts-expect-error partial PointerEvent shim is sufficient for tests
  globalThis.PointerEvent = PointerEventShim
}

if (typeof globalThis.ResizeObserver === 'undefined') {
  class ResizeObserverShim {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  globalThis.ResizeObserver = ResizeObserverShim as unknown as typeof ResizeObserver
}

if (!Element.prototype.hasPointerCapture) {
  Element.prototype.hasPointerCapture = (): boolean => false
}
if (!Element.prototype.setPointerCapture) {
  Element.prototype.setPointerCapture = (): void => {}
}
if (!Element.prototype.releasePointerCapture) {
  Element.prototype.releasePointerCapture = (): void => {}
}
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = (): void => {}
}
```

- [ ] **Step 2: Write the failing test**

Create `src/renderer/src/ui/DropdownMenu.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem
} from './DropdownMenu'

function Example({ onPick }: { onPick: () => void }): JSX.Element {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger>Open menu</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem active>Opus</DropdownMenuItem>
        <DropdownMenuItem onSelect={onPick}>Sonnet</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

describe('DropdownMenu', () => {
  it('is closed until the trigger is clicked', () => {
    render(<Example onPick={vi.fn()} />)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('opens on trigger click and fires the item onSelect', async () => {
    const user = userEvent.setup()
    const onPick = vi.fn()
    render(<Example onPick={onPick} />)
    await user.click(screen.getByRole('button', { name: 'Open menu' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Sonnet' }))
    expect(onPick).toHaveBeenCalledOnce()
  })

  it('marks the active item with the accent style', async () => {
    const user = userEvent.setup()
    render(<Example onPick={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: 'Open menu' }))
    expect((await screen.findByRole('menuitem', { name: 'Opus' })).className).toContain(
      'text-accent'
    )
  })
})
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `npm test -- src/renderer/src/ui/DropdownMenu.test.tsx`
Expected: FAIL — cannot resolve `./DropdownMenu`.

- [ ] **Step 4: Implement DropdownMenu**

Create `src/renderer/src/ui/DropdownMenu.tsx`:

```tsx
import * as React from 'react'
import * as RD from '@radix-ui/react-dropdown-menu'
import { cn } from './lib/cn'

export const DropdownMenu = RD.Root
export const DropdownMenuTrigger = RD.Trigger

export function DropdownMenuContent({
  className,
  align = 'start',
  sideOffset = 8,
  ...props
}: React.ComponentPropsWithoutRef<typeof RD.Content>): JSX.Element {
  return (
    <RD.Portal>
      <RD.Content
        align={align}
        sideOffset={sideOffset}
        className={cn(
          'z-30 flex min-w-[150px] flex-col gap-0.5 rounded-xl border border-line bg-card p-1.5 shadow-[0_14px_36px_rgba(30,27,23,0.16)]',
          className
        )}
        {...props}
      />
    </RD.Portal>
  )
}

export interface DropdownMenuItemProps
  extends React.ComponentPropsWithoutRef<typeof RD.Item> {
  active?: boolean
}

export function DropdownMenuItem({
  className,
  active,
  ...props
}: DropdownMenuItemProps): JSX.Element {
  return (
    <RD.Item
      className={cn(
        'cursor-pointer select-none rounded-lg px-2.5 py-1.5 text-[12.5px] text-ink outline-none data-[highlighted]:bg-[#F1EEE8]',
        active && 'font-semibold text-accent',
        className
      )}
      {...props}
    />
  )
}

export function DropdownMenuSeparator({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof RD.Separator>): JSX.Element {
  return <RD.Separator className={cn('my-1 h-px bg-line', className)} {...props} />
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `npm test -- src/renderer/src/ui/DropdownMenu.test.tsx`
Expected: PASS — all three assertions green. (Confirms the jsdom shims work.)

- [ ] **Step 6: Commit**

```bash
git add vitest.setup.ts src/renderer/src/ui/DropdownMenu.tsx src/renderer/src/ui/DropdownMenu.test.tsx
git commit -m "feat(ui): add DropdownMenu wrapper + jsdom Radix shims"
```

---

## Task 5: ContextMenu component

**Files:**
- Create: `src/renderer/src/ui/ContextMenu.tsx`
- Test: `src/renderer/src/ui/ContextMenu.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `src/renderer/src/ui/ContextMenu.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuItem
} from './ContextMenu'

describe('ContextMenu', () => {
  it('opens on right-click and fires the item onSelect', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(
      <ContextMenu>
        <ContextMenuTrigger>
          <span>target</span>
        </ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem onSelect={onSelect}>Rename</ContextMenuItem>
          <ContextMenuItem danger>Delete</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    )
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    fireEvent.contextMenu(screen.getByText('target'))
    await user.click(await screen.findByRole('menuitem', { name: 'Rename' }))
    expect(onSelect).toHaveBeenCalledOnce()
  })

  it('marks danger items with the danger color', async () => {
    render(
      <ContextMenu>
        <ContextMenuTrigger>
          <span>target</span>
        </ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem danger>Delete</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    )
    fireEvent.contextMenu(screen.getByText('target'))
    expect((await screen.findByRole('menuitem', { name: 'Delete' })).className).toContain(
      'text-[#a23b3b]'
    )
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- src/renderer/src/ui/ContextMenu.test.tsx`
Expected: FAIL — cannot resolve `./ContextMenu`.

- [ ] **Step 3: Implement ContextMenu**

Create `src/renderer/src/ui/ContextMenu.tsx`:

```tsx
import * as React from 'react'
import * as RC from '@radix-ui/react-context-menu'
import { cn } from './lib/cn'

export const ContextMenu = RC.Root
export const ContextMenuTrigger = RC.Trigger

export function ContextMenuContent({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof RC.Content>): JSX.Element {
  return (
    <RC.Portal>
      <RC.Content
        className={cn(
          'z-40 flex min-w-[160px] flex-col gap-0.5 rounded-xl border border-line bg-card p-1.5 shadow-[0_14px_36px_rgba(30,27,23,0.18)]',
          className
        )}
        {...props}
      />
    </RC.Portal>
  )
}

export interface ContextMenuItemProps
  extends React.ComponentPropsWithoutRef<typeof RC.Item> {
  danger?: boolean
}

export function ContextMenuItem({
  className,
  danger,
  ...props
}: ContextMenuItemProps): JSX.Element {
  return (
    <RC.Item
      className={cn(
        'cursor-pointer select-none rounded-lg px-2.5 py-1.5 text-[12.5px] text-ink outline-none data-[highlighted]:bg-[#F1EEE8]',
        danger && 'text-[#a23b3b]',
        className
      )}
      {...props}
    />
  )
}

export function ContextMenuSeparator({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof RC.Separator>): JSX.Element {
  return <RC.Separator className={cn('my-1 h-px bg-line', className)} {...props} />
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test -- src/renderer/src/ui/ContextMenu.test.tsx`
Expected: PASS — both assertions green.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/ui/ContextMenu.tsx src/renderer/src/ui/ContextMenu.test.tsx
git commit -m "feat(ui): add ContextMenu wrapper"
```

---

## Task 6: Dialog component

**Files:**
- Create: `src/renderer/src/ui/Dialog.tsx`
- Test: `src/renderer/src/ui/Dialog.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `src/renderer/src/ui/Dialog.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose
} from './Dialog'

function Example(): JSX.Element {
  return (
    <Dialog>
      <DialogTrigger>Open dialog</DialogTrigger>
      <DialogContent>
        <DialogTitle>Delete plan?</DialogTitle>
        <DialogDescription>This cannot be undone.</DialogDescription>
        <DialogClose>Cancel</DialogClose>
      </DialogContent>
    </Dialog>
  )
}

describe('Dialog', () => {
  it('opens on the trigger and shows the title and description', async () => {
    const user = userEvent.setup()
    render(<Example />)
    expect(screen.queryByText('Delete plan?')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Open dialog' }))
    expect(await screen.findByText('Delete plan?')).toBeInTheDocument()
    expect(screen.getByText('This cannot be undone.')).toBeInTheDocument()
  })

  it('closes when the close control is clicked', async () => {
    const user = userEvent.setup()
    render(<Example />)
    await user.click(screen.getByRole('button', { name: 'Open dialog' }))
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(screen.queryByText('Delete plan?')).not.toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- src/renderer/src/ui/Dialog.test.tsx`
Expected: FAIL — cannot resolve `./Dialog`.

- [ ] **Step 3: Implement Dialog**

Create `src/renderer/src/ui/Dialog.tsx`:

```tsx
import * as React from 'react'
import * as RDialog from '@radix-ui/react-dialog'
import { cn } from './lib/cn'

export const Dialog = RDialog.Root
export const DialogTrigger = RDialog.Trigger
export const DialogClose = RDialog.Close

export function DialogContent({
  className,
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof RDialog.Content>): JSX.Element {
  return (
    <RDialog.Portal>
      <RDialog.Overlay className="fixed inset-0 z-40 bg-black/30" />
      <RDialog.Content
        className={cn(
          'fixed left-1/2 top-1/2 z-50 w-[min(420px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-line bg-card p-5 shadow-[0_24px_60px_rgba(30,27,23,0.22)]',
          className
        )}
        {...props}
      >
        {children}
      </RDialog.Content>
    </RDialog.Portal>
  )
}

export function DialogTitle({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof RDialog.Title>): JSX.Element {
  return (
    <RDialog.Title className={cn('font-read text-lg font-semibold text-ink', className)} {...props} />
  )
}

export function DialogDescription({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof RDialog.Description>): JSX.Element {
  return (
    <RDialog.Description className={cn('mt-1 text-[13px] text-ink-soft', className)} {...props} />
  )
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test -- src/renderer/src/ui/Dialog.test.tsx`
Expected: PASS — both assertions green.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/ui/Dialog.tsx src/renderer/src/ui/Dialog.test.tsx
git commit -m "feat(ui): add Dialog wrapper"
```

---

## Task 7: Tooltip component

**Files:**
- Create: `src/renderer/src/ui/Tooltip.tsx`
- Test: `src/renderer/src/ui/Tooltip.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `src/renderer/src/ui/Tooltip.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { TooltipProvider, Tooltip, TooltipTrigger, TooltipContent } from './Tooltip'

describe('Tooltip', () => {
  it('shows its content on focus', async () => {
    render(
      <TooltipProvider delayDuration={0}>
        <Tooltip>
          <TooltipTrigger>info</TooltipTrigger>
          <TooltipContent>Helpful text</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    )
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    fireEvent.focus(screen.getByText('info'))
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Helpful text')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- src/renderer/src/ui/Tooltip.test.tsx`
Expected: FAIL — cannot resolve `./Tooltip`.

- [ ] **Step 3: Implement Tooltip**

Create `src/renderer/src/ui/Tooltip.tsx`:

```tsx
import * as React from 'react'
import * as RTooltip from '@radix-ui/react-tooltip'
import { cn } from './lib/cn'

export const TooltipProvider = RTooltip.Provider
export const Tooltip = RTooltip.Root
export const TooltipTrigger = RTooltip.Trigger

export function TooltipContent({
  className,
  sideOffset = 6,
  ...props
}: React.ComponentPropsWithoutRef<typeof RTooltip.Content>): JSX.Element {
  return (
    <RTooltip.Portal>
      <RTooltip.Content
        sideOffset={sideOffset}
        className={cn(
          'z-50 rounded-lg bg-ink px-2.5 py-1.5 text-xs text-paper shadow-[0_8px_20px_rgba(30,27,23,0.18)]',
          className
        )}
        {...props}
      />
    </RTooltip.Portal>
  )
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test -- src/renderer/src/ui/Tooltip.test.tsx`
Expected: PASS — content appears on focus.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/ui/Tooltip.tsx src/renderer/src/ui/Tooltip.test.tsx
git commit -m "feat(ui): add Tooltip wrapper"
```

---

## Task 8: Barrel export

**Files:**
- Create: `src/renderer/src/ui/index.ts`
- Test: `src/renderer/src/ui/index.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/renderer/src/ui/index.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import {
  cn,
  Button,
  DropdownMenu,
  DropdownMenuItem,
  ContextMenu,
  Dialog,
  TooltipProvider
} from '@ui'

describe('ui barrel', () => {
  it('re-exports the public components and helpers via the @ui alias', () => {
    expect(cn('a', 'b')).toBe('a b')
    expect(Button).toBeDefined()
    expect(DropdownMenu).toBeDefined()
    expect(DropdownMenuItem).toBeDefined()
    expect(ContextMenu).toBeDefined()
    expect(Dialog).toBeDefined()
    expect(TooltipProvider).toBeDefined()
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- src/renderer/src/ui/index.test.ts`
Expected: FAIL — cannot resolve `@ui` (no `index.ts` yet).

- [ ] **Step 3: Implement the barrel**

Create `src/renderer/src/ui/index.ts`:

```ts
export { cn } from './lib/cn'
export * from './Button'
export * from './DropdownMenu'
export * from './ContextMenu'
export * from './Dialog'
export * from './Tooltip'
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test -- src/renderer/src/ui/index.test.ts`
Expected: PASS — all exports resolve through the alias.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/ui/index.ts src/renderer/src/ui/index.test.ts
git commit -m "feat(ui): add barrel export"
```

---

## Task 9: Migrate Composer model & effort menus (integration proof)

**Files:**
- Modify: `src/renderer/src/components/Composer.tsx`
- Modify: `src/renderer/src/components/Composer.test.tsx`

**Context:** Replace the two hand-rolled `.ctl-wrap` blocks for **model** and **effort**
with `<DropdownMenu>` + `<Button>`. The **context** control keeps its existing hand-rolled
popover (out of scope), so the `popover` state and outside-click effect remain — only the
`'model'` and `'effort'` values are removed from the `Popover` union.

- [ ] **Step 1: Update the model & effort tests to use the dropdown**

In `src/renderer/src/components/Composer.test.tsx`:

(a) Add the user-event import after the existing testing-library import (line 2):

```tsx
import userEvent from '@testing-library/user-event'
```

(b) Replace the entire `it('changes the model via the inline popover', ...)` test (lines 35–43) with:

```tsx
  it('changes the model via the dropdown', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(<Composer mode="create" onSubmit={onSubmit} />)
    await user.click(screen.getByRole('button', { name: /Opus 4\.8/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Sonnet 4.6' }))
    fireEvent.change(screen.getByPlaceholderText(/Describe the task/), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    expect(onSubmit.mock.calls[0][0].model).toBe('claude-sonnet-4-6')
  })
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- src/renderer/src/components/Composer.test.tsx`
Expected: FAIL — `getByRole('menuitem', { name: 'Sonnet 4.6' })` not found (Composer still
renders the old `.popover` buttons, not Radix menu items).

- [ ] **Step 3: Import the new components in Composer.tsx**

In `src/renderer/src/components/Composer.tsx`, add after the existing imports (line 2):

```tsx
import {
  Button,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem
} from '@ui'
```

- [ ] **Step 4: Narrow the Popover type to what remains**

In `Composer.tsx`, change the `Popover` type (line 19) from:

```tsx
type Popover = null | 'model' | 'effort' | 'context'
```

to:

```tsx
type Popover = null | 'context'
```

- [ ] **Step 5: Replace the model control block**

In `Composer.tsx`, replace the model `.ctl-wrap` block (the first `<div className="ctl-wrap">…</div>`, lines 111–138) with:

```tsx
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm">
                  {modelLabel(model)} <span className="ctl-caret">▾</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                {MODELS.map((m) => (
                  <DropdownMenuItem
                    key={m.id}
                    active={m.id === model}
                    onSelect={() => setModel(m.id)}
                  >
                    {m.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
```

- [ ] **Step 6: Replace the effort control block**

In `Composer.tsx`, replace the effort `.ctl-wrap` block (the second `<div className="ctl-wrap">…</div>`, originally lines 139–166) with:

```tsx
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm">
                  think: {effort} <span className="ctl-caret">▾</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                {EFFORTS.map((e) => (
                  <DropdownMenuItem
                    key={e}
                    active={e === effort}
                    onSelect={() => setEffort(e)}
                  >
                    {e}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
```

- [ ] **Step 7: Run the Composer tests to verify they pass**

Run: `npm test -- src/renderer/src/components/Composer.test.tsx`
Expected: PASS — all six tests green (model dropdown, plus the unchanged context/keyboard/busy tests).

- [ ] **Step 8: Run the full test suite and typecheck**

Run: `npm test`
Expected: PASS — entire suite green.

Run: `npm run typecheck`
Expected: PASS — no type errors (confirms `setEffort` still receives an `Effort` and the
narrowed `Popover` type has no dangling references).

- [ ] **Step 9: Manually verify the menus in the running app**

Run: `npm run dev`
Expected: App launches. In the composer, the **Model** and **Effort** buttons open Radix
dropdowns; selecting an option updates the button label and the selected item shows the
accent style. The **+ Context** control still works as before. The rest of the UI looks
unchanged (no Preflight regressions). Close the app when done.

- [ ] **Step 10: Commit**

```bash
git add src/renderer/src/components/Composer.tsx src/renderer/src/components/Composer.test.tsx
git commit -m "feat(composer): migrate model & effort menus to @ui DropdownMenu"
```

---

## Done

The library lives in `src/renderer/src/ui` (Button, DropdownMenu, ContextMenu, Dialog,
Tooltip) behind `@ui`, styled with Tailwind v4 tokens bridged from `global.css`, and the
Composer's model & effort menus prove it in the real app. Follow-up plan: migrate the
context-dirs popover, VaultTree `.menu`/`.ctxmenu`, and TaskList checkboxes.
