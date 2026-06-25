# Radix Primitives Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate Planfold's remaining hand-rolled interactive UI to Radix primitives and thin `@ui` wrappers while preserving current behavior and visual styling.

**Architecture:** Keep the existing `src/renderer/src/ui` wrapper layer as the public surface. Add missing Radix wrappers for low-level primitives, popovers, collapsibles, toggle groups, checkboxes, labels, text inputs, and textareas; then migrate feature components in narrow slices so each change is independently testable.

**Tech Stack:** Electron + React 18 + TypeScript, electron-vite, Vitest + Testing Library, Tailwind v4 utility classes, Radix UI primitives, cva, `cn()`.

---

## Current Component Map

**Already Radix-backed:**
- `src/renderer/src/ui/DropdownMenu.tsx`
- `src/renderer/src/ui/ContextMenu.tsx`
- `src/renderer/src/ui/Dialog.tsx`
- `src/renderer/src/ui/Tooltip.tsx`

**Needs Radix foundation changes:**
- `src/renderer/src/ui/Button.tsx` currently renders a native `<button>`.
- No `@ui` wrappers exist for Radix `Primitive`, `Popover`, `Collapsible`, `ToggleGroup`, `Checkbox`, `Label`, text input, or textarea.

**Feature components with native/custom controls:**
- `src/renderer/src/App.tsx`: native buttons for vault picking and new plan.
- `src/renderer/src/components/Composer.tsx`: native textarea, custom context popover, native send/remove/add buttons.
- `src/renderer/src/components/VaultTree.tsx`: native rename inputs, native row/action buttons, custom fixed context menu, custom folder collapse state UI.
- `src/renderer/src/components/InlineActivity.tsx`: native disclosure button and conditional panel.
- `src/renderer/src/components/DraftBar.tsx`: native stop button.
- `src/renderer/src/components/blocks/TaskList.tsx`: native row buttons representing task status.
- `src/renderer/src/components/blocks/ForkBlock.tsx`: native pressed buttons representing single selection.
- `src/renderer/src/components/blocks/ProseEditable.tsx`: native contenteditable div.

## Dependency Versions Verified 2026-06-25

Run these exact installs so `package.json` and `package-lock.json` update together:

```bash
npm install @radix-ui/react-primitive@^2.1.6 @radix-ui/react-popover@^1.1.17 @radix-ui/react-collapsible@^1.1.14 @radix-ui/react-toggle-group@^1.1.13 @radix-ui/react-checkbox@^1.3.5 @radix-ui/react-label@^2.1.10
```

Existing Radix packages already present:
- `@radix-ui/react-context-menu`
- `@radix-ui/react-dialog`
- `@radix-ui/react-dropdown-menu`
- `@radix-ui/react-tooltip`

## Task 1: Extend `@ui` with missing Radix primitive wrappers

**Files:**
- Modify: `package.json` and `package-lock.json` via `npm install`
- Modify: `src/renderer/src/ui/Button.tsx`
- Modify: `src/renderer/src/ui/Button.test.tsx`
- Modify: `src/renderer/src/ui/ContextMenu.tsx`
- Modify: `src/renderer/src/ui/ContextMenu.test.tsx`
- Create: `src/renderer/src/ui/TextField.tsx`
- Create: `src/renderer/src/ui/TextField.test.tsx`
- Create: `src/renderer/src/ui/Textarea.tsx`
- Create: `src/renderer/src/ui/Textarea.test.tsx`
- Create: `src/renderer/src/ui/Popover.tsx`
- Create: `src/renderer/src/ui/Popover.test.tsx`
- Create: `src/renderer/src/ui/Collapsible.tsx`
- Create: `src/renderer/src/ui/Collapsible.test.tsx`
- Create: `src/renderer/src/ui/ToggleGroup.tsx`
- Create: `src/renderer/src/ui/ToggleGroup.test.tsx`
- Create: `src/renderer/src/ui/Checkbox.tsx`
- Create: `src/renderer/src/ui/Checkbox.test.tsx`
- Create: `src/renderer/src/ui/Label.tsx`
- Create: `src/renderer/src/ui/Primitive.tsx`
- Modify: `src/renderer/src/ui/index.ts`
- Modify: `src/renderer/src/ui/index.test.ts`

- [ ] **Step 1: Install missing Radix packages**

Run:
```bash
npm install @radix-ui/react-primitive@^2.1.6 @radix-ui/react-popover@^1.1.17 @radix-ui/react-collapsible@^1.1.14 @radix-ui/react-toggle-group@^1.1.13 @radix-ui/react-checkbox@^1.3.5 @radix-ui/react-label@^2.1.10
```

Expected: `package.json` gains the six packages and `npm` exits successfully.

- [ ] **Step 2: Write a failing Button test for Radix `asChild` support**

Append this test to `src/renderer/src/ui/Button.test.tsx`:

```tsx
  it('supports Radix asChild composition', () => {
    render(
      <Button asChild>
        <a href="#plan">Open plan</a>
      </Button>
    )
    const link = screen.getByRole('link', { name: 'Open plan' })
    expect(link).toHaveAttribute('href', '#plan')
    expect(link.className).toContain('inline-flex')
  })
```

Run:
```bash
npm test -- src/renderer/src/ui/Button.test.tsx
```

Expected: FAIL with a TypeScript or runtime failure because `ButtonProps` does not support `asChild`.

