# Planfold App — Electron Shell + Renderer + Vault Tree — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the headless core (Plan 1) into a runnable Planfold app: an Electron window that opens a vault folder, shows the plans as a tree with statuses, renders the selected plan with the beautiful reading typography + custom blocks (prose, fork, tasks, diagram), and writes shaping edits (fork selection, task status) back to the `.md` file.

**Architecture:** Three Electron layers. The **main process** owns the filesystem: it persists the chosen vault directory (`config.ts`) and exposes `vault`/`config` operations over `ipcMain.handle`. The **preload** exposes a typed `window.planfold` API via `contextBridge` (renderer stays sandboxed: `nodeIntegration: false`, `contextIsolation: true`). The **renderer** is React: `App` holds vault/selection/raw state, `VaultTree` lists plans, and `PlanDocument` parses the raw `.md` with the Plan-1 engine and renders each `Block` to a component; shaping edits run the engine's immutable mutations, re-serialize, and call `writePlan`. The raw `.md` text stays canonical end to end.

**Tech Stack:** Electron, React, TypeScript, Vitest + @testing-library/react (jsdom), react-markdown + remark-gfm (prose), Plan-1's `@shared/plan-format` engine.

**Depends on Plan 1:** `src/shared/plan-format/*` (parse/serialize/mutations/types) and `src/main/vault.ts` (`listPlans`/`readPlan`/`writePlan`) must already exist and pass tests.

---

## File Structure

```
src/
  shared/
    ipc.ts                                  # NEW: VaultEntry + PlanfoldApi + channel names + window typing
  main/
    vault.ts                                # MODIFY: import VaultEntry from @shared/ipc
    config.ts                               # NEW: persist vault dir (pure, testable)
    config.test.ts                          # NEW
    index.ts                                # MODIFY: register IPC handlers
  preload/
    index.ts                                # MODIFY: expose typed window.planfold
  renderer/
    src/
      main.tsx                              # MODIFY: import global.css
      App.tsx                               # MODIFY: full app wiring
      App.test.tsx                          # NEW
      theme/
        global.css                          # NEW: fonts, variables, layout, block styles
      components/
        VaultTree.tsx                       # NEW
        VaultTree.test.tsx                  # NEW
        PlanDocument.tsx                    # NEW
        PlanDocument.test.tsx               # NEW
        blocks/
          Prose.tsx                         # NEW
          Prose.test.tsx                    # NEW
          ForkBlock.tsx                     # NEW
          ForkBlock.test.tsx                # NEW
          TaskList.tsx                      # NEW
          TaskList.test.tsx                 # NEW
          DiagramBlock.tsx                  # NEW
          DiagramBlock.test.tsx             # NEW
tsconfig.web.json / tsconfig.node.json      # MODIFY: add @shared path mapping
package.json                                # MODIFY: add react-markdown + remark-gfm
```

---

## Task 1: Renderer deps, `@shared` path mapping, theme

**Files:**

- Modify: `package.json`, `tsconfig.web.json`, `tsconfig.node.json`, `src/renderer/src/main.tsx`
- Create: `src/renderer/src/theme/global.css`

- [ ] **Step 1: Install renderer markdown deps**

Run: `npm install react-markdown@^9 remark-gfm@^4`
Expected: both added to `dependencies`, install succeeds.

- [ ] **Step 2: Add `@shared` path mapping to both tsconfigs**

In `tsconfig.web.json`, add `baseUrl` + `paths` to `compilerOptions` (so `tsc` resolves `@shared/*` like Vite/Vitest already do):

```json
    "baseUrl": ".",
    "paths": { "@shared/*": ["src/shared/*"] },
```

Make the identical addition to `tsconfig.node.json`'s `compilerOptions`.

- [ ] **Step 3: Create the theme `src/renderer/src/theme/global.css`**