- [ ] **Step 3: Convert Button to Radix Primitive**

Replace `src/renderer/src/ui/Button.tsx` with:

```tsx
import { forwardRef } from 'react'
import { Primitive } from '@radix-ui/react-primitive'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from './lib/cn'

const button = cva(
  'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full font-ui font-medium transition-opacity disabled:cursor-default disabled:opacity-40',
  {
    variants: {
      variant: {
        primary: 'bg-accent text-white hover:opacity-90',
        ghost: 'border border-line bg-paper text-ink-soft hover:bg-[#F1EEE8] hover:text-ink',
        danger: 'border border-[#eccaca] bg-white text-[#a23b3b] hover:bg-[#fdf5f5]'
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

export interface ButtonProps
  extends React.ComponentPropsWithoutRef<typeof Primitive.button>,
    VariantProps<typeof button> {}

export const Button = forwardRef<React.ElementRef<typeof Primitive.button>, ButtonProps>(
  function Button({ className, variant, size, type = 'button', ...props }, ref) {
    return (
      <Primitive.button
        ref={ref}
        type={type}
        className={cn(button({ variant, size }), className)}
        {...props}
      />
    )
  }
)
```

Run:
```bash
npm test -- src/renderer/src/ui/Button.test.tsx
```

Expected: PASS.

- [ ] **Step 4: Add text input and textarea wrappers**

Create `src/renderer/src/ui/TextField.tsx`:

```tsx
import { forwardRef } from 'react'
import { Primitive } from '@radix-ui/react-primitive'
import { cn } from './lib/cn'

export interface TextFieldProps
  extends React.ComponentPropsWithoutRef<typeof Primitive.input> {}

export const TextField = forwardRef<React.ElementRef<typeof Primitive.input>, TextFieldProps>(
  function TextField({ className, ...props }, ref) {
    return (
      <Primitive.input
        ref={ref}
        className={cn(
          'w-full rounded-lg border border-accent bg-card px-2 py-1 font-ui text-[13px] text-ink outline-none placeholder:text-ink-soft disabled:opacity-50',
          className
        )}
        {...props}
      />
    )
  }
)
```

Create `src/renderer/src/ui/TextField.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { TextField } from './TextField'

describe('TextField', () => {
  it('renders a textbox and forwards value changes', () => {
    render(<TextField aria-label="Name" defaultValue="Old" />)
    const input = screen.getByRole('textbox', { name: 'Name' })
    fireEvent.change(input, { target: { value: 'New' } })
    expect(input).toHaveValue('New')
  })
})
```

Create `src/renderer/src/ui/Textarea.tsx`:

```tsx
import { forwardRef } from 'react'
import { Primitive } from '@radix-ui/react-primitive'
import { cn } from './lib/cn'

export interface TextareaProps
  extends React.ComponentPropsWithoutRef<typeof Primitive.textarea> {}

export const Textarea = forwardRef<React.ElementRef<typeof Primitive.textarea>, TextareaProps>(
  function Textarea({ className, ...props }, ref) {
    return (
      <Primitive.textarea
        ref={ref}
        className={cn(
          'w-full resize-none border-none bg-transparent font-ui text-[15px] leading-normal text-ink outline-none placeholder:text-ink-soft disabled:opacity-50',
          className
        )}
        {...props}
      />
    )
  }
)
```

Create `src/renderer/src/ui/Textarea.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { Textarea } from './Textarea'

describe('Textarea', () => {
  it('renders a multiline textbox and accepts className overrides', () => {
    render(<Textarea aria-label="Prompt" className="min-h-10" defaultValue="Draft" />)
    const input = screen.getByRole('textbox', { name: 'Prompt' })
    fireEvent.change(input, { target: { value: 'Final' } })
    expect(input).toHaveValue('Final')
    expect(input.className).toContain('min-h-10')
  })
})
```

Run:
```bash
npm test -- src/renderer/src/ui/TextField.test.tsx src/renderer/src/ui/Textarea.test.tsx
```

Expected: PASS.

- [ ] **Step 5: Add Popover wrapper**

Create `src/renderer/src/ui/Popover.tsx`:

```tsx
import * as React from 'react'
import * as RPopover from '@radix-ui/react-popover'
import { cn } from './lib/cn'

export const Popover = RPopover.Root
export const PopoverTrigger = RPopover.Trigger
export const PopoverClose = RPopover.Close

export function PopoverContent({
  className,
  align = 'start',
  side = 'top',
  sideOffset = 8,
  ...props
}: React.ComponentPropsWithoutRef<typeof RPopover.Content>): JSX.Element {
  return (
    <RPopover.Portal>
      <RPopover.Content
        align={align}
        side={side}
        sideOffset={sideOffset}
        className={cn(
          'z-30 flex min-w-[150px] flex-col rounded-xl border border-line bg-card p-1.5 shadow-[0_14px_36px_rgba(30,27,23,0.16)] outline-none',
          className
        )}
        {...props}
      />
    </RPopover.Portal>
  )
}
```

Create `src/renderer/src/ui/Popover.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Popover, PopoverTrigger, PopoverContent } from './Popover'

describe('Popover', () => {
  it('opens content from its trigger', async () => {
    const user = userEvent.setup()
    render(
      <Popover>
        <PopoverTrigger>Context</PopoverTrigger>
        <PopoverContent>Folders</PopoverContent>
      </Popover>
    )
    expect(screen.queryByText('Folders')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Context' }))
    expect(await screen.findByText('Folders')).toBeInTheDocument()
  })
})
```