```css
@import url('https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400;6..72,500;6..72,600&family=Inter:wght@400;450;500;600&family=JetBrains+Mono:wght@400;500&display=swap');

:root {
  --paper: #fcfbf9;
  --ink: #1e1b17;
  --ink-soft: #6b655c;
  --line: #eae6de;
  --card: #ffffff;
  --accent: #5b53e0;
  --accent-soft: #eeedfb;
  --doing: #e9a23b;
  --done: #4ca06a;
  --todo: #9a948a;
  --ui: 'Inter', system-ui, sans-serif;
  --read: 'Newsreader', Georgia, serif;
  --mono: 'JetBrains Mono', monospace;
}
* {
  box-sizing: border-box;
}
body {
  margin: 0;
  background: var(--paper);
  color: var(--ink);
  font-family: var(--ui);
}

.app {
  display: flex;
  min-height: 100vh;
}
.empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  color: var(--ink-soft);
}
.empty button {
  font-family: var(--ui);
  font-size: 14px;
  padding: 10px 16px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: #fff;
  cursor: pointer;
}

.rail {
  width: 256px;
  border-right: 1px solid var(--line);
  padding: 14px 10px;
  background: #faf8f4;
  flex: 0 0 auto;
}
.brand {
  font-weight: 600;
  font-size: 13.5px;
  margin: 4px 6px 14px;
  display: flex;
  align-items: center;
  gap: 8px;
}
.brand .dot {
  width: 9px;
  height: 9px;
  border-radius: 3px;
  background: var(--accent);
}

.tree {
  display: flex;
  flex-direction: column;
}
.trow {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 5.5px 8px;
  border-radius: 8px;
  font-size: 13px;
  color: var(--ink);
  background: none;
  border: none;
  width: 100%;
  text-align: left;
  cursor: pointer;
  font-family: var(--ui);
}
.trow:hover {
  background: #f1eee8;
}
.trow.on {
  background: var(--accent-soft);
}
.trow.folder {
  font-weight: 600;
  cursor: default;
}
.children {
  margin-left: 16px;
  border-left: 1px solid var(--line);
  padding-left: 5px;
}
.name {
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.rstat {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 10.5px;
  font-weight: 500;
}
.rstat::before {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 50%;
}
.rstat.todo {
  color: #8f8a80;
}
.rstat.todo::before {
  background: var(--todo);
}
.rstat.doing {
  color: #9a6a12;
}
.rstat.doing::before {
  background: var(--doing);
}
.rstat.done {
  color: #3f7a57;
}
.rstat.done::before {
  background: var(--done);
}

.stage {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  overflow: auto;
}
.doc {
  max-width: 720px;
  width: 100%;
  padding: 46px 28px 120px;
}
.prose h1 {
  font-family: var(--read);
  font-weight: 600;
  font-size: 33px;
  line-height: 1.18;
  margin: 0 0 14px;
}
.prose h2 {
  font-family: var(--read);
  font-weight: 600;
  font-size: 21px;
  margin: 30px 0 12px;
}
.prose p,
.prose li {
  font-family: var(--read);
  font-size: 17.5px;
  line-height: 1.62;
  color: #2a2620;
}
.prose code {
  font-family: var(--mono);
  font-size: 0.86em;
  background: #f4f2ed;
  padding: 1px 5px;
  border-radius: 5px;
}

.fork {
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--card);
  margin: 24px 0;
  overflow: hidden;
}
.fork-h {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 13px 16px;
  border-bottom: 1px solid var(--line);
  background: #fbfaf7;
}
.fork-h .lbl {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.09em;
  color: var(--accent);
  font-weight: 600;
}
.fork-h .q {
  font-weight: 500;
  font-size: 14px;
}
.fork-opts {
  display: flex;
}
.opt {
  flex: 1;
  padding: 14px 15px;
  border: none;
  border-right: 1px solid var(--line);
  background: none;
  text-align: left;
  cursor: pointer;
  font-family: var(--ui);
}
.opt:last-child {
  border-right: none;
}
.opt:hover {
  background: #faf9f6;
}
.opt.sel {
  background: var(--accent-soft);
}
.opt .ot {
  font-weight: 600;
  font-size: 13.5px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.opt .tick {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 1.5px solid var(--line);
}
.opt.sel .tick {
  background: var(--accent);
  border-color: var(--accent);
}
.fork-why {
  padding: 11px 16px;
  border-top: 1px solid var(--line);
  font-size: 12.5px;
  color: var(--ink-soft);
  background: #fbfaf7;
}

.tasks {
  margin: 18px 0;
}
.task {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 9px 0;
  border: none;
  border-bottom: 1px solid var(--line);
  background: none;
  width: 100%;
  text-align: left;
  cursor: pointer;
  font-family: var(--ui);
  font-size: 14.5px;
}
.box {
  width: 17px;
  height: 17px;
  border-radius: 5px;
  border: 1.5px solid var(--todo);
  flex: 0 0 auto;
}
.box-done {
  background: var(--done);
  border-color: var(--done);
}
.box-doing {
  border-color: var(--doing);
  background: repeating-linear-gradient(45deg, #fff, #fff 3px, #fbeac9 3px, #fbeac9 6px);
}
.task-label {
  flex: 1;
}
.task-done .task-label {
  color: var(--ink-soft);
  text-decoration: line-through;
}
.tstat {
  font-size: 11px;
  font-weight: 500;
  color: var(--ink-soft);
}

.vblock {
  border: 1px solid var(--line);
  border-radius: 14px;
  background: #fff;
  padding: 18px;
  margin: 24px 0;
}
.vt {
  font-family: var(--mono);
  font-size: 11px;
  color: var(--ink-soft);
  margin-bottom: 14px;
}
.flow {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
}
.flow-item {
  display: inline-flex;
  align-items: center;
}
.nbox {
  font-size: 12.5px;
  font-weight: 500;
  padding: 10px 14px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: #fff;
}
.nbox.acc {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: #2c2895;
}
.arr {
  width: 34px;
  height: 1.5px;
  background: var(--line);
  margin: 0 2px;
}
```

> Full visual fidelity (provenance gutter, draft bar, etc.) is captured in `docs/superpowers/specs/mockups/plan-surface-v2.html`; this stylesheet is the working subset Plan 2 renders.