Run:
```bash
npm test -- src/renderer/src/ui/Popover.test.tsx
```

Expected: PASS.

- [ ] **Step 6: Add Collapsible wrapper**

Create `src/renderer/src/ui/Collapsible.tsx`:

```tsx
import * as RCollapsible from '@radix-ui/react-collapsible'

export const Collapsible = RCollapsible.Root
export const CollapsibleTrigger = RCollapsible.Trigger
export const CollapsibleContent = RCollapsible.Content
```

Create `src/renderer/src/ui/Collapsible.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from './Collapsible'

describe('Collapsible', () => {
  it('toggles content with a controlled open value', async () => {
    const user = userEvent.setup()
    render(
      <Collapsible>
        <CollapsibleTrigger>Toggle</CollapsibleTrigger>
        <CollapsibleContent>Details</CollapsibleContent>
      </Collapsible>
    )
    expect(screen.getByText('Details')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Toggle' }))
    expect(screen.queryByText('Details')).not.toBeInTheDocument()
  })
})
```

Run:
```bash
npm test -- src/renderer/src/ui/Collapsible.test.tsx
```

Expected: PASS.

- [ ] **Step 7: Add ToggleGroup wrapper**

Create `src/renderer/src/ui/ToggleGroup.tsx`:

```tsx
import * as React from 'react'
import * as RToggleGroup from '@radix-ui/react-toggle-group'
import { cn } from './lib/cn'

export const ToggleGroup = RToggleGroup.Root

export function ToggleGroupItem({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof RToggleGroup.Item>): JSX.Element {
  return (
    <RToggleGroup.Item
      className={cn(
        'cursor-pointer border-none bg-transparent font-ui text-ink outline-none data-[state=on]:bg-accent-soft',
        className
      )}
      {...props}
    />
  )
}
```

Create `src/renderer/src/ui/ToggleGroup.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ToggleGroup, ToggleGroupItem } from './ToggleGroup'

describe('ToggleGroup', () => {
  it('emits the selected item value', async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(
      <ToggleGroup type="single" value="a" onValueChange={onValueChange}>
        <ToggleGroupItem value="a">A</ToggleGroupItem>
        <ToggleGroupItem value="b">B</ToggleGroupItem>
      </ToggleGroup>
    )
    await user.click(screen.getByRole('button', { name: 'B' }))
    expect(onValueChange).toHaveBeenCalledWith('b')
  })
})
```

Run:
```bash
npm test -- src/renderer/src/ui/ToggleGroup.test.tsx
```

Expected: PASS.

- [ ] **Step 8: Add Checkbox and Label wrappers**

Create `src/renderer/src/ui/Checkbox.tsx`:

```tsx
import * as React from 'react'
import * as RCheckbox from '@radix-ui/react-checkbox'
import { cn } from './lib/cn'

export const Checkbox = React.forwardRef<
  React.ElementRef<typeof RCheckbox.Root>,
  React.ComponentPropsWithoutRef<typeof RCheckbox.Root>
>(function Checkbox({ className, children, ...props }, ref) {
  return (
    <RCheckbox.Root
      ref={ref}
      className={cn(
        'inline-flex h-[17px] w-[17px] shrink-0 cursor-pointer items-center justify-center rounded-[5px] border-[1.5px] border-todo bg-transparent outline-none data-[state=checked]:border-done data-[state=checked]:bg-done data-[state=indeterminate]:border-doing data-[state=indeterminate]:bg-[#FBEAC9]',
        className
      )}
      {...props}
    >
      {children ?? <RCheckbox.Indicator className="h-2 w-2 rounded-sm bg-card" />}
    </RCheckbox.Root>
  )
})
```

Create `src/renderer/src/ui/Checkbox.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Checkbox } from './Checkbox'

describe('Checkbox', () => {
  it('forwards checked changes', async () => {
    const user = userEvent.setup()
    const onCheckedChange = vi.fn()
    render(<Checkbox aria-label="Complete" checked={false} onCheckedChange={onCheckedChange} />)
    await user.click(screen.getByRole('checkbox', { name: 'Complete' }))
    expect(onCheckedChange).toHaveBeenCalledWith(true)
  })

  it('supports the indeterminate state', () => {
    render(<Checkbox aria-label="Doing" checked="indeterminate" />)
    expect(screen.getByRole('checkbox', { name: 'Doing' })).toHaveAttribute(
      'data-state',
      'indeterminate'
    )
  })
})
```

Create `src/renderer/src/ui/Label.tsx`:

```tsx
import * as React from 'react'
import * as RLabel from '@radix-ui/react-label'
import { cn } from './lib/cn'

export function Label({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof RLabel.Root>): JSX.Element {
  return <RLabel.Root className={cn('font-ui text-[13px] text-ink', className)} {...props} />
}
```

Run:
```bash
npm test -- src/renderer/src/ui/Checkbox.test.tsx
```

Expected: PASS.

- [ ] **Step 9: Add Primitive re-export and complete the barrel**

Create `src/renderer/src/ui/Primitive.tsx`:

```tsx
export { Primitive } from '@radix-ui/react-primitive'
```

Replace `src/renderer/src/ui/index.ts` with:

```ts
export { cn } from './lib/cn'
export * from './Primitive'
export * from './Button'
export * from './TextField'
export * from './Textarea'
export * from './DropdownMenu'
export * from './ContextMenu'
export * from './Popover'
export * from './Collapsible'
export * from './ToggleGroup'
export * from './Checkbox'
export * from './Dialog'
export * from './Tooltip'
export * from './Label'
```

Update `src/renderer/src/ui/index.test.ts` to include the new exports:

```ts
import { describe, it, expect } from 'vitest'
import {
  cn,
  Primitive,
  Button,
  TextField,
  Textarea,
  DropdownMenu,
  DropdownMenuItem,
  ContextMenu,
  Popover,
  Collapsible,
  ToggleGroup,
  Checkbox,
  Dialog,
  TooltipProvider,
  Label
} from '@ui'

describe('ui barrel', () => {
  it('re-exports the public components and helpers via the @ui alias', () => {
    expect(cn('a', 'b')).toBe('a b')
    expect(Primitive.button).toBeDefined()
    expect(Button).toBeDefined()
    expect(TextField).toBeDefined()
    expect(Textarea).toBeDefined()
    expect(DropdownMenu).toBeDefined()
    expect(DropdownMenuItem).toBeDefined()
    expect(ContextMenu).toBeDefined()
    expect(Popover).toBeDefined()
    expect(Collapsible).toBeDefined()
    expect(ToggleGroup).toBeDefined()
    expect(Checkbox).toBeDefined()
    expect(Dialog).toBeDefined()
    expect(TooltipProvider).toBeDefined()
    expect(Label).toBeDefined()
  })
})
```

Run:
```bash
npm test -- src/renderer/src/ui
npm run typecheck
```

Expected: PASS.

- [ ] **Step 10: Commit**

```bash
git add package.json package-lock.json src/renderer/src/ui
git commit -m "feat(ui): add missing Radix primitive wrappers"
```

## Task 2: Migrate simple feature components to `@ui`

**Files:**
- Modify: `src/renderer/src/App.tsx`
- Modify: `src/renderer/src/App.test.tsx`
- Modify: `src/renderer/src/components/DraftBar.tsx`
- Modify: `src/renderer/src/components/DraftBar.test.tsx`
- Modify: `src/renderer/src/components/InlineActivity.tsx`
- Modify: `src/renderer/src/components/InlineActivity.test.tsx`
- Modify: `src/renderer/src/components/blocks/TaskList.tsx`
- Modify: `src/renderer/src/components/blocks/TaskList.test.tsx`
- Modify: `src/renderer/src/components/blocks/ForkBlock.tsx`
- Modify: `src/renderer/src/components/blocks/ForkBlock.test.tsx`
- Modify: `src/renderer/src/components/blocks/ProseEditable.tsx`
- Modify: `src/renderer/src/components/blocks/ProseEditable.test.tsx`

- [ ] **Step 1: Update feature tests for accessible Radix roles**

In `src/renderer/src/components/blocks/TaskList.test.tsx`, change assertions to query checkboxes:

```tsx
expect(screen.getByRole('checkbox', { name: /first task/i })).toHaveAttribute(
  'data-state',
  'unchecked'
)
expect(screen.getByRole('checkbox', { name: /second task/i })).toHaveAttribute(
  'data-state',
  'indeterminate'
)
expect(screen.getByRole('checkbox', { name: /third task/i })).toHaveAttribute(
  'data-state',
  'checked'
)
```

Add a click assertion:

```tsx
await user.click(screen.getByRole('checkbox', { name: /first task/i }))
expect(onToggle).toHaveBeenCalledWith(0, 'doing')
```

In `src/renderer/src/components/InlineActivity.test.tsx`, keep the existing user-visible assertions and add:

```tsx
expect(screen.getByRole('button', { name: /thinking/i })).toHaveAttribute('aria-expanded', 'false')
```

Run:
```bash
npm test -- src/renderer/src/components/blocks/TaskList.test.tsx src/renderer/src/components/InlineActivity.test.tsx
```

Expected: FAIL because the components still use native/custom markup.

- [ ] **Step 2: Migrate App buttons**

In `src/renderer/src/App.tsx`, add:

```tsx
import { Button } from '@ui'
```

Replace the empty-vault button with:

```tsx
<Button variant="ghost" onClick={pickVault}>
  Choose a vault folder…
</Button>
```

Replace the new-plan button with:

```tsx
<Button type="button" variant="ghost" className="newplan" onClick={newPlan}>
  + New plan
</Button>
```

- [ ] **Step 3: Migrate DraftBar stop control**

Replace `src/renderer/src/components/DraftBar.tsx` with:

```tsx
import { Button } from '@ui'
import type { GenStatus } from '../streaming/useGeneration'

const LABEL: Record<GenStatus, string> = {
  idle: 'Idle',
  drafting: 'Drafting plan…',
  done: 'Draft complete',
  error: 'Generation failed'
}

export function DraftBar({
  status,
  model,
  onCancel
}: {
  status: GenStatus
  model: string
  onCancel: () => void
}): JSX.Element {
  return (
    <div className="draftbar">
      <span className="g" />
      <span className="draft-label">{LABEL[status]}</span>
      <span className="modelchip">{model}</span>
      {status === 'drafting' && (
        <Button type="button" variant="danger" size="sm" className="btn stop" onClick={onCancel}>
          Stop
        </Button>
      )}
    </div>
  )
}
```

- [ ] **Step 4: Migrate InlineActivity to Collapsible**

Replace `src/renderer/src/components/InlineActivity.tsx` with:

```tsx
import { useState } from 'react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@ui'
import type { Activity } from '@shared/agent'

export function InlineActivity({
  activities,
  thinking
}: {
  activities: Activity[]
  thinking: string
}): JSX.Element | null {
  const [open, setOpen] = useState(false)
  if (activities.length === 0 && thinking === '') return null

  const current = activities[activities.length - 1]
  const summary = current ? `${current.kind} ${current.detail || current.tool}` : 'thinking…'

  return (
    <Collapsible open={open} onOpenChange={setOpen} className={'inline-activity' + (open ? ' open' : '')}>
      <CollapsibleTrigger className="ia-line">
        <span className="ia-spark">✦</span>
        <span className="ia-summary">{summary}</span>
        <span className="ia-chevron">{open ? '▾' : '▸'}</span>
      </CollapsibleTrigger>
      <CollapsibleContent className="ia-panel">
        {thinking !== '' && (
          <div className="ia-section">
            <div className="ia-h">Thinking</div>
            <pre className="ia-thinking">{thinking}</pre>
          </div>
        )}
        {activities.length > 0 && (
          <div className="ia-section">
            <div className="ia-h">Actions</div>
            <ul className="ia-actions">
              {activities.map((a, i) => (
                <li key={i}>
                  <span className="ia-kind">{a.kind}</span> {a.detail || a.tool}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CollapsibleContent>
    </Collapsible>
  )
}
```

- [ ] **Step 5: Migrate TaskList to Checkbox**

Replace `src/renderer/src/components/blocks/TaskList.tsx` with:

```tsx
import { Checkbox } from '@ui'
import type { TaskItem, TaskStatus } from '@shared/plan-format'

const NEXT: Record<TaskStatus, TaskStatus> = { todo: 'doing', doing: 'done', done: 'todo' }
const CHECKED: Record<TaskStatus, boolean | 'indeterminate'> = {
  todo: false,
  doing: 'indeterminate',
  done: true
}

export function TaskList({
  items,
  onToggle
}: {
  items: TaskItem[]
  onToggle: (index: number, next: TaskStatus) => void
}): JSX.Element {
  return (
    <div className="tasks">
      {items.map((it, i) => (
        <div key={i} className={'task task-' + it.status}>
          <Checkbox
            aria-label={it.label}
            checked={CHECKED[it.status]}
            onCheckedChange={() => onToggle(i, NEXT[it.status])}
          />
          <span className="task-label">{it.label}</span>
          <span className="tstat">{it.status}</span>
        </div>
      ))}
    </div>
  )
}
```

- [ ] **Step 6: Migrate ForkBlock to ToggleGroup**

Replace `src/renderer/src/components/blocks/ForkBlock.tsx` with:

```tsx
import { ToggleGroup, ToggleGroupItem } from '@ui'
import type { ForkOption } from '@shared/plan-format'

export function ForkBlock({
  question,
  options,
  why,
  onSelect
}: {
  question: string
  options: ForkOption[]
  why?: string
  onSelect: (optionId: string) => void
}): JSX.Element {
  const selected = options.find((o) => o.selected)?.id ?? ''

  return (
    <div className="fork">
      <div className="fork-h">
        <span className="lbl">Fork</span>
        <span className="q">{question}</span>
      </div>
      <ToggleGroup
        type="single"
        value={selected}
        onValueChange={(value) => {
          if (value) onSelect(value)
        }}
        className="fork-opts"
      >
        {options.map((o) => (
          <ToggleGroupItem key={o.id} value={o.id} className={'opt' + (o.selected ? ' sel' : '')}>
            <span className="ot">
              {o.text}
              <span className="tick" />
            </span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {why && <div className="fork-why">✦ {why}</div>}
    </div>
  )
}
```

- [ ] **Step 7: Migrate ProseEditable to Primitive.div**

In `src/renderer/src/components/blocks/ProseEditable.tsx`, add:

```tsx
import { Primitive } from '@ui'
```

Replace the outer editable `<div>` with:

```tsx
    <Primitive.div
      ref={ref}
      className="prose editable-inline"
      contentEditable
      suppressContentEditableWarning
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          if (ref.current) ref.current.blur()
        }
      }}
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
    </Primitive.div>
```

- [ ] **Step 8: Run focused feature tests**