- [ ] **Step 4: Import the theme in `src/renderer/src/main.tsx`**

Add this import at the top of `main.tsx` (above the `App` import):

```tsx
import './theme/global.css'
```

- [ ] **Step 5: Verify typecheck**

Run: `npm run typecheck`
Expected: no type errors.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "chore(app): add markdown deps, @shared paths, and theme"
```

---

## Task 2: Shared IPC contract

**Files:**

- Create: `src/shared/ipc.ts`
- Modify: `src/main/vault.ts`

`VaultEntry` must be importable by the renderer, but `vault.ts` imports Node `fs`. Move the type to a shared, dependency-free module and have `vault.ts` re-import it.

- [ ] **Step 1: Create `src/shared/ipc.ts`**

```ts
export interface VaultEntry {
  path: string
  relPath: string
  folder: string
  title: string
  status: string
}

export interface PlanfoldApi {
  getVault(): Promise<string | null>
  pickVault(): Promise<string | null>
  listPlans(): Promise<VaultEntry[]>
  readPlan(path: string): Promise<string>
  writePlan(path: string, raw: string): Promise<void>
}

export const IPC = {
  getVault: 'config:getVault',
  pickVault: 'config:pickVault',
  listPlans: 'vault:list',
  readPlan: 'vault:read',
  writePlan: 'vault:write'
} as const

declare global {
  interface Window {
    planfold: PlanfoldApi
  }
}
```

- [ ] **Step 2: Update `src/main/vault.ts` to import `VaultEntry` from the shared module**

Remove the local `export interface VaultEntry { … }` declaration, and add this import near the top (next to the existing imports):

```ts
import type { VaultEntry } from '../shared/ipc'
```

Re-export it for existing consumers by adding this line after the imports:

```ts
export type { VaultEntry }
```

The `listPlans` return type and body are unchanged.

- [ ] **Step 3: Verify the vault tests still pass and typecheck is clean**

Run: `npx vitest run src/main/vault.test.ts && npm run typecheck`
Expected: vault tests PASS; no type errors.

- [ ] **Step 4: Commit**

```bash
git add src/shared/ipc.ts src/main/vault.ts
git commit -m "feat(ipc): add shared IPC contract; relocate VaultEntry"
```

---

## Task 3: Prose block

**Files:**

- Create: `src/renderer/src/components/blocks/Prose.tsx`, `src/renderer/src/components/blocks/Prose.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Prose } from './Prose'