Run:
```bash
npm test -- src/renderer/src/App.test.tsx src/renderer/src/components/DraftBar.test.tsx src/renderer/src/components/InlineActivity.test.tsx src/renderer/src/components/blocks/TaskList.test.tsx src/renderer/src/components/blocks/ForkBlock.test.tsx src/renderer/src/components/blocks/ProseEditable.test.tsx
```

Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add src/renderer/src/App.tsx src/renderer/src/App.test.tsx src/renderer/src/components/DraftBar.tsx src/renderer/src/components/DraftBar.test.tsx src/renderer/src/components/InlineActivity.tsx src/renderer/src/components/InlineActivity.test.tsx src/renderer/src/components/blocks/TaskList.tsx src/renderer/src/components/blocks/TaskList.test.tsx src/renderer/src/components/blocks/ForkBlock.tsx src/renderer/src/components/blocks/ForkBlock.test.tsx src/renderer/src/components/blocks/ProseEditable.tsx src/renderer/src/components/blocks/ProseEditable.test.tsx
git commit -m "feat(renderer): migrate simple controls to Radix-backed ui primitives"
```

## Task 3: Migrate Composer context controls to Popover, Textarea, and Button

**Files:**
- Modify: `src/renderer/src/components/Composer.tsx`
- Modify: `src/renderer/src/components/Composer.test.tsx`

- [ ] **Step 1: Update Composer tests to assert Radix popover behavior**

In `src/renderer/src/components/Composer.test.tsx`, keep the existing context-folder test name and replace the body with:

```tsx
  it('adds a context folder via the Radix popover', async () => {
    const user = userEvent.setup()
    render(<Composer mode="create" onSubmit={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Context/ }))
    await user.click(await screen.findByRole('button', { name: 'Add folder…' }))
    expect(await screen.findByText('/repo/x')).toBeInTheDocument()
  })
```

Run:
```bash
npm test -- src/renderer/src/components/Composer.test.tsx
```

Expected: FAIL if the test requires portal behavior not provided by the custom popover.

- [ ] **Step 2: Replace Composer imports**

Replace the `@ui` import in `src/renderer/src/components/Composer.tsx` with:

```tsx
import {
  Button,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  Popover,
  PopoverTrigger,
  PopoverContent,
  Textarea
} from '@ui'
```

- [ ] **Step 3: Remove custom context popover state**

Delete these lines:

```tsx
type Popover = null | 'context'
const [popover, setPopover] = useState<Popover>(null)
const fieldRef = useRef<HTMLDivElement>(null)
```

Delete the outside-click `useEffect` that starts with:

```tsx
  // close popovers on outside click
  useEffect(() => {
```

Change:

```tsx
setPopover(null)
```

inside `submit()` to no statement; the popover will close through Radix outside-click handling.

- [ ] **Step 4: Replace native textarea**

Replace the `<textarea ... />` element with:

```tsx
        <Textarea
          ref={taRef}
          className="composer-text"
          rows={1}
          placeholder={placeholder}
          value={task}
          disabled={busy}
          onChange={(e) => setTask(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') submit()
          }}
        />
```

Replace:

```tsx
<div className={'composer-field' + (busy ? ' busy' : '')} ref={fieldRef}>
```

with:

```tsx
<div className={'composer-field' + (busy ? ' busy' : '')}>
```

- [ ] **Step 5: Replace the context popover block**

Replace the full `<div className="ctl-wrap">...</div>` block for context directories with:

```tsx
            <Popover>
              <PopoverTrigger asChild>
                <Button type="button" variant="ghost" size="sm" className="ctl">
                  + Context{contextDirs.length ? ` (${contextDirs.length})` : ''}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="popover-wide">
                {contextDirs.map((d) => (
                  <div key={d} className="popover-dir">
                    <span className="popover-dir-path">{d}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${d}`}
                      onClick={() => removeDir(d)}
                    >
                      ×
                    </Button>
                  </div>
                ))}
                <Button type="button" variant="ghost" size="sm" className="popover-add" onClick={addDir}>
                  Add folder…
                </Button>
              </PopoverContent>
            </Popover>
```

Replace the send button with:

```tsx
          <Button type="button" className="composer-send" disabled={!canSubmit} onClick={submit}>
            {submitLabel}
          </Button>
```

- [ ] **Step 6: Run Composer tests and typecheck**

Run:
```bash
npm test -- src/renderer/src/components/Composer.test.tsx
npm run typecheck
```

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/renderer/src/components/Composer.tsx src/renderer/src/components/Composer.test.tsx
git commit -m "feat(composer): migrate context controls to Radix Popover"
```

## Task 4: Migrate VaultTree to Radix ContextMenu, Collapsible, TextField, and Button

**Files:**
- Modify: `src/renderer/src/ui/ContextMenu.tsx`
- Modify: `src/renderer/src/ui/ContextMenu.test.tsx`
- Modify: `src/renderer/src/components/VaultTree.tsx`
- Modify: `src/renderer/src/components/VaultTree.test.tsx`

- [ ] **Step 1: Extend ContextMenu wrapper with submenu exports**

Add these exports to `src/renderer/src/ui/ContextMenu.tsx`:

```tsx
export const ContextMenuSub = RC.Sub
export const ContextMenuSubTrigger = RC.SubTrigger
export const ContextMenuSubContent = RC.SubContent
```

Add this styled subcontent wrapper below `ContextMenuContent`:

```tsx
export function ContextMenuSubPanel({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof RC.SubContent>): JSX.Element {
  return (
    <RC.Portal>
      <RC.SubContent
        className={cn(
          'z-50 flex min-w-[160px] flex-col gap-0.5 rounded-xl border border-line bg-card p-1.5 shadow-[0_14px_36px_rgba(30,27,23,0.18)]',
          className
        )}
        {...props}
      />
    </RC.Portal>
  )
}
```

Add this test to `src/renderer/src/ui/ContextMenu.test.tsx`:

```tsx
  it('exports submenu primitives', () => {
    expect(ContextMenuSub).toBeDefined()
    expect(ContextMenuSubTrigger).toBeDefined()
    expect(ContextMenuSubPanel).toBeDefined()
  })
```

Update the import in that test file:

```tsx
  ContextMenuSub,
  ContextMenuSubTrigger,
  ContextMenuSubPanel
```

Run:
```bash
npm test -- src/renderer/src/ui/ContextMenu.test.tsx
```

Expected: PASS.

- [ ] **Step 2: Update VaultTree tests around Radix context menu**

In `src/renderer/src/components/VaultTree.test.tsx`, change right-click interactions to right-click the row trigger:

```tsx
fireEvent.contextMenu(screen.getByText('Loose').closest('.trow')!)
```

and:

```tsx
fireEvent.contextMenu(screen.getByText('Empty').closest('.folder-group')!)
```

Add a submenu move test:

```tsx
  it('moves a plan via the context menu submenu', async () => {
    const user = userEvent.setup()
    const onMove = vi.fn()
    render(<VaultTree {...base} onMove={onMove} />)
    fireEvent.contextMenu(screen.getByText('Loose').closest('.trow')!)
    await user.hover(await screen.findByRole('menuitem', { name: 'Move to' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Portal' }))
    expect(onMove).toHaveBeenCalledWith('/v/loose.md', 'Portal')
  })
```

Ensure `userEvent` is imported:

```tsx
import userEvent from '@testing-library/user-event'
```

Run:
```bash
npm test -- src/renderer/src/components/VaultTree.test.tsx
```

Expected: FAIL because VaultTree still renders a custom fixed `.ctxmenu`.

- [ ] **Step 3: Replace VaultTree imports**

At the top of `src/renderer/src/components/VaultTree.tsx`, add:

```tsx
import {
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubPanel,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
  TextField
} from '@ui'
```

- [ ] **Step 4: Remove custom menu state and document listeners**

Delete:

```tsx
const [menu, setMenu] = useState<{ x: number; y: number; target: Menu } | null>(null)
```

Delete the `useEffect` that attaches `document.addEventListener('mousedown', close)` for `menu`.

Delete the `openMenu` function.

In `startRename`, remove:

```tsx
setMenu(null)
```

- [ ] **Step 5: Replace rename inputs with TextField**

Replace each `<input className="rename-input" ... />` and `<input className="rename-input folder-rename" ... />` with `<TextField ... />`, preserving the same props and className. Example:

```tsx
          <TextField
            className="rename-input"
            autoFocus
            value={renameText}
            onChange={(ev) => setRenameText(ev.target.value)}
            onBlur={commitRename}
            onKeyDown={(ev) => {
              if (ev.key === 'Enter') commitRename()
              if (ev.key === 'Escape') setRenaming(null)
            }}
          />
```

- [ ] **Step 6: Replace renderRow with a Radix context menu**

Replace the non-renaming branch of `renderRow` with:

```tsx
    const target: Menu = { kind: 'plan', path: e.path, title: e.title, folder: e.folder }
    return (
      <ContextMenu key={e.path}>
        <ContextMenuTrigger asChild>
          <div
            className={'trow' + (e.path === selectedPath ? ' on' : '')}
            draggable
            onDragStart={(ev) => ev.dataTransfer.setData('text/plain', e.path)}
          >
            <Button type="button" variant="ghost" className="trow-main" onClick={() => onSelect(e.path)}>
              <span className="name">{e.title}</span>
              <span className={'rstat ' + e.status}>{e.status}</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="trow-more"
              aria-label={`Actions for ${e.title}`}
            >
              ⋯
            </Button>
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem onSelect={() => startRename(target)}>Rename</ContextMenuItem>
          <ContextMenuSub>
            <ContextMenuSubTrigger className="menu-sub-label">Move to</ContextMenuSubTrigger>
            <ContextMenuSubPanel>
              <ContextMenuItem onSelect={() => onMove(e.path, '')}>Root</ContextMenuItem>
              {folders
                .filter((f) => f !== e.folder)
                .map((f) => (
                  <ContextMenuItem key={f} onSelect={() => onMove(e.path, f)}>
                    {f}
                  </ContextMenuItem>
                ))}
            </ContextMenuSubPanel>
          </ContextMenuSub>
          <ContextMenuSeparator />
          <ContextMenuItem danger onSelect={() => onDelete(e.path)}>
            Delete
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    )
```

- [ ] **Step 7: Replace renderFolder with Collapsible and Radix context menu**

Wrap the folder markup in:

```tsx
      <ContextMenu key={node.path}>
        <Collapsible open={!isCollapsed} onOpenChange={() => toggle(node.path)} asChild>
          <div className="folder-group">
            <ContextMenuTrigger asChild>
              <div className="trow folder" onDragOver={allowDrop} onDrop={dropTo(node.path)}>
                <CollapsibleTrigger asChild>
                  <Button type="button" variant="ghost" className="folder-toggle" aria-label={`Toggle ${node.name}`}>
                    <span className={'chev' + (isCollapsed ? ' closed' : '')}>▾</span>
                    <span className="name">{node.name}</span>
                  </Button>
                </CollapsibleTrigger>
                <span className="folder-count">{countEntries(node) || ''}</span>
              </div>
            </ContextMenuTrigger>
            <CollapsibleContent className="children">
              {node.entries.map(renderRow)}
              {node.children.map(renderFolder)}
              {newSubfolder === node.path && (
                <TextField
                  className="rename-input"
                  autoFocus
                  placeholder="Subfolder name"
                  value={newSubfolderText}
                  onChange={(e) => setNewSubfolderText(e.target.value)}
                  onBlur={commitNewSubfolder}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitNewSubfolder()
                    if (e.key === 'Escape') {
                      setNewSubfolder(null)
                      setNewSubfolderText('')
                    }
                  }}
                />
              )}
            </CollapsibleContent>
          </div>
        </Collapsible>
        <ContextMenuContent>
          <ContextMenuItem onSelect={() => startRename(folderMenuTarget)}>Rename folder</ContextMenuItem>
          <ContextMenuItem
            onSelect={() => {
              setCollapsed((prev) => {
                const next = new Set(prev)
                next.delete(node.path)
                return next
              })
              setNewSubfolder(node.path)
            }}
          >
            New subfolder
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem danger onSelect={() => onDeleteFolder(node.path)}>
            Delete folder
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
```

- [ ] **Step 8: Replace new-folder control**

Replace the bottom native input/button branch with:

```tsx
      {newFolder ? (
        <TextField
          className="rename-input"
          autoFocus
          placeholder="Folder name"
          value={newFolderText}
          onChange={(e) => setNewFolderText(e.target.value)}
          onBlur={commitNewFolder}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitNewFolder()
            if (e.key === 'Escape') setNewFolder(false)
          }}
        />
      ) : (
        <Button type="button" variant="ghost" className="newfolder" onClick={() => setNewFolder(true)}>
          + New folder
        </Button>
      )}
```

Delete the entire `{menu && (...)}` custom context menu JSX at the bottom of the component.

- [ ] **Step 9: Run VaultTree tests and typecheck**

Run:
```bash
npm test -- src/renderer/src/components/VaultTree.test.tsx src/renderer/src/ui/ContextMenu.test.tsx
npm run typecheck
```

Expected: PASS.

- [ ] **Step 10: Commit**

```bash
git add src/renderer/src/ui/ContextMenu.tsx src/renderer/src/ui/ContextMenu.test.tsx src/renderer/src/components/VaultTree.tsx src/renderer/src/components/VaultTree.test.tsx
git commit -m "feat(vault): migrate tree controls to Radix primitives"
```

## Task 5: Clean up old CSS selectors and verify the full app

**Files:**
- Modify: `src/renderer/src/theme/global.css`

- [ ] **Step 1: Remove unused custom popover/context menu selectors**

From `src/renderer/src/theme/global.css`, remove these obsolete selectors only after `rg` shows no JSX uses them:

```bash
rg "ctxmenu|\\.menu\\b|popover-wide|popover-dir|popover-add|ctl-wrap" src/renderer/src
```

Expected before editing: only `popover-wide`, `popover-dir`, and `popover-add` remain if Composer still relies on those classes inside `PopoverContent`; keep those. Remove `.ctxmenu`, `.ctxmenu button`, `.ctxmenu button:hover`, `.menu`, `.menu button`, `.menu button:hover`, `.menu-sub`, and `.ctl-wrap` if unused.

- [ ] **Step 2: Verify no native interactive controls remain in renderer components outside `@ui` wrappers**

Run:
```bash
rg "<(button|input|textarea|select|dialog)\\b|role=\"menu\"|role='menu'|contentEditable" src/renderer/src --glob "!ui/**"
```

Expected:
- No `<button>`, `<input>`, or `<textarea>` in feature components.
- `contentEditable` may appear only in `src/renderer/src/components/blocks/ProseEditable.tsx`, and it must be on `Primitive.div`.
- `role="separator"` may remain in `App.tsx` for the rail resizer because Radix has no required primitive wrapper for this behavior in the selected dependency set.

- [ ] **Step 3: Run the full verification suite**

Run:
```bash
npm test
npm run typecheck
npm run build
```

Expected: all commands PASS.

- [ ] **Step 4: Manually verify the app**

Run:
```bash
npm run dev
```

Expected:
- Composer model and effort dropdowns still open and select values.
- Composer context folder popover opens, adds a folder, and removes a folder.
- Vault tree row right-click menu opens, rename works, delete works, and move submenu works.
- Folder collapse/expand still persists in localStorage.
- New folder and new subfolder inline text fields commit on Enter and cancel on Escape.
- Task items cycle `todo -> doing -> done -> todo`.
- Fork options behave like a single-selection group.
- Inline activity disclosure opens and closes.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/theme/global.css
git commit -m "chore(ui): remove obsolete custom primitive CSS"
```

## Self-Review

**Spec coverage:** The plan migrates all identified native/custom interactive renderer controls to Radix-backed `@ui` primitives or a justified `Primitive.div` contenteditable wrapper. The only remaining explicit role exception is the resizer separator in `App.tsx`, which is not a Radix component category in the selected dependency set.

**Placeholder scan:** The plan contains no unresolved placeholder steps or vague edge-case instructions. Each implementation step includes exact files, commands, and code.

**Type consistency:** Public wrappers are exported from `@ui`; feature code imports from `@ui`; tests use Radix roles (`button`, `menuitem`, `checkbox`) matching the proposed implementation.

## Execution Handoff

Plan complete and saved to `docs/superpowers/plans/2026-06-25-radix-primitives-migration.md`. Two execution options:

**1. Subagent-Driven (recommended)** - Dispatch a fresh subagent per task, review between tasks, fast iteration.

**2. Inline Execution** - Execute tasks in this session using executing-plans, batch execution with checkpoints.

Which approach?