describe('Prose', () => {
  it('renders markdown headings and text', () => {
    render(<Prose markdown={'# Hello\n\nsome **bold** body'} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Hello' })).toBeInTheDocument()
    expect(screen.getByText('bold')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/renderer/src/components/blocks/Prose.test.tsx`
Expected: FAIL — `Prose.tsx` not found.

- [ ] **Step 3: Implement `Prose.tsx`**

```tsx
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

export function Prose({ markdown }: { markdown: string }): JSX.Element {
  return (
    <div className="prose">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
    </div>
  )
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/renderer/src/components/blocks/Prose.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/components/blocks/Prose.tsx src/renderer/src/components/blocks/Prose.test.tsx
git commit -m "feat(renderer): add Prose block"
```

---

## Task 4: Fork block

**Files:**

- Create: `src/renderer/src/components/blocks/ForkBlock.tsx`, `src/renderer/src/components/blocks/ForkBlock.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ForkBlock } from './ForkBlock'
import type { ForkOption } from '@shared/plan-format'

const options: ForkOption[] = [
  { id: 'store', text: 'Store + selector', selected: false },
  { id: 'context', text: 'Context + hook', selected: true }
]

describe('ForkBlock', () => {
  it('renders the question and options and marks the selected one', () => {
    render(<ForkBlock question="Where?" options={options} onSelect={() => {}} />)
    expect(screen.getByText('Where?')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Context \+ hook/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    expect(screen.getByRole('button', { name: /Store \+ selector/ })).toHaveAttribute(
      'aria-pressed',
      'false'
    )
  })

  it('calls onSelect with the option id when clicked', () => {
    const onSelect = vi.fn()
    render(<ForkBlock question="Where?" options={options} onSelect={onSelect} />)
    fireEvent.click(screen.getByRole('button', { name: /Store \+ selector/ }))
    expect(onSelect).toHaveBeenCalledWith('store')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/renderer/src/components/blocks/ForkBlock.test.tsx`
Expected: FAIL — `ForkBlock.tsx` not found.

- [ ] **Step 3: Implement `ForkBlock.tsx`**

```tsx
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
  return (
    <div className="fork">
      <div className="fork-h">
        <span className="lbl">Fork</span>
        <span className="q">{question}</span>
      </div>
      <div className="fork-opts">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            className={'opt' + (o.selected ? ' sel' : '')}
            aria-pressed={o.selected}
            onClick={() => onSelect(o.id)}
          >
            <span className="ot">
              {o.text}
              <span className="tick" />
            </span>
          </button>
        ))}
      </div>
      {why && <div className="fork-why">✦ {why}</div>}
    </div>
  )
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/renderer/src/components/blocks/ForkBlock.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/components/blocks/ForkBlock.tsx src/renderer/src/components/blocks/ForkBlock.test.tsx
git commit -m "feat(renderer): add ForkBlock"
```

---

## Task 5: Task list block

**Files:**

- Create: `src/renderer/src/components/blocks/TaskList.tsx`, `src/renderer/src/components/blocks/TaskList.test.tsx`

Clicking a task cycles its status `todo → doing → done → todo`.

- [ ] **Step 1: Write the failing test**

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { TaskList } from './TaskList'
import type { TaskItem } from '@shared/plan-format'

const items: TaskItem[] = [
  { label: 'done one', status: 'done' },
  { label: 'todo two', status: 'todo' }
]

describe('TaskList', () => {
  it('renders each task label and status', () => {
    render(<TaskList items={items} onToggle={() => {}} />)
    expect(screen.getByText('done one')).toBeInTheDocument()
    expect(screen.getByText('todo two')).toBeInTheDocument()
  })

  it('cycles status on click: todo -> doing', () => {
    const onToggle = vi.fn()
    render(<TaskList items={items} onToggle={onToggle} />)
    fireEvent.click(screen.getByRole('button', { name: /todo two/ }))
    expect(onToggle).toHaveBeenCalledWith(1, 'doing')
  })

  it('cycles status on click: done -> todo', () => {
    const onToggle = vi.fn()
    render(<TaskList items={items} onToggle={onToggle} />)
    fireEvent.click(screen.getByRole('button', { name: /done one/ }))
    expect(onToggle).toHaveBeenCalledWith(0, 'todo')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/renderer/src/components/blocks/TaskList.test.tsx`
Expected: FAIL — `TaskList.tsx` not found.

- [ ] **Step 3: Implement `TaskList.tsx`**

```tsx
import type { TaskItem, TaskStatus } from '@shared/plan-format'

const NEXT: Record<TaskStatus, TaskStatus> = { todo: 'doing', doing: 'done', done: 'todo' }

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
        <button
          key={i}
          type="button"
          className={'task task-' + it.status}
          onClick={() => onToggle(i, NEXT[it.status])}
        >
          <span className={'box box-' + it.status} />
          <span className="task-label">{it.label}</span>
          <span className="tstat">{it.status}</span>
        </button>
      ))}
    </div>
  )
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/renderer/src/components/blocks/TaskList.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/components/blocks/TaskList.tsx src/renderer/src/components/blocks/TaskList.test.tsx
git commit -m "feat(renderer): add TaskList"
```

---

## Task 6: Diagram block

**Files:**

- Create: `src/renderer/src/components/blocks/DiagramBlock.tsx`, `src/renderer/src/components/blocks/DiagramBlock.test.tsx`

Renders a `flow` source like `A -> B* -> C` as boxes joined by arrows; a node ending in `*` is accented.

- [ ] **Step 1: Write the failing test**

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { DiagramBlock } from './DiagramBlock'

describe('DiagramBlock', () => {
  it('renders one node per arrow-separated token, stripping the accent marker', () => {
    render(<DiagramBlock diagramKind="flow" source={'Router -> AuthProvider* -> useAuth()'} />)
    expect(screen.getByText('Router')).toBeInTheDocument()
    expect(screen.getByText('AuthProvider')).toBeInTheDocument()
    expect(screen.getByText('useAuth()')).toBeInTheDocument()
  })

  it('accents nodes marked with a trailing asterisk', () => {
    render(<DiagramBlock diagramKind="flow" source={'A -> B*'} />)
    expect(screen.getByText('B')).toHaveClass('acc')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/renderer/src/components/blocks/DiagramBlock.test.tsx`
Expected: FAIL — `DiagramBlock.tsx` not found.

- [ ] **Step 3: Implement `DiagramBlock.tsx`**

```tsx
export function DiagramBlock({
  diagramKind,
  source
}: {
  diagramKind: string
  source: string
}): JSX.Element {
  const nodes = source
    .replace(/\n/g, ' ')
    .split('->')
    .map((s) => s.trim())
    .filter(Boolean)

  return (
    <div className="vblock">
      <div className="vt">@diagram · {diagramKind}</div>
      <div className="flow">
        {nodes.map((n, i) => {
          const accent = n.endsWith('*')
          const label = accent ? n.slice(0, -1).trim() : n
          return (
            <span key={i} className="flow-item">
              <span className={'nbox' + (accent ? ' acc' : '')}>{label}</span>
              {i < nodes.length - 1 && <span className="arr" />}
            </span>
          )
        })}
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/renderer/src/components/blocks/DiagramBlock.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/components/blocks/DiagramBlock.tsx src/renderer/src/components/blocks/DiagramBlock.test.tsx
git commit -m "feat(renderer): add DiagramBlock"
```

---

## Task 7: PlanDocument (compose blocks + write-back)

**Files:**

- Create: `src/renderer/src/components/PlanDocument.tsx`, `src/renderer/src/components/PlanDocument.test.tsx`

`PlanDocument` is controlled: it takes the raw `.md` and an `onChange(nextRaw)` callback. It parses the raw with the Plan-1 engine, renders blocks, and on a shaping edit computes the next raw via the engine's mutations + `serializePlan`, then calls `onChange`.

- [ ] **Step 1: Write the failing test**

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { PlanDocument } from './PlanDocument'

const raw = [
  '---',
  'status: doing',
  '---',
  '',
  '# Title',
  '',
  ':::fork{q="Where?"}',
  '- option(id=a, selected) A',
  '- option(id=b) B',
  ':::',
  '',
  '- [ ] first step'
].join('\n')

describe('PlanDocument', () => {
  it('renders prose, fork, and tasks from raw markdown', () => {
    render(<PlanDocument raw={raw} onChange={() => {}} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Title' })).toBeInTheDocument()
    expect(screen.getByText('Where?')).toBeInTheDocument()
    expect(screen.getByText('first step')).toBeInTheDocument()
  })

  it('emits updated raw with the new fork selection on click', () => {
    const onChange = vi.fn()
    render(<PlanDocument raw={raw} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: /B/ }))
    expect(onChange).toHaveBeenCalledTimes(1)
    const next = onChange.mock.calls[0][0] as string
    expect(next).toContain('option(id=b, selected) B')
    expect(next).toContain('option(id=a) A')
  })

  it('emits updated raw with the cycled task status on click', () => {
    const onChange = vi.fn()
    render(<PlanDocument raw={raw} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: /first step/ }))
    const next = onChange.mock.calls[0][0] as string
    expect(next).toContain('- [/] first step')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/renderer/src/components/PlanDocument.test.tsx`
Expected: FAIL — `PlanDocument.tsx` not found.

- [ ] **Step 3: Implement `PlanDocument.tsx`**

```tsx
import { useMemo } from 'react'
import { parsePlan, serializePlan, withForkSelection, withTaskStatus } from '@shared/plan-format'
import type { TaskStatus } from '@shared/plan-format'
import { Prose } from './blocks/Prose'
import { ForkBlock } from './blocks/ForkBlock'
import { TaskList } from './blocks/TaskList'
import { DiagramBlock } from './blocks/DiagramBlock'

export function PlanDocument({
  raw,
  onChange
}: {
  raw: string
  onChange: (nextRaw: string) => void
}): JSX.Element {
  const doc = useMemo(() => parsePlan(raw), [raw])

  const selectFork = (index: number, optionId: string): void =>
    onChange(serializePlan(withForkSelection(doc, index, optionId)))

  const toggleTask = (index: number, itemIndex: number, next: TaskStatus): void =>
    onChange(serializePlan(withTaskStatus(doc, index, itemIndex, next)))

  return (
    <article className="doc">
      {doc.blocks.map((block, i) => {
        switch (block.kind) {
          case 'prose':
            return <Prose key={i} markdown={block.markdown} />
          case 'fork':
            return (
              <ForkBlock
                key={i}
                question={block.question}
                options={block.options}
                why={block.why}
                onSelect={(id) => selectFork(i, id)}
              />
            )
          case 'tasks':
            return (
              <TaskList
                key={i}
                items={block.items}
                onToggle={(j, next) => toggleTask(i, j, next)}
              />
            )
          case 'diagram':
            return <DiagramBlock key={i} diagramKind={block.diagramKind} source={block.source} />
        }
      })}
    </article>
  )
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/renderer/src/components/PlanDocument.test.tsx`
Expected: PASS — all three assertions, including the engine-backed write-back.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/components/PlanDocument.tsx src/renderer/src/components/PlanDocument.test.tsx
git commit -m "feat(renderer): add PlanDocument with engine-backed write-back"
```

---

## Task 8: VaultTree

**Files:**

- Create: `src/renderer/src/components/VaultTree.tsx`, `src/renderer/src/components/VaultTree.test.tsx`

Groups entries by top-level folder (empty folder grouped under `(root)`), shows status on the right, highlights the selected plan.

- [ ] **Step 1: Write the failing test**

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { VaultTree } from './VaultTree'
import type { VaultEntry } from '@shared/ipc'

const entries: VaultEntry[] = [
  {
    path: '/v/Portal/auth.md',
    relPath: 'Portal/auth.md',
    folder: 'Portal',
    title: 'Auth to Context',
    status: 'doing'
  },
  { path: '/v/loose.md', relPath: 'loose.md', folder: '', title: 'Loose', status: 'todo' }
]

describe('VaultTree', () => {
  it('groups by folder and shows titles + statuses', () => {
    render(<VaultTree entries={entries} selectedPath={null} onSelect={() => {}} />)
    expect(screen.getByText('Portal')).toBeInTheDocument()
    expect(screen.getByText('(root)')).toBeInTheDocument()
    expect(screen.getByText('Auth to Context')).toBeInTheDocument()
    expect(screen.getByText('doing')).toBeInTheDocument()
  })

  it('calls onSelect with the plan path when clicked', () => {
    const onSelect = vi.fn()
    render(<VaultTree entries={entries} selectedPath={null} onSelect={onSelect} />)
    fireEvent.click(screen.getByRole('button', { name: /Auth to Context/ }))
    expect(onSelect).toHaveBeenCalledWith('/v/Portal/auth.md')
  })

  it('marks the selected plan row', () => {
    render(<VaultTree entries={entries} selectedPath={'/v/loose.md'} onSelect={() => {}} />)
    expect(screen.getByRole('button', { name: /Loose/ })).toHaveClass('on')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/renderer/src/components/VaultTree.test.tsx`
Expected: FAIL — `VaultTree.tsx` not found.

- [ ] **Step 3: Implement `VaultTree.tsx`**

```tsx
import type { VaultEntry } from '@shared/ipc'

export function VaultTree({
  entries,
  selectedPath,
  onSelect
}: {
  entries: VaultEntry[]
  selectedPath: string | null
  onSelect: (path: string) => void
}): JSX.Element {
  const folders = new Map<string, VaultEntry[]>()
  for (const entry of entries) {
    const key = entry.folder || '(root)'
    const list = folders.get(key) ?? []
    list.push(entry)
    folders.set(key, list)
  }

  return (
    <nav className="tree">
      {[...folders.entries()].map(([folder, items]) => (
        <div key={folder}>
          <div className="trow folder">
            <span className="name">{folder}</span>
          </div>
          <div className="children">
            {items.map((entry) => (
              <button
                key={entry.path}
                type="button"
                className={'trow' + (entry.path === selectedPath ? ' on' : '')}
                onClick={() => onSelect(entry.path)}
              >
                <span className="name">{entry.title}</span>
                <span className={'rstat ' + entry.status}>{entry.status}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </nav>
  )
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/renderer/src/components/VaultTree.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/components/VaultTree.tsx src/renderer/src/components/VaultTree.test.tsx
git commit -m "feat(renderer): add VaultTree"
```

---

## Task 9: Config core (persist the vault directory)

**Files:**

- Create: `src/main/config.ts`, `src/main/config.test.ts`

Pure functions over an explicit config-file path (no Electron dependency, so they're unit-testable). The main process supplies the real path in Task 10.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { readVaultDir, writeVaultDir } from './config'

let dir: string
let configPath: string

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'planfold-config-'))
  configPath = join(dir, 'planfold.json')
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

describe('config', () => {
  it('returns null when no config file exists', async () => {
    expect(await readVaultDir(configPath)).toBeNull()
  })

  it('persists and reads back the vault dir', async () => {
    await writeVaultDir(configPath, '/some/vault')
    expect(await readVaultDir(configPath)).toBe('/some/vault')
  })

  it('overwrites a previously stored vault dir', async () => {
    await writeVaultDir(configPath, '/first')
    await writeVaultDir(configPath, '/second')
    expect(await readVaultDir(configPath)).toBe('/second')
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/main/config.test.ts`
Expected: FAIL — `config.ts` not found.

- [ ] **Step 3: Implement `config.ts`**

```ts
import { promises as fs } from 'fs'

interface ConfigShape {
  vaultDir?: string
}

async function readConfig(configPath: string): Promise<ConfigShape> {
  try {
    return JSON.parse(await fs.readFile(configPath, 'utf8')) as ConfigShape
  } catch {
    return {}
  }
}

async function writeConfig(configPath: string, config: ConfigShape): Promise<void> {
  await fs.writeFile(configPath, JSON.stringify(config, null, 2), 'utf8')
}

export async function readVaultDir(configPath: string): Promise<string | null> {
  return (await readConfig(configPath)).vaultDir ?? null
}

export async function writeVaultDir(configPath: string, vaultDir: string): Promise<void> {
  const config = await readConfig(configPath)
  await writeConfig(configPath, { ...config, vaultDir })
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/main/config.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/main/config.ts src/main/config.test.ts
git commit -m "feat(main): add vault-dir config persistence"
```

---

## Task 10: Main IPC handlers + preload bridge

**Files:**

- Modify: `src/main/index.ts`, `src/preload/index.ts`

- [ ] **Step 1: Replace `src/main/index.ts` with the IPC-enabled version**

```ts
import { app, BrowserWindow, ipcMain, dialog } from 'electron'
import { join } from 'path'
import { IPC } from '../shared/ipc'
import { listPlans, readPlan, writePlan } from './vault'
import { readVaultDir, writeVaultDir } from './config'

let mainWindow: BrowserWindow | null = null

function configPath(): string {
  return join(app.getPath('userData'), 'planfold.json')
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 760,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  if (process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function registerIpc(): void {
  ipcMain.handle(IPC.getVault, () => readVaultDir(configPath()))

  ipcMain.handle(IPC.pickVault, async () => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) return null
    const dir = result.filePaths[0]
    await writeVaultDir(configPath(), dir)
    return dir
  })

  ipcMain.handle(IPC.listPlans, async () => {
    const dir = await readVaultDir(configPath())
    return dir ? listPlans(dir) : []
  })

  ipcMain.handle(IPC.readPlan, (_event, path: string) => readPlan(path))
  ipcMain.handle(IPC.writePlan, (_event, path: string, raw: string) => writePlan(path, raw))
}

app.whenReady().then(() => {
  registerIpc()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
```

- [ ] **Step 2: Replace `src/preload/index.ts` with the typed bridge**

```ts
import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../shared/ipc'
import type { PlanfoldApi } from '../shared/ipc'

const api: PlanfoldApi = {
  getVault: () => ipcRenderer.invoke(IPC.getVault),
  pickVault: () => ipcRenderer.invoke(IPC.pickVault),
  listPlans: () => ipcRenderer.invoke(IPC.listPlans),
  readPlan: (path) => ipcRenderer.invoke(IPC.readPlan, path),
  writePlan: (path, raw) => ipcRenderer.invoke(IPC.writePlan, path, raw)
}

contextBridge.exposeInMainWorld('planfold', api)
```

- [ ] **Step 3: Verify typecheck**

Run: `npm run typecheck`
Expected: no type errors (main, preload, and renderer all resolve `@shared/ipc`/`../shared/ipc`).

- [ ] **Step 4: Commit**

```bash
git add src/main/index.ts src/preload/index.ts
git commit -m "feat(main): wire vault + config IPC and preload bridge"
```

---

## Task 11: App wiring

**Files:**

- Modify: `src/renderer/src/App.tsx`
- Create: `src/renderer/src/App.test.tsx`

`App` holds vault/selection/raw state, lists plans, opens a plan, and persists shaping edits via `writePlan`. The test mounts `App` with a fake `window.planfold` and exercises list → open → render.

- [ ] **Step 1: Write the failing test**

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import App from './App'
import type { PlanfoldApi, VaultEntry } from '@shared/ipc'

const entries: VaultEntry[] = [
  { path: '/v/p.md', relPath: 'p.md', folder: '', title: 'My Plan', status: 'todo' }
]
const raw = '---\nstatus: todo\n---\n\n# My Plan\n\nbody text'

function installApi(overrides: Partial<PlanfoldApi> = {}): PlanfoldApi {
  const api: PlanfoldApi = {
    getVault: vi.fn().mockResolvedValue('/v'),
    pickVault: vi.fn().mockResolvedValue('/v'),
    listPlans: vi.fn().mockResolvedValue(entries),
    readPlan: vi.fn().mockResolvedValue(raw),
    writePlan: vi.fn().mockResolvedValue(undefined),
    ...overrides
  }
  ;(window as unknown as { planfold: PlanfoldApi }).planfold = api
  return api
}

beforeEach(() => {
  installApi()
})

describe('App', () => {
  it('lists plans from the vault and opens one on click', async () => {
    render(<App />)
    const planButton = await screen.findByRole('button', { name: /My Plan/ })
    fireEvent.click(planButton)
    expect(await screen.findByRole('heading', { level: 1, name: 'My Plan' })).toBeInTheDocument()
  })

  it('persists a shaping edit via writePlan', async () => {
    const api = installApi()
    const rawWithTask = '---\nstatus: todo\n---\n\n# My Plan\n\n- [ ] step one'
    ;(api.readPlan as ReturnType<typeof vi.fn>).mockResolvedValue(rawWithTask)

    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: /My Plan/ }))
    fireEvent.click(await screen.findByRole('button', { name: /step one/ }))

    await waitFor(() => expect(api.writePlan).toHaveBeenCalledTimes(1))
    const [, nextRaw] = (api.writePlan as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(nextRaw).toContain('- [/] step one')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/renderer/src/App.test.tsx`
Expected: FAIL — current `App` is the placeholder.

- [ ] **Step 3: Replace `src/renderer/src/App.tsx`**

```tsx
import { useCallback, useEffect, useState } from 'react'
import type { VaultEntry } from '@shared/ipc'
import { VaultTree } from './components/VaultTree'
import { PlanDocument } from './components/PlanDocument'

export default function App(): JSX.Element {
  const [vaultDir, setVaultDir] = useState<string | null>(null)
  const [entries, setEntries] = useState<VaultEntry[]>([])
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [raw, setRaw] = useState<string>('')

  const refresh = useCallback(async (): Promise<void> => {
    setEntries(await window.planfold.listPlans())
  }, [])

  useEffect(() => {
    window.planfold.getVault().then(async (dir) => {
      setVaultDir(dir)
      if (dir) await refresh()
    })
  }, [refresh])

  const pickVault = async (): Promise<void> => {
    const dir = await window.planfold.pickVault()
    if (dir) {
      setVaultDir(dir)
      await refresh()
    }
  }

  const openPlan = async (path: string): Promise<void> => {
    setSelectedPath(path)
    setRaw(await window.planfold.readPlan(path))
  }

  const onChange = async (nextRaw: string): Promise<void> => {
    if (!selectedPath) return
    setRaw(nextRaw)
    await window.planfold.writePlan(selectedPath, nextRaw)
    await refresh()
  }

  if (!vaultDir) {
    return (
      <div className="empty">
        <button onClick={pickVault}>Choose a vault folder…</button>
      </div>
    )
  }

  return (
    <div className="app">
      <aside className="rail">
        <div className="brand">
          <span className="dot" /> Planfold
        </div>
        <VaultTree entries={entries} selectedPath={selectedPath} onSelect={openPlan} />
      </aside>
      <main className="stage">
        {selectedPath ? (
          <PlanDocument raw={raw} onChange={onChange} />
        ) : (
          <div className="empty">Select a plan.</div>
        )}
      </main>
    </div>
  )
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/renderer/src/App.test.tsx`
Expected: PASS — lists, opens, renders, and persists the cycled task.

- [ ] **Step 5: Run the full suite + typecheck**

Run: `npm test && npm run typecheck`
Expected: all suites PASS; no type errors.

- [ ] **Step 6: Commit**

```bash
git add src/renderer/src/App.tsx src/renderer/src/App.test.tsx
git commit -m "feat(renderer): wire App (vault pick, list, open, shape, persist)"
```

---

## Task 12: Seed vault + manual run verification

**Files:**

- Create: `examples/vault/Portal/auth-to-context.md`

This task verifies the assembled app launches and round-trips a real edit to disk.

- [ ] **Step 1: Create a seed plan**

`examples/vault/Portal/auth-to-context.md`:

```markdown
---
status: doing
version: 1
repo: valannia/portal
branch: feat/auth-context
---

# Migrate auth state to React Context

Auth state is threaded through props and a singleton today, which makes
session-dependent components hard to test.

:::fork{q="Where should auth state live?"}

- option(id=store) Store + selector
- option(id=context, selected) Context + hook
- option(id=url) URL + loader
  why: shallow tree, SSR next
  :::

:::diagram{kind=flow}
Router root -> AuthProvider\* -> useAuth() -> Components
:::

- [x] Add AuthProvider + typed context
- [/] Write useAuth() + shim
- [ ] Migrate call-sites, delete singleton
```

- [ ] **Step 2: Launch the app**

Run: `npm run dev`
Expected: an Electron window opens showing the "Choose a vault folder…" button.

- [ ] **Step 3: Manually verify the core loop**

Perform these and confirm each:

1. Click **Choose a vault folder…** and select `examples/vault`. → The tree shows a **Portal** group with **Migrate auth state to React Context** and a **doing** status on the right.
2. Click the plan. → It renders with serif headings/prose, the **fork** (Context + hook selected), the **diagram** (AuthProvider accented), and the **task list**.
3. Click the **URL + loader** fork option. → It becomes selected.
4. Click the **Migrate call-sites** task once. → Its status advances to **doing**.
5. Open `examples/vault/Portal/auth-to-context.md` in any text editor. → It now contains `option(id=url, selected) URL + loader` and `- [/] Migrate call-sites, delete singleton`. (This proves the edit persisted through the engine to disk as canonical markdown.)

- [ ] **Step 4: Commit the seed**

```bash
git add examples/vault/Portal/auth-to-context.md
git commit -m "chore: add example vault for manual verification"
```

---

## Self-Review

**Spec coverage (against §6 architecture, §7 components):**

- Electron main/preload/renderer split with sandboxed renderer (`contextIsolation`, no `nodeIntegration`) → Tasks 2, 10. ✓
- Typed IPC bridge for vault + config → Tasks 2, 10. ✓
- Beautiful reading typography + custom blocks (Prose/Fork/Tasks/Diagram) → Tasks 1, 3–6. ✓
- `PlanDocument` renders the plan-format AST and writes shaping edits back via the engine → Task 7. ✓
- `VaultTree` with folders + right-aligned statuses + selection → Task 8. ✓
- Vault directory persistence + folder picker → Tasks 9, 10. ✓
- `App` end-to-end loop (pick → list → open → shape → persist) → Task 11; verified live in Task 12. ✓

**Deferred to later plans (intentional, spec §10):** agent streaming + live activity (Plan 3 / M2); select-text→ask, reconsider affordance, provenance gutter, draft bar, git-backed versioning, file watching (Plan 4 / M2–M3). The static styles for some of these live in the mockup referenced in Task 1.

**Placeholder scan:** No TBD/TODO; every component, test, and config step contains complete code; the only external reference (the mockup HTML) is a committed asset cited for _extra_ visual polish, not a code gap. ✓

**Type consistency across tasks:** `PlanfoldApi` (Task 2) is implemented identically in preload (Task 10) and consumed in `App` (Task 11). `VaultEntry` is defined once in `@shared/ipc` (Task 2) and used by `vault.ts`, `VaultTree`, and `App`. Mutation calls match Plan 1's signatures: `withForkSelection(doc, index, optionId)`, `withTaskStatus(doc, index, itemIndex, next)`. `TaskStatus` cycle `todo→doing→done→todo` is consistent between `TaskList` (Task 5) and the `PlanDocument`/`App` tests (Tasks 7, 11). ✓
