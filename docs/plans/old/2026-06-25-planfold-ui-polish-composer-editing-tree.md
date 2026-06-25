# Planfold — UI Polish: Unified Composer, Inline Editing, Tree & Background Generation — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. UI work follows the **frontend-design** aesthetic notes below.

**Goal:** Resolve the round of UX issues: a single rich **Composer** (fixed full-width at the bottom for both creation and editing, with model / thinking / context controls _inside the field_), true **inline** paragraph editing (no textarea, no style change), a polished **vault tree** (whitespace, collapsible folders, right-click menus, empty folders that actually appear), a **resizable side panel**, **background generation** (navigating away no longer loses an in-progress run), revision that **keeps the document visible** instead of blanking, and **agent logging**.

**Design language (frontend-design):** Preserve Planfold's established aesthetic — `--paper #FCFBF9`, Newsreader (reading), Inter (chrome), JetBrains Mono (code), `--accent #5B53E0`. Do **not** introduce new fonts or re-theme. Apply refinement to the changed surfaces: the composer is a tactile command bar (soft elevation, focus ring, inline pill controls with popovers, a confident accent send button); the tree gets generous spacing, a quiet chevron collapse, and crisp hover/drag/selection states. Motion is subtle: popovers fade/scale in (~120ms), the composer lifts on focus.

**Architecture:** Backend leaf fixes first (vault folder ops, agent logging), then the components (Composer, inline ProseEditable, VaultTree overhaul, StreamingPlanView fallback), then one App integration task that unifies the composer, makes generation background/owned-by-path, makes the rail resizable, and wires folder operations. `NewPlanComposer`, `PlanChatBox`, and `EditableProse` are removed (replaced).

**Tech Stack:** React + Vitest + @testing-library/react, `turndown` (HTML→Markdown for inline editing), Electron `child_process`, existing `@shared/plan-format`, `@shared/agent`, `@shared/ipc`.

**Depends on Plans 1–4 (implemented).** Plans against current code: `vault.ts` lists only `.md` files (so empty folders never surface — the "new folder doesn't work" bug); App currently _cancels_ generation on navigate (replaced here); `EditableProse` swaps to a `<textarea>` on double-click (replaced by inline editing); `NewPlanComposer` + `PlanChatBox` are separate (unified here).

---

## File map

```
src/main/vault.ts                 MODIFY  listFolders, renameFolder, deleteFolder
src/main/vault.test.ts            MODIFY  tests for the above
src/shared/ipc.ts                 MODIFY  listFolders, renameFolder, deleteFolder + channels
src/main/index.ts                 MODIFY  handlers + pass agent logger
src/preload/index.ts              MODIFY  expose new methods
src/main/agent/log.ts             NEW     file+console logger
src/main/agent/runner.ts          MODIFY  RunnerDeps.log; log spawn/events/stderr/close
src/renderer/src/components/Composer.tsx          NEW   unified composer (replaces NewPlanComposer + PlanChatBox)
src/renderer/src/components/Composer.test.tsx     NEW
src/renderer/src/components/blocks/ProseEditable.tsx       NEW (contentEditable inline; replaces EditableProse)
src/renderer/src/components/blocks/ProseEditable.test.tsx  NEW
src/renderer/src/components/PlanDocument.tsx      MODIFY  use ProseEditable
src/renderer/src/components/VaultTree.tsx         MODIFY  empty folders, collapse, whitespace, right-click, folder menu
src/renderer/src/components/VaultTree.test.tsx    MODIFY
src/renderer/src/components/StreamingPlanView.tsx MODIFY  fallback (no blank during revise)
src/renderer/src/components/StreamingPlanView.test.tsx MODIFY
src/renderer/src/App.tsx          MODIFY  unified composer, background generation, resizable rail, folder ops
src/renderer/src/App.test.tsx     MODIFY
src/renderer/src/theme/global.css MODIFY  composer, tree, resizer, inline-edit styles
DELETE: NewPlanComposer.tsx(+test), PlanChatBox.tsx(+test), EditableProse.tsx(+test)
package.json                      MODIFY  add turndown + @types/turndown
```

---

## Task 1: Vault folder operations

**Files:** Modify `src/main/vault.ts`, `src/main/vault.test.ts`

Fixes "new folder doesn't work" (empty folders were never listed because `listPlans` only walks `.md` files) and adds folder rename/delete.

- [ ] **Step 1: Add failing tests to `vault.test.ts`** (reuse the existing temp-dir `dir`)

```ts
import { mkdirSync, existsSync } from 'fs'
import { listFolders, renameFolder, deleteFolder, createFolder, createPlan } from './vault'

describe('listFolders', () => {
  it('returns top-level folders including empty ones, sorted', async () => {
    await createFolder(dir, 'Beta')
    await createFolder(dir, 'Alpha')
    await createPlan(join(dir, 'Alpha'), 'p') // Alpha has a plan; Beta is empty
    expect(await listFolders(dir)).toEqual(['Alpha', 'Beta'])
  })

  it('ignores dot-directories', async () => {
    mkdirSync(join(dir, '.hidden'))
    await createFolder(dir, 'Visible')
    expect(await listFolders(dir)).toEqual(['Visible'])
  })
})

describe('renameFolder', () => {
  it('renames a folder', async () => {
    await createFolder(dir, 'Old')
    await renameFolder(dir, 'Old', 'New')
    expect(existsSync(join(dir, 'Old'))).toBe(false)
    expect(existsSync(join(dir, 'New'))).toBe(true)
  })
})

describe('deleteFolder', () => {
  it('deletes a folder and its contents', async () => {
    await createFolder(dir, 'Trash')
    await createPlan(join(dir, 'Trash'), 'x')
    await deleteFolder(dir, 'Trash')
    expect(existsSync(join(dir, 'Trash'))).toBe(false)
  })
})
```

- [ ] **Step 2: Run** — `npx vitest run src/main/vault.test.ts` — Expected: FAIL (functions not exported).

- [ ] **Step 3: Append to `src/main/vault.ts`**

```ts
export async function listFolders(vaultDir: string): Promise<string[]> {
  const entries = await fs.readdir(vaultDir, { withFileTypes: true })
  return entries
    .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b))
}

export async function renameFolder(
  vaultDir: string,
  folder: string,
  newName: string
): Promise<void> {
  const src = join(vaultDir, folder)
  const dest = join(vaultDir, newName)
  assertInsideVault(vaultDir, src)
  assertInsideVault(vaultDir, dest)
  await fs.rename(src, dest)
}

export async function deleteFolder(vaultDir: string, folder: string): Promise<void> {
  const target = join(vaultDir, folder)
  assertInsideVault(vaultDir, target)
  if (resolve(target) === resolve(vaultDir)) throw new Error('Refusing to delete the vault root')
  await fs.rm(target, { recursive: true, force: true })
}
```

- [ ] **Step 4: Run** — `npx vitest run src/main/vault.test.ts` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/main/vault.ts src/main/vault.test.ts
git commit -m "feat(vault): listFolders (incl. empty), renameFolder, deleteFolder"
```

---

## Task 2: IPC + main + preload for folder ops

**Files:** Modify `src/shared/ipc.ts`, `src/main/index.ts`, `src/preload/index.ts`

- [ ] **Step 1: Add to `PlanfoldApi` (after `createFolder`)**

```ts
  listFolders(): Promise<string[]>
  renameFolder(folder: string, newName: string): Promise<void>
  deleteFolder(folder: string): Promise<void>
```

- [ ] **Step 2: Add channels to `IPC` (after `createFolder`)**

```ts
  listFolders: 'vault:listFolders',
  renameFolder: 'vault:renameFolder',
  deleteFolder: 'vault:deleteFolder'
```

- [ ] **Step 3: In `src/main/index.ts`, extend the `./vault` import** with `listFolders, renameFolder, deleteFolder`, then add handlers inside `registerIpc()` (after `createFolder`):

```ts
ipcMain.handle(IPC.listFolders, async () => {
  const dir = await readVaultDir(configPath())
  return dir ? listFolders(dir) : []
})
ipcMain.handle(IPC.renameFolder, async (_event, folder: string, newName: string) =>
  renameFolder(await requireVault(), folder, newName)
)
ipcMain.handle(IPC.deleteFolder, async (_event, folder: string) =>
  deleteFolder(await requireVault(), folder)
)
```

- [ ] **Step 4: In `src/preload/index.ts`, add to the `api` object**

```ts
  listFolders: () => ipcRenderer.invoke(IPC.listFolders),
  renameFolder: (folder, newName) => ipcRenderer.invoke(IPC.renameFolder, folder, newName),
  deleteFolder: (folder) => ipcRenderer.invoke(IPC.deleteFolder, folder),
```

- [ ] **Step 5: Typecheck** — `npm run typecheck` — Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add src/shared/ipc.ts src/main/index.ts src/preload/index.ts
git commit -m "feat(ipc): listFolders/renameFolder/deleteFolder"
```

---

## Task 3: Agent logging

**Files:** Create `src/main/agent/log.ts`, `src/main/agent/log.test.ts`; modify `src/main/agent/runner.ts`, `src/main/agent/runner.test.ts`, `src/main/index.ts`

- [ ] **Step 1: Write the failing test `log.test.ts`**

```ts
import { describe, it, expect, vi } from 'vitest'
import { noopLogger, createLogger } from './log'

describe('logger', () => {
  it('noopLogger does nothing', () => {
    expect(() => noopLogger('x', { a: 1 })).not.toThrow()
  })

  it('createLogger forwards a formatted line to its sink', () => {
    const sink = vi.fn()
    const log = createLogger(sink)
    log('spawn', { model: 'opus' })
    expect(sink).toHaveBeenCalledTimes(1)
    expect(sink.mock.calls[0][0]).toContain('spawn')
    expect(sink.mock.calls[0][0]).toContain('opus')
  })
})
```

- [ ] **Step 2: Run** — `npx vitest run src/main/agent/log.test.ts` — Expected: FAIL.

- [ ] **Step 3: Implement `log.ts`**

```ts
import { appendFile } from 'fs/promises'
import { join } from 'path'

export type AgentLogger = (event: string, data?: unknown) => void

function format(event: string, data?: unknown): string {
  let payload = ''
  if (data !== undefined) {
    try {
      payload = ' ' + (typeof data === 'string' ? data : JSON.stringify(data))
    } catch {
      payload = ' ' + String(data)
    }
  }
  return `[agent] ${event}${payload}`
}

export function createLogger(sink: (line: string) => void): AgentLogger {
  return (event, data) => sink(format(event, data))
}

export function createFileLogger(logDir: string): AgentLogger {
  const file = join(logDir, 'planfold-agent.log')
  return createLogger((line) => {
    // eslint-disable-next-line no-console
    console.log(line)
    void appendFile(file, line + '\n').catch(() => {})
  })
}

export const noopLogger: AgentLogger = () => {}
```

- [ ] **Step 4: Run** — `npx vitest run src/main/agent/log.test.ts` — Expected: PASS.

- [ ] **Step 5: Wire logging into `runner.ts`** — add `log` to `RunnerDeps`, import `noopLogger`, and log key moments.

Add import:

```ts
import { noopLogger, type AgentLogger } from './log'
```

Extend `RunnerDeps`:

```ts
export interface RunnerDeps {
  spawn?: typeof nodeSpawn
  contractContent?: string
  log?: AgentLogger
}
```

At the top of `runAgent` (after `const spawn = …`):

```ts
const log: AgentLogger = deps.log ?? noopLogger
```

Right after computing `child` (the spawn line):

```ts
log('spawn', {
  mode: req.mode ?? 'create',
  model: req.model,
  effort: req.effort,
  dirs: req.contextDirs ?? [],
  promptChars: buildPrompt(req).length
})
```

In `handleLines`, after `for (const event of mapClaudeEvent(json))`, log the event type (replace the inner loop body):

```ts
for (const event of mapClaudeEvent(json)) {
  log('event', event.type)
  onEvent(event)
}
```

In the `stderr` data handler, after appending:

```ts
log('stderr', chunk.trim())
```

In `close`:

```ts
log('close', { code })
```

In `error`:

```ts
log('error', err.message)
```

- [ ] **Step 6: Confirm the runner tests still pass** (they pass no `log`, so it defaults to `noopLogger`)

Run: `npx vitest run src/main/agent/runner.test.ts` — Expected: PASS.

- [ ] **Step 7: Supply the real logger in `src/main/index.ts`** — import and pass it to `runAgent`.

Add import:

```ts
import { createFileLogger } from './agent/log'
```

In the `IPC.startGeneration` handler, change the `runAgent(req, …)` call to include the logger:

```ts
const handle = runAgent(
  req,
  (event) => {
    mainWindow?.webContents.send(IPC.agentEvent, { runId, event })
    if (event.type === 'done' || event.type === 'error') runs.delete(runId)
  },
  { log: createFileLogger(app.getPath('logs')) }
)
```

- [ ] **Step 8: Typecheck + commit**

Run: `npm run typecheck` — Expected: no errors.

```bash
git add src/main/agent/log.ts src/main/agent/log.test.ts src/main/agent/runner.ts src/main/agent/runner.test.ts src/main/index.ts
git commit -m "feat(agent): structured logging of spawn/events/stderr/close"
```

---

## Task 4: Unified Composer (fixed, full-width, inline controls)

**Files:** Create `src/renderer/src/components/Composer.tsx`, `src/renderer/src/components/Composer.test.tsx`; append styles to `src/renderer/src/theme/global.css`

One component for both creating and revising. Fixed full-width at the bottom. Model / thinking / context controls live **inside** the field as pill buttons with popovers. Auto-grows; not resizable.

- [ ] **Step 1: Write the failing test `Composer.test.tsx`**

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { Composer } from './Composer'
import type { PlanfoldApi } from '@shared/ipc'

beforeEach(() => {
  localStorage.clear()
  ;(window as unknown as { planfold: Partial<PlanfoldApi> }).planfold = {
    pickDirectory: vi.fn().mockResolvedValue('/repo/x')
  }
})

describe('Composer', () => {
  it('create mode: shows the task placeholder + Generate, submits config, clears', () => {
    const onSubmit = vi.fn()
    render(<Composer mode="create" onSubmit={onSubmit} />)
    const input = screen.getByPlaceholderText(/Describe the task/)
    fireEvent.change(input, { target: { value: '  migrate auth  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    expect(onSubmit).toHaveBeenCalledWith({
      task: 'migrate auth',
      model: 'claude-opus-4-8',
      effort: 'medium',
      contextDirs: []
    })
    expect((input as HTMLTextAreaElement).value).toBe('')
  })

  it('revise mode: shows the change placeholder + Send', () => {
    render(<Composer mode="revise" onSubmit={vi.fn()} />)
    expect(screen.getByPlaceholderText(/Ask AI to change/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument()
  })

  it('changes the model via the inline popover', () => {
    const onSubmit = vi.fn()
    render(<Composer mode="create" onSubmit={onSubmit} />)
    fireEvent.click(screen.getByRole('button', { name: /Opus 4\.8/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Sonnet 4.6' }))
    fireEvent.change(screen.getByPlaceholderText(/Describe the task/), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    expect(onSubmit.mock.calls[0][0].model).toBe('claude-sonnet-4-6')
  })

  it('adds a context folder via the inline popover', async () => {
    render(<Composer mode="create" onSubmit={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /Context/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Add folder…' }))
    expect(await screen.findByText('/repo/x')).toBeInTheDocument()
  })

  it('disables submit while busy', () => {
    render(<Composer mode="revise" busy onSubmit={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Working…' })).toBeDisabled()
  })
})
```

- [ ] **Step 2: Run** — `npx vitest run src/renderer/src/components/Composer.test.tsx` — Expected: FAIL (not found).

- [ ] **Step 3: Implement `Composer.tsx`**

```tsx
import { useEffect, useRef, useState } from 'react'
import type { Effort } from '@shared/agent'

export interface ComposerConfig {
  task: string
  model: string
  effort: Effort
  contextDirs: string[]
}

const MODELS = [
  { id: 'claude-opus-4-8', label: 'Opus 4.8' },
  { id: 'claude-sonnet-4-6', label: 'Sonnet 4.6' },
  { id: 'claude-haiku-4-5-20251001', label: 'Haiku 4.5' }
]
const EFFORTS: Effort[] = ['low', 'medium', 'high', 'xhigh', 'max']
const DEFAULTS_KEY = 'planfold.genDefaults'

type Popover = null | 'model' | 'effort' | 'context'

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

export function Composer({
  mode,
  busy,
  onSubmit
}: {
  mode: 'create' | 'revise'
  busy?: boolean
  onSubmit: (config: ComposerConfig) => void
}): JSX.Element {
  const [task, setTask] = useState('')
  const [model, setModel] = useState('claude-opus-4-8')
  const [effort, setEffort] = useState<Effort>('medium')
  const [contextDirs, setContextDirs] = useState<string[]>([])
  const [popover, setPopover] = useState<Popover>(null)
  const fieldRef = useRef<HTMLDivElement>(null)
  const taRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const d = loadDefaults()
    setModel(d.model)
    setEffort(d.effort)
    setContextDirs(d.contextDirs)
  }, [])

  // auto-grow (not resizable)
  useEffect(() => {
    const ta = taRef.current
    if (!ta) return
    ta.style.height = 'auto'
    ta.style.height = `${Math.min(ta.scrollHeight, 200)}px`
  }, [task])

  // close popovers on outside click
  useEffect(() => {
    if (!popover) return
    const onDown = (e: MouseEvent): void => {
      if (fieldRef.current && !fieldRef.current.contains(e.target as Node)) setPopover(null)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [popover])

  const addDir = async (): Promise<void> => {
    const dir = await window.planfold.pickDirectory()
    if (dir && !contextDirs.includes(dir)) setContextDirs([...contextDirs, dir])
  }
  const removeDir = (dir: string): void => setContextDirs(contextDirs.filter((d) => d !== dir))

  const trimmed = task.trim()
  const canSubmit = trimmed !== '' && !busy
  const submit = (): void => {
    if (!canSubmit) return
    localStorage.setItem(DEFAULTS_KEY, JSON.stringify({ model, effort, contextDirs }))
    onSubmit({ task: trimmed, model, effort, contextDirs })
    setTask('')
    setPopover(null)
  }

  const placeholder =
    mode === 'create' ? 'Describe the task to plan…' : 'Ask AI to change this plan…'
  const submitLabel = busy ? 'Working…' : mode === 'create' ? 'Generate' : 'Send'

  return (
    <div className="composer-bar">
      <div className={'composer-field' + (busy ? ' busy' : '')} ref={fieldRef}>
        <textarea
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
        <div className="composer-tools">
          <div className="composer-controls">
            <div className="ctl-wrap">
              <button
                type="button"
                className="ctl"
                aria-haspopup="menu"
                aria-expanded={popover === 'model'}
                onClick={() => setPopover(popover === 'model' ? null : 'model')}
              >
                {modelLabel(model)} <span className="ctl-caret">▾</span>
              </button>
              {popover === 'model' && (
                <div className="popover" role="menu">
                  {MODELS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={m.id === model ? 'on' : ''}
                      onClick={() => {
                        setModel(m.id)
                        setPopover(null)
                      }}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="ctl-wrap">
              <button
                type="button"
                className="ctl"
                aria-haspopup="menu"
                aria-expanded={popover === 'effort'}
                onClick={() => setPopover(popover === 'effort' ? null : 'effort')}
              >
                think: {effort} <span className="ctl-caret">▾</span>
              </button>
              {popover === 'effort' && (
                <div className="popover" role="menu">
                  {EFFORTS.map((e) => (
                    <button
                      key={e}
                      type="button"
                      className={e === effort ? 'on' : ''}
                      onClick={() => {
                        setEffort(e)
                        setPopover(null)
                      }}
                    >
                      {e}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="ctl-wrap">
              <button
                type="button"
                className="ctl"
                aria-haspopup="menu"
                aria-expanded={popover === 'context'}
                onClick={() => setPopover(popover === 'context' ? null : 'context')}
              >
                + Context{contextDirs.length ? ` (${contextDirs.length})` : ''}
              </button>
              {popover === 'context' && (
                <div className="popover popover-wide" role="menu">
                  {contextDirs.map((d) => (
                    <div key={d} className="popover-dir">
                      <span className="popover-dir-path">{d}</span>
                      <button type="button" aria-label={`Remove ${d}`} onClick={() => removeDir(d)}>
                        ×
                      </button>
                    </div>
                  ))}
                  <button type="button" className="popover-add" onClick={addDir}>
                    Add folder…
                  </button>
                </div>
              )}
            </div>
          </div>
          <button type="button" className="composer-send" disabled={!canSubmit} onClick={submit}>
            {submitLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Append styles to `src/renderer/src/theme/global.css`**

```css
/* ===== Composer (command bar) ===== */
.composer-bar {
  position: sticky;
  bottom: 0;
  width: 100%;
  padding: 14px 28px 18px;
  background: linear-gradient(180deg, rgba(252, 251, 249, 0), var(--paper) 34%);
}
.composer-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 12px 10px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 16px;
  box-shadow: 0 6px 22px rgba(30, 27, 23, 0.06);
  transition:
    box-shadow 0.15s,
    border-color 0.15s;
}
.composer-field:focus-within {
  border-color: #cfc9f4;
  box-shadow: 0 10px 30px rgba(91, 83, 224, 0.12);
}
.composer-field.busy {
  opacity: 0.75;
}
.composer-text {
  border: none;
  outline: none;
  resize: none;
  width: 100%;
  min-height: 24px;
  max-height: 200px;
  font-family: var(--ui);
  font-size: 15px;
  line-height: 1.5;
  color: var(--ink);
  background: transparent;
  padding: 4px 6px;
}
.composer-tools {
  display: flex;
  align-items: center;
  gap: 8px;
}
.composer-controls {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
  flex-wrap: wrap;
}
.ctl-wrap {
  position: relative;
}
.ctl {
  font-family: var(--ui);
  font-size: 12px;
  color: var(--ink-soft);
  background: #faf8f4;
  border: 1px solid var(--line);
  border-radius: 999px;
  padding: 5px 11px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.ctl:hover {
  background: #f1eee8;
  color: var(--ink);
}
.ctl-caret {
  font-size: 9px;
  opacity: 0.6;
}
.popover {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 0;
  z-index: 30;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 12px;
  box-shadow: 0 14px 36px rgba(30, 27, 23, 0.16);
  padding: 5px;
  min-width: 150px;
  display: flex;
  flex-direction: column;
  animation: pop 0.12s ease-out;
}
.popover-wide {
  min-width: 260px;
}
.popover button {
  all: unset;
  cursor: pointer;
  font-size: 12.5px;
  padding: 7px 10px;
  border-radius: 8px;
  color: var(--ink);
}
.popover button:hover {
  background: #f1eee8;
}
.popover button.on {
  color: var(--accent);
  font-weight: 600;
}
.popover-dir {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 8px;
  font-family: var(--mono);
  font-size: 11px;
  color: var(--ink-soft);
}
.popover-dir-path {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.popover-dir button {
  all: unset;
  cursor: pointer;
  color: var(--ink-soft);
  padding: 0 4px;
}
.popover-add {
  color: var(--accent) !important;
  font-weight: 500;
  border-top: 1px solid var(--line);
  margin-top: 3px;
  padding-top: 8px !important;
}
.composer-send {
  font-family: var(--ui);
  font-size: 13px;
  font-weight: 600;
  padding: 8px 18px;
  border: none;
  border-radius: 999px;
  background: var(--accent);
  color: #fff;
  cursor: pointer;
  transition:
    opacity 0.15s,
    transform 0.05s;
}
.composer-send:hover:not(:disabled) {
  opacity: 0.92;
}
.composer-send:active:not(:disabled) {
  transform: translateY(1px);
}
.composer-send:disabled {
  opacity: 0.4;
  cursor: default;
}
@keyframes pop {
  from {
    opacity: 0;
    transform: translateY(4px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
```

- [ ] **Step 5: Run** — `npx vitest run src/renderer/src/components/Composer.test.tsx` — Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/renderer/src/components/Composer.tsx src/renderer/src/components/Composer.test.tsx src/renderer/src/theme/global.css
git commit -m "feat(renderer): unified Composer with inline model/effort/context controls"
```

---

## Task 5: Inline paragraph editing (contentEditable, no style change)

**Files:** Add `turndown`; create `src/renderer/src/components/blocks/ProseEditable.tsx`, `ProseEditable.test.tsx`; modify `PlanDocument.tsx`; delete `EditableProse.tsx` + test

Editing happens **in place** in the rendered text — no textarea, no style swap. On blur the edited HTML is converted back to Markdown.

- [ ] **Step 1: Install turndown**

Run: `npm install turndown@^7 && npm install -D @types/turndown`
Expected: both added.

- [ ] **Step 2: Write the failing test `ProseEditable.test.tsx`**

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ProseEditable } from './ProseEditable'

describe('ProseEditable', () => {
  it('renders markdown and stays styled (heading remains a heading)', () => {
    render(<ProseEditable markdown={'# Title'} onEdit={vi.fn()} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Title' })).toBeInTheDocument()
  })

  it('converts edited HTML back to markdown on blur', () => {
    const onEdit = vi.fn()
    const { container } = render(<ProseEditable markdown={'# Title'} onEdit={onEdit} />)
    const editable = container.querySelector('.prose') as HTMLElement
    editable.innerHTML = '<h1>Changed</h1>'
    fireEvent.blur(editable)
    expect(onEdit).toHaveBeenCalledWith('# Changed')
  })

  it('does not call onEdit when the content is unchanged', () => {
    const onEdit = vi.fn()
    const { container } = render(<ProseEditable markdown={'plain text'} onEdit={onEdit} />)
    fireEvent.blur(container.querySelector('.prose') as HTMLElement)
    expect(onEdit).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 3: Run** — `npx vitest run src/renderer/src/components/blocks/ProseEditable.test.tsx` — Expected: FAIL (not found).

- [ ] **Step 4: Implement `ProseEditable.tsx`**

```tsx
import { useRef } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import TurndownService from 'turndown'

const turndown = new TurndownService({
  headingStyle: 'atx',
  bulletListMarker: '-',
  codeBlockStyle: 'fenced'
})

export function ProseEditable({
  markdown,
  onEdit
}: {
  markdown: string
  onEdit: (markdown: string) => void
}): JSX.Element {
  const ref = useRef<HTMLDivElement>(null)

  const commit = (): void => {
    const el = ref.current
    if (!el) return
    const next = turndown.turndown(el.innerHTML).trim()
    if (next !== markdown.trim()) onEdit(next)
  }

  // contentEditable owns the DOM while focused; React only re-renders when `markdown`
  // changes (after commit), so editing is never interrupted.
  return (
    <div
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
    </div>
  )
}
```

- [ ] **Step 5: Run** — `npx vitest run src/renderer/src/components/blocks/ProseEditable.test.tsx` — Expected: PASS.

- [ ] **Step 6: Update `PlanDocument.tsx`** — replace the `EditableProse` import with `ProseEditable` and use it in the prose case.

Change the import:

```tsx
import { ProseEditable } from './blocks/ProseEditable'
```

Replace the `case 'prose':` return:

```tsx
          case 'prose':
            return editable ? (
              <ProseEditable key={i} markdown={block.markdown} onEdit={(md) => editProse(i, md)} />
            ) : (
              <Prose key={i} markdown={block.markdown} />
            )
```

- [ ] **Step 7: Update the editable test in `PlanDocument.test.tsx`** — replace the prior double-click test with an inline one:

```tsx
it('emits updated raw after inline-editing a prose block', () => {
  const onChange = vi.fn()
  const raw = '---\nstatus: todo\n---\n\n# Title\n\nold body'
  const { container } = render(<PlanDocument raw={raw} onChange={onChange} />)
  const editables = container.querySelectorAll('.editable-inline')
  const target = editables[editables.length - 1] as HTMLElement
  target.innerHTML = '<p>new body</p>'
  fireEvent.blur(target)
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(onChange.mock.calls[0][0] as string).toContain('new body')
})
```

- [ ] **Step 8: Delete the old component**

```bash
git rm src/renderer/src/components/blocks/EditableProse.tsx src/renderer/src/components/blocks/EditableProse.test.tsx
```

- [ ] **Step 9: Run + commit**

Run: `npx vitest run src/renderer/src/components/PlanDocument.test.tsx src/renderer/src/components/blocks/ProseEditable.test.tsx` — Expected: PASS.

```bash
git add -A
git commit -m "feat(renderer): inline contentEditable paragraph editing (turndown); drop EditableProse"
```

> **Note for the implementer:** `editable-inline` must not change appearance vs. `.prose` — only `outline:none` on focus and a faint hover affordance (added in Task 8's CSS). The styling/typography stays identical so editing is "in place."

---

## Task 6: VaultTree overhaul — empty folders, collapse, whitespace, right-click

**Files:** Replace `src/renderer/src/components/VaultTree.tsx`, `VaultTree.test.tsx`

Adds: render **all** folders (incl. empty, from a new `folders` prop that now contains every folder), collapsible folders (persisted), generous spacing, **right-click** context menus on both plans and folders, and a folder menu (Rename / Delete / New plan-into is out of scope — Rename + Delete + New folder remain). Drag-and-drop and the ⋯ menu stay.

- [ ] **Step 1: Replace `VaultTree.tsx`**

```tsx
import { useEffect, useState } from 'react'
import type { VaultEntry } from '@shared/ipc'

interface Props {
  entries: VaultEntry[]
  folders: string[]
  selectedPath: string | null
  onSelect: (path: string) => void
  onMove: (path: string, folder: string) => void
  onRename: (path: string, title: string) => void
  onDelete: (path: string) => void
  onNewFolder: (name: string) => void
  onRenameFolder: (folder: string, newName: string) => void
  onDeleteFolder: (folder: string) => void
}

type Menu =
  | { kind: 'plan'; path: string; title: string; folder: string }
  | { kind: 'folder'; folder: string }
const COLLAPSE_KEY = 'planfold.collapsedFolders'

function loadCollapsed(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(COLLAPSE_KEY) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

export function VaultTree(props: Props): JSX.Element {
  const {
    entries,
    folders,
    selectedPath,
    onSelect,
    onMove,
    onRename,
    onDelete,
    onNewFolder,
    onRenameFolder,
    onDeleteFolder
  } = props
  const [menu, setMenu] = useState<{ x: number; y: number; target: Menu } | null>(null)
  const [renaming, setRenaming] = useState<Menu | null>(null)
  const [renameText, setRenameText] = useState('')
  const [newFolder, setNewFolder] = useState(false)
  const [newFolderText, setNewFolderText] = useState('')
  const [collapsed, setCollapsed] = useState<Set<string>>(loadCollapsed)

  useEffect(() => {
    localStorage.setItem(COLLAPSE_KEY, JSON.stringify([...collapsed]))
  }, [collapsed])

  useEffect(() => {
    if (!menu) return
    const close = (): void => setMenu(null)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [menu])

  const root = entries.filter((e) => e.folder === '')
  const byFolder = new Map<string, VaultEntry[]>()
  for (const e of entries) {
    if (!e.folder) continue
    const list = byFolder.get(e.folder) ?? []
    list.push(e)
    byFolder.set(e.folder, list)
  }

  const toggle = (folder: string): void =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(folder)) next.delete(folder)
      else next.add(folder)
      return next
    })

  const openMenu = (e: React.MouseEvent, target: Menu): void => {
    e.preventDefault()
    e.stopPropagation()
    setMenu({ x: e.clientX, y: e.clientY, target })
  }
  const allowDrop = (ev: React.DragEvent): void => ev.preventDefault()
  const dropTo =
    (folder: string) =>
    (ev: React.DragEvent): void => {
      ev.preventDefault()
      const path = ev.dataTransfer.getData('text/plain')
      if (path) onMove(path, folder)
    }

  const commitRename = (): void => {
    if (renaming && renameText.trim()) {
      if (renaming.kind === 'plan') onRename(renaming.path, renameText.trim())
      else onRenameFolder(renaming.folder, renameText.trim())
    }
    setRenaming(null)
  }
  const startRename = (target: Menu): void => {
    setMenu(null)
    setRenaming(target)
    setRenameText(target.kind === 'plan' ? target.title : target.folder)
  }
  const commitNewFolder = (): void => {
    if (newFolderText.trim()) onNewFolder(newFolderText.trim())
    setNewFolder(false)
    setNewFolderText('')
  }

  const renderRow = (e: VaultEntry): JSX.Element => {
    if (renaming?.kind === 'plan' && renaming.path === e.path) {
      return (
        <div key={e.path} className="trow">
          <input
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
        </div>
      )
    }
    const target: Menu = { kind: 'plan', path: e.path, title: e.title, folder: e.folder }
    return (
      <div
        key={e.path}
        className={'trow' + (e.path === selectedPath ? ' on' : '')}
        draggable
        onDragStart={(ev) => ev.dataTransfer.setData('text/plain', e.path)}
        onContextMenu={(ev) => openMenu(ev, target)}
      >
        <button type="button" className="trow-main" onClick={() => onSelect(e.path)}>
          <span className="name">{e.title}</span>
          <span className={'rstat ' + e.status}>{e.status}</span>
        </button>
        <button
          type="button"
          className="trow-more"
          aria-label={`Actions for ${e.title}`}
          onClick={(ev) => openMenu(ev, target)}
        >
          ⋯
        </button>
      </div>
    )
  }

  return (
    <nav className="tree">
      <div className="tree-root" onDragOver={allowDrop} onDrop={dropTo('')}>
        {root.map(renderRow)}
      </div>

      {folders.map((folder) => {
        const items = byFolder.get(folder) ?? []
        const isCollapsed = collapsed.has(folder)
        if (renaming?.kind === 'folder' && renaming.folder === folder) {
          return (
            <input
              key={folder}
              className="rename-input folder-rename"
              autoFocus
              value={renameText}
              onChange={(ev) => setRenameText(ev.target.value)}
              onBlur={commitRename}
              onKeyDown={(ev) => {
                if (ev.key === 'Enter') commitRename()
                if (ev.key === 'Escape') setRenaming(null)
              }}
            />
          )
        }
        return (
          <div key={folder} className="folder-group">
            <div
              className="trow folder"
              onDragOver={allowDrop}
              onDrop={dropTo(folder)}
              onContextMenu={(ev) => openMenu(ev, { kind: 'folder', folder })}
            >
              <button
                type="button"
                className="folder-toggle"
                aria-label={`Toggle ${folder}`}
                onClick={() => toggle(folder)}
              >
                <span className={'chev' + (isCollapsed ? ' closed' : '')}>▾</span>
                <span className="name">{folder}</span>
              </button>
              <span className="folder-count">{items.length || ''}</span>
            </div>
            {!isCollapsed && <div className="children">{items.map(renderRow)}</div>}
          </div>
        )
      })}

      {newFolder ? (
        <input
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
        <button type="button" className="newfolder" onClick={() => setNewFolder(true)}>
          + New folder
        </button>
      )}

      {menu && (
        <div
          className="ctxmenu"
          style={{ left: menu.x, top: menu.y }}
          role="menu"
          onMouseDown={(e) => e.stopPropagation()}
        >
          {menu.target.kind === 'plan' ? (
            <>
              <button type="button" onClick={() => startRename(menu.target)}>
                Rename
              </button>
              <div className="menu-sub">
                <span className="menu-sub-label">Move to</span>
                <button
                  type="button"
                  onClick={() => {
                    onMove((menu.target as { path: string }).path, '')
                    setMenu(null)
                  }}
                >
                  Root
                </button>
                {folders
                  .filter((f) => f !== (menu.target as { folder: string }).folder)
                  .map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => {
                        onMove((menu.target as { path: string }).path, f)
                        setMenu(null)
                      }}
                    >
                      {f}
                    </button>
                  ))}
              </div>
              <button
                type="button"
                className="menu-danger"
                onClick={() => {
                  onDelete((menu.target as { path: string }).path)
                  setMenu(null)
                }}
              >
                Delete
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => startRename(menu.target)}>
                Rename folder
              </button>
              <button
                type="button"
                className="menu-danger"
                onClick={() => {
                  onDeleteFolder((menu.target as { folder: string }).folder)
                  setMenu(null)
                }}
              >
                Delete folder
              </button>
            </>
          )}
        </div>
      )}
    </nav>
  )
}
```

- [ ] **Step 2: Replace `VaultTree.test.tsx`**

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { VaultTree } from './VaultTree'
import type { VaultEntry } from '@shared/ipc'

const entries: VaultEntry[] = [
  {
    path: '/v/Portal/auth.md',
    relPath: 'Portal/auth.md',
    folder: 'Portal',
    title: 'Auth',
    status: 'doing'
  },
  { path: '/v/loose.md', relPath: 'loose.md', folder: '', title: 'Loose', status: 'todo' }
]
const noop = (): void => {}
const base = {
  entries,
  folders: ['Empty', 'Portal'],
  selectedPath: null,
  onSelect: noop,
  onMove: noop,
  onRename: noop,
  onDelete: noop,
  onNewFolder: noop,
  onRenameFolder: noop,
  onDeleteFolder: noop
}
function dataTransfer(init: Record<string, string> = {}) {
  const store = { ...init }
  return {
    getData: (k: string) => store[k] ?? '',
    setData: (k: string, v: string) => {
      store[k] = v
    }
  }
}

beforeEach(() => localStorage.clear())

describe('VaultTree', () => {
  it('renders empty folders too and no (root) label', () => {
    render(<VaultTree {...base} />)
    expect(screen.getByText('Empty')).toBeInTheDocument() // empty folder still shown
    expect(screen.queryByText('(root)')).toBeNull()
    expect(screen.getByText('Loose')).toBeInTheDocument()
  })

  it('collapses and expands a folder', () => {
    render(<VaultTree {...base} />)
    expect(screen.getByText('Auth')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Toggle Portal' }))
    expect(screen.queryByText('Auth')).toBeNull()
  })

  it('opens a context menu on right-click and deletes', () => {
    const onDelete = vi.fn()
    render(<VaultTree {...base} onDelete={onDelete} />)
    fireEvent.contextMenu(screen.getByText('Loose'))
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onDelete).toHaveBeenCalledWith('/v/loose.md')
  })

  it('deletes a folder via folder right-click', () => {
    const onDeleteFolder = vi.fn()
    render(<VaultTree {...base} onDeleteFolder={onDeleteFolder} />)
    fireEvent.contextMenu(screen.getByText('Empty'))
    fireEvent.click(screen.getByRole('button', { name: 'Delete folder' }))
    expect(onDeleteFolder).toHaveBeenCalledWith('Empty')
  })

  it('moves a plan via drag-and-drop onto a folder', () => {
    const onMove = vi.fn()
    render(<VaultTree {...base} onMove={onMove} />)
    const dt = dataTransfer()
    fireEvent.dragStart(screen.getByText('Loose').closest('.trow')!, { dataTransfer: dt })
    fireEvent.drop(screen.getByText('Portal').closest('.folder')!, { dataTransfer: dt })
    expect(onMove).toHaveBeenCalledWith('/v/loose.md', 'Portal')
  })

  it('creates a new folder', () => {
    const onNewFolder = vi.fn()
    render(<VaultTree {...base} onNewFolder={onNewFolder} />)
    fireEvent.click(screen.getByRole('button', { name: '+ New folder' }))
    const input = screen.getByPlaceholderText('Folder name')
    fireEvent.change(input, { target: { value: 'Ideas' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onNewFolder).toHaveBeenCalledWith('Ideas')
  })
})
```

- [ ] **Step 3: Run** — `npx vitest run src/renderer/src/components/VaultTree.test.tsx` — Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/renderer/src/components/VaultTree.tsx src/renderer/src/components/VaultTree.test.tsx
git commit -m "feat(renderer): vault tree — empty folders, collapse, right-click menus"
```

---

## Task 7: StreamingPlanView — keep the document during revise

**Files:** Modify `src/renderer/src/components/StreamingPlanView.tsx`, `StreamingPlanView.test.tsx`

During revise the doc must not blank: while the new content has not started streaming, show the existing plan (`fallback`) with the same inline loader; swap to the live new version once it arrives.

- [ ] **Step 1: Replace `StreamingPlanView.tsx`**

```tsx
import type { Activity } from '@shared/agent'
import type { GenStatus } from '../streaming/useGeneration'
import { stableAndPending } from '../streaming/stable-pending'
import { PlanDocument } from './PlanDocument'
import { InlineActivity } from './InlineActivity'
import { DraftBar } from './DraftBar'

export function StreamingPlanView({
  raw,
  fallback,
  activities,
  thinking,
  status,
  model,
  onCancel
}: {
  raw: string
  fallback?: string
  activities: Activity[]
  thinking: string
  status: GenStatus
  model: string
  onCancel: () => void
}): JSX.Element {
  const showFallback = raw.trim() === '' && (fallback ?? '').trim() !== ''
  const { stable, pending } = stableAndPending(raw)
  return (
    <div className="streaming">
      {showFallback ? (
        <PlanDocument raw={fallback as string} onChange={() => {}} editable={false} />
      ) : (
        <>
          <PlanDocument raw={stable} onChange={() => {}} editable={false} />
          {pending && (
            <pre className="typing-tail">
              {pending}
              <span className="cursor" />
            </pre>
          )}
        </>
      )}
      {status === 'drafting' && <InlineActivity activities={activities} thinking={thinking} />}
      <DraftBar status={status} model={model} onCancel={onCancel} />
    </div>
  )
}
```

- [ ] **Step 2: Replace `StreamingPlanView.test.tsx`**

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { StreamingPlanView } from './StreamingPlanView'
import type { Activity } from '@shared/agent'

const activities: Activity[] = [{ tool: 'Read', kind: 'read', detail: 'a.ts' }]

describe('StreamingPlanView', () => {
  it('shows the fallback document (no blank) before new content streams', () => {
    render(
      <StreamingPlanView
        raw=""
        fallback={'# Existing Plan\n\nkeep me'}
        activities={activities}
        thinking=""
        status="drafting"
        model="m"
        onCancel={() => {}}
      />
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Existing Plan' })).toBeInTheDocument()
    expect(screen.getByText(/a\.ts/)).toBeInTheDocument()
  })

  it('shows streamed content once it arrives, with half-written blocks in the typing tail', () => {
    render(
      <StreamingPlanView
        raw={'# New\n\nintro\n\n:::fork{q="Q?"}\n- option(id=a) A'}
        fallback={'# Existing Plan'}
        activities={activities}
        thinking=""
        status="drafting"
        model="m"
        onCancel={() => {}}
      />
    )
    expect(screen.getByRole('heading', { level: 1, name: 'New' })).toBeInTheDocument()
    expect(screen.getByText(/:::fork\{q="Q\?"\}/)).toBeInTheDocument()
  })
})
```

- [ ] **Step 3: Run** — `npx vitest run src/renderer/src/components/StreamingPlanView.test.tsx` — Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/renderer/src/components/StreamingPlanView.tsx src/renderer/src/components/StreamingPlanView.test.tsx
git commit -m "feat(renderer): keep document visible during revise (fallback)"
```

---

## Task 8: App integration — unified composer, background generation, resizable rail

**Files:** Replace `src/renderer/src/App.tsx`, `src/renderer/src/App.test.tsx`; append to `src/renderer/src/theme/global.css`; delete `NewPlanComposer.tsx(+test)`, `PlanChatBox.tsx(+test)`

Generation is now **owned by a path** (`generatingPath`) and runs in the background — navigating to another plan no longer cancels or loses it. The unified `Composer` is always pinned at the bottom (create when nothing is selected, revise when a plan is open). The rail is resizable.

- [ ] **Step 1: Replace `src/renderer/src/App.tsx`**

```tsx
import { useCallback, useEffect, useRef, useState } from 'react'
import type { VaultEntry } from '@shared/ipc'
import { VaultTree } from './components/VaultTree'
import { PlanDocument } from './components/PlanDocument'
import { Composer, type ComposerConfig } from './components/Composer'
import { StreamingPlanView } from './components/StreamingPlanView'
import { useGeneration } from './streaming/useGeneration'

function deriveTitle(task: string): string {
  const first = task.split('\n')[0].trim()
  return first ? first.slice(0, 60) : 'Untitled plan'
}
function loadRailWidth(): number {
  const v = Number(localStorage.getItem('planfold.railWidth'))
  return v >= 180 && v <= 480 ? v : 256
}

export default function App(): JSX.Element {
  const [vaultDir, setVaultDir] = useState<string | null>(null)
  const [entries, setEntries] = useState<VaultEntry[]>([])
  const [folders, setFolders] = useState<string[]>([])
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [raw, setRaw] = useState('')
  const [generatingPath, setGeneratingPath] = useState<string | null>(null)
  const [reviseFallback, setReviseFallback] = useState('')
  const [streamModel, setStreamModel] = useState('claude-opus-4-8')
  const [railWidth, setRailWidth] = useState<number>(loadRailWidth)
  const savingRef = useRef(false)
  const gen = useGeneration()

  const refresh = useCallback(async (): Promise<void> => {
    const [plans, fldrs] = await Promise.all([
      window.planfold.listPlans(),
      window.planfold.listFolders()
    ])
    setEntries(plans)
    setFolders(fldrs)
  }, [])

  useEffect(() => {
    window.planfold.getVault().then(async (dir) => {
      setVaultDir(dir)
      if (dir) await refresh()
    })
  }, [refresh])

  // persist a finished generation to its owning path
  useEffect(() => {
    if (gen.status !== 'done' || !generatingPath || savingRef.current) return
    const target = generatingPath
    if (!gen.raw.trim()) {
      setGeneratingPath(null)
      setReviseFallback('')
      return
    }
    savingRef.current = true
    window.planfold
      .writePlan(target, gen.raw)
      .then(async () => {
        await refresh()
        if (selectedPath === target) setRaw(gen.raw)
        setGeneratingPath(null)
        setReviseFallback('')
        savingRef.current = false
      })
      .catch((err: unknown) => {
        // eslint-disable-next-line no-console
        console.error('[planfold] writePlan failed', err)
        setGeneratingPath(null)
        setReviseFallback('')
        savingRef.current = false
      })
  }, [gen.status, gen.raw, generatingPath, selectedPath, refresh])

  const pickVault = async (): Promise<void> => {
    const dir = await window.planfold.pickVault()
    if (dir) {
      setVaultDir(dir)
      await refresh()
    }
  }

  const openPlan = async (path: string): Promise<void> => {
    // background generation keeps running; we just change what is shown
    setSelectedPath(path)
    setRaw(await window.planfold.readPlan(path))
  }
  const newPlan = (): void => setSelectedPath(null)

  const onChange = async (nextRaw: string): Promise<void> => {
    if (!selectedPath) return
    setRaw(nextRaw)
    await window.planfold.writePlan(selectedPath, nextRaw)
    await refresh()
  }

  const submitComposer = async (config: ComposerConfig): Promise<void> => {
    const contextDirs = config.contextDirs.length ? config.contextDirs : vaultDir ? [vaultDir] : []
    setStreamModel(config.model)
    if (selectedPath) {
      setReviseFallback(raw)
      setGeneratingPath(selectedPath)
      await gen.start({
        task: config.task,
        mode: 'revise',
        currentPlan: raw,
        model: config.model,
        effort: config.effort,
        contextDirs
      })
    } else {
      const path = await window.planfold.createPlan(deriveTitle(config.task))
      await refresh()
      setSelectedPath(path)
      setReviseFallback('')
      setGeneratingPath(path)
      await gen.start({
        task: config.task,
        model: config.model,
        effort: config.effort,
        contextDirs
      })
    }
  }

  const stopGeneration = (): void => {
    gen.cancel()
    setGeneratingPath(null)
    setReviseFallback('')
  }

  const syncPaths = (oldP: string, newP: string): void => {
    if (selectedPath === oldP) setSelectedPath(newP)
    if (generatingPath === oldP) setGeneratingPath(newP)
  }
  const onMove = async (path: string, folder: string): Promise<void> => {
    const np = await window.planfold.movePlan(path, folder)
    await refresh()
    syncPaths(path, np)
  }
  const onRename = async (path: string, title: string): Promise<void> => {
    const np = await window.planfold.renamePlan(path, title)
    await refresh()
    syncPaths(path, np)
    if (selectedPath === path) setRaw(await window.planfold.readPlan(np))
  }
  const onDelete = async (path: string): Promise<void> => {
    if (generatingPath === path) stopGeneration()
    await window.planfold.deletePlan(path)
    await refresh()
    if (selectedPath === path) {
      setSelectedPath(null)
      setRaw('')
    }
  }
  const onNewFolder = async (name: string): Promise<void> => {
    await window.planfold.createFolder(name)
    await refresh()
  }
  const onRenameFolder = async (folder: string, newName: string): Promise<void> => {
    await window.planfold.renameFolder(folder, newName)
    await refresh()
  }
  const onDeleteFolder = async (folder: string): Promise<void> => {
    await window.planfold.deleteFolder(folder)
    await refresh()
  }

  const startResize = (e: React.MouseEvent): void => {
    e.preventDefault()
    const onMoveDoc = (ev: MouseEvent): void =>
      setRailWidth(Math.min(480, Math.max(180, ev.clientX)))
    const onUp = (): void => {
      document.removeEventListener('mousemove', onMoveDoc)
      document.removeEventListener('mouseup', onUp)
      setRailWidth((w) => {
        localStorage.setItem('planfold.railWidth', String(w))
        return w
      })
    }
    document.addEventListener('mousemove', onMoveDoc)
    document.addEventListener('mouseup', onUp)
  }

  if (!vaultDir) {
    return (
      <div className="empty">
        <button onClick={pickVault}>Choose a vault folder…</button>
      </div>
    )
  }

  const isStreaming = selectedPath !== null && selectedPath === generatingPath
  const composerMode: 'create' | 'revise' = selectedPath ? 'revise' : 'create'

  return (
    <div className="app">
      <aside className="rail" style={{ width: railWidth }}>
        <div className="brand">
          <span className="dot" /> Planfold
        </div>
        <button type="button" className="newplan" onClick={newPlan}>
          + New plan
        </button>
        <VaultTree
          entries={entries}
          folders={folders}
          selectedPath={selectedPath}
          onSelect={openPlan}
          onMove={onMove}
          onRename={onRename}
          onDelete={onDelete}
          onNewFolder={onNewFolder}
          onRenameFolder={onRenameFolder}
          onDeleteFolder={onDeleteFolder}
        />
      </aside>
      <div
        className="rail-resizer"
        role="separator"
        aria-orientation="vertical"
        onMouseDown={startResize}
      />
      <main className="stage">
        <div className="stage-scroll">
          {isStreaming ? (
            <StreamingPlanView
              raw={gen.raw}
              fallback={reviseFallback}
              activities={gen.activities}
              thinking={gen.thinking}
              status={gen.status}
              model={`${streamModel} · local`}
              onCancel={stopGeneration}
            />
          ) : selectedPath ? (
            <PlanDocument raw={raw} onChange={onChange} />
          ) : (
            <div className="welcome">Describe a task below to start a new plan.</div>
          )}
        </div>
        <Composer mode={composerMode} busy={generatingPath !== null} onSubmit={submitComposer} />
      </main>
    </div>
  )
}
```

- [ ] **Step 2: Replace `src/renderer/src/App.test.tsx`**

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import App from './App'
import type { PlanfoldApi, VaultEntry } from '@shared/ipc'
import type { AgentEventMessage } from '@shared/agent'

const entries: VaultEntry[] = [
  { path: '/v/a.md', relPath: 'a.md', folder: '', title: 'Plan A', status: 'todo' },
  { path: '/v/b.md', relPath: 'b.md', folder: '', title: 'Plan B', status: 'todo' }
]
let emit: (message: AgentEventMessage) => void

function installApi(overrides: Partial<PlanfoldApi> = {}): PlanfoldApi {
  const api: PlanfoldApi = {
    getVault: vi.fn().mockResolvedValue('/v'),
    pickVault: vi.fn().mockResolvedValue('/v'),
    listPlans: vi.fn().mockResolvedValue(entries),
    listFolders: vi.fn().mockResolvedValue([]),
    readPlan: vi
      .fn()
      .mockImplementation((p: string) =>
        Promise.resolve(
          p === '/v/a.md' ? '---\nstatus: todo\n---\n\n# Plan A\n\nbody A' : '# Plan B'
        )
      ),
    writePlan: vi.fn().mockResolvedValue(undefined),
    startGeneration: vi.fn().mockResolvedValue('run-1'),
    cancelGeneration: vi.fn().mockResolvedValue(undefined),
    onAgentEvent: (cb) => {
      emit = cb
      return () => {}
    },
    savePlan: vi.fn().mockResolvedValue('/v/x.md'),
    pickDirectory: vi.fn().mockResolvedValue(null),
    createPlan: vi.fn().mockResolvedValue('/v/migrate-auth.md'),
    movePlan: vi.fn().mockResolvedValue('/v/p.md'),
    renamePlan: vi.fn().mockResolvedValue('/v/p.md'),
    deletePlan: vi.fn().mockResolvedValue(undefined),
    createFolder: vi.fn().mockResolvedValue(undefined),
    renameFolder: vi.fn().mockResolvedValue(undefined),
    deleteFolder: vi.fn().mockResolvedValue(undefined),
    ...overrides
  }
  ;(window as unknown as { planfold: PlanfoldApi }).planfold = api
  return api
}

beforeEach(() => {
  localStorage.clear()
  installApi()
})

describe('App', () => {
  it('creates a plan at start, streams, and saves to the created path', async () => {
    const api = installApi()
    render(<App />)
    fireEvent.change(await screen.findByPlaceholderText(/Describe the task/), {
      target: { value: 'migrate auth' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    await waitFor(() => expect(api.createPlan).toHaveBeenCalledWith('migrate auth'))
    act(() => emit({ runId: 'run-1', event: { type: 'text', text: '# Migrate auth\n' } }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Migrate auth' })
    ).toBeInTheDocument()
    act(() => emit({ runId: 'run-1', event: { type: 'done', ok: true } }))
    await waitFor(() =>
      expect(api.writePlan).toHaveBeenCalledWith('/v/migrate-auth.md', '# Migrate auth\n')
    )
  })

  it('revises without blanking — keeps the current plan visible', async () => {
    const api = installApi()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: /Plan A/ }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Plan A' })).toBeInTheDocument()
    fireEvent.change(screen.getByPlaceholderText(/Ask AI to change/), {
      target: { value: 'shorten it' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(api.startGeneration).toHaveBeenCalled())
    const req = (api.startGeneration as ReturnType<typeof vi.fn>).mock.calls[0][0]
    expect(req).toMatchObject({ mode: 'revise', task: 'shorten it' })
    // no content streamed yet → existing plan still on screen (no blank)
    expect(screen.getByRole('heading', { level: 1, name: 'Plan A' })).toBeInTheDocument()
  })

  it('navigating to another plan during generation does not cancel it', async () => {
    const api = installApi()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: /Plan A/ }))
    fireEvent.change(await screen.findByPlaceholderText(/Ask AI to change/), {
      target: { value: 'tweak' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(api.startGeneration).toHaveBeenCalled())
    fireEvent.click(screen.getByRole('button', { name: /Plan B/ }))
    expect(api.cancelGeneration).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 3: Append layout + tree + resizer styles to `src/renderer/src/theme/global.css`**

```css
/* stage holds a scroll area + a pinned composer */
.stage {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.stage-scroll {
  flex: 1;
  overflow: auto;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.welcome {
  margin: auto;
  color: var(--ink-soft);
  font-size: 14px;
}

/* rail resizer */
.rail-resizer {
  width: 7px;
  flex: 0 0 auto;
  cursor: col-resize;
  position: relative;
}
.rail-resizer::after {
  content: '';
  position: absolute;
  left: 3px;
  top: 0;
  bottom: 0;
  width: 1px;
  background: var(--line);
  transition: background 0.12s;
}
.rail-resizer:hover::after {
  background: var(--accent);
}

/* tree breathing room + collapse */
.tree {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 0;
}
.folder-group {
  margin-top: 12px;
}
.folder-toggle {
  display: flex;
  align-items: center;
  gap: 7px;
  flex: 1;
  min-width: 0;
  background: none;
  border: none;
  cursor: pointer;
  padding: 0;
  font: inherit;
  color: var(--ink);
}
.chev {
  font-size: 10px;
  color: var(--ink-soft);
  transition: transform 0.12s;
}
.chev.closed {
  transform: rotate(-90deg);
}
.folder-count {
  font-family: var(--mono);
  font-size: 10.5px;
  color: #a8a299;
  padding-right: 4px;
}
.trow {
  padding: 7px 8px;
}
.children {
  margin-left: 16px;
  border-left: 1px solid var(--line);
  padding-left: 6px;
  margin-top: 2px;
}

/* right-click context menu (fixed at cursor) */
.ctxmenu {
  position: fixed;
  z-index: 40;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 10px;
  box-shadow: 0 14px 36px rgba(30, 27, 23, 0.18);
  padding: 5px;
  min-width: 160px;
  display: flex;
  flex-direction: column;
  animation: pop 0.12s ease-out;
}
.ctxmenu button {
  all: unset;
  cursor: pointer;
  font-size: 12.5px;
  padding: 6px 10px;
  border-radius: 7px;
  color: var(--ink);
}
.ctxmenu button:hover {
  background: #f1eee8;
}

/* inline editing: identical to .prose, only a faint hover + no focus outline */
.editable-inline {
  border-radius: 6px;
}
.editable-inline:hover {
  background: rgba(124, 140, 255, 0.05);
}
.editable-inline:focus,
.editable-inline:focus-visible {
  outline: none;
}
```

- [ ] **Step 4: Delete the replaced components**

```bash
git rm src/renderer/src/components/NewPlanComposer.tsx src/renderer/src/components/NewPlanComposer.test.tsx \
       src/renderer/src/components/PlanChatBox.tsx src/renderer/src/components/PlanChatBox.test.tsx
```

- [ ] **Step 5: Full suite + typecheck**

Run: `npm test && npm run typecheck`
Expected: all suites PASS; no type errors. (If any stale import of the deleted components remains, remove it.)

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat(app): unified composer, background generation, resizable rail, folder ops"
```

---

## Task 9: Manual verification

**Files:** none. Requires the `claude` CLI installed/authenticated.

- [ ] **Step 1: Launch** — `npm run dev`; select `examples/vault`.

- [ ] **Step 2: Unified composer** — Confirm a single composer is pinned **full-width at the bottom** in both states: with no plan selected it says "Describe the task to plan…" / **Generate**; with a plan open it says "Ask AI to change this plan…" / **Send**. The **Model**, **think:**, and **+ Context** controls are _inside_ the field; each opens an inline popover. The field is **not resizable** and auto-grows.

- [ ] **Step 3: Generation in background** — Start a new plan; while it streams, click another plan in the tree. Confirm the run is **not** cancelled (it keeps going; the draft keeps its `doing` state in the tree) and clicking back shows the live stream; on completion it saves to its own file.

- [ ] **Step 4: Revise keeps the document** — Open a plan, ask for a change. Confirm the document **stays visible** (no blank/loading wipe) with the inline activity line, then transitions to the streamed new version, and saves back to the same file.

- [ ] **Step 5: Inline editing** — Click into a paragraph and edit directly; confirm there is **no textarea** and **no style change** — you type in place. Click away; confirm the file updated.

- [ ] **Step 6: Tree** — Confirm visible whitespace and **collapsible** folders (chevron). **Right-click** a plan (Rename / Move to / Delete) and a folder (Rename folder / Delete folder). Create a **New folder** and confirm it **appears even while empty**, and you can move a plan into it (menu and drag-and-drop).

- [ ] **Step 7: Resizable side panel** — Drag the divider between the tree and the document; confirm the rail resizes (clamped) and the width **persists** after restart.

- [ ] **Step 8: Logs** — Trigger a generation and confirm agent activity is logged to the terminal (`[agent] spawn …`, `[agent] event …`, `[agent] close …`) and to `planfold-agent.log` in the Electron `logs` directory — even for steps the UI does not surface.

- [ ] **Step 9: Commit any reconciliation** (only if needed)

```bash
git add -A
git commit -m "chore: post-verification fixes"
```

---

## Self-Review

**Coverage of the requested improvements:**

1. frontend-design used for UI → design-language note + refined composer/tree/menus throughout. ✓
2. "Ask AI to change" field full-width, attached to bottom → unified `Composer` pinned full-width (Tasks 4, 8). ✓
3. Composer same for create & edit, with model/thinking/context **inside the field** → `Composer` with inline pill controls + popovers (Task 4). ✓
4. Composer fixed at bottom, full width, both modes → `.composer-bar` sticky full width, mode by `selectedPath` (Tasks 4, 8). ✓
5. No double-click textarea; edit inline without style change → `ProseEditable` contentEditable + turndown, identical styling (Task 5). ✓
6. Composer not resizable → `resize:none` + auto-grow (Task 4). ✓
7. Right-click options on folders/plans → `onContextMenu` → `ctxmenu` for both (Task 6). ✓
8. Sidepanel draggable to resize → `rail-resizer` + persisted `railWidth` (Task 8). ✓
9. Whitespace + folder collapsing in tree → spacing + chevron collapse, persisted (Task 6, CSS Task 8). ✓
10. New folder works → root cause fixed via `listFolders` (incl. empty) surfaced to the tree (Tasks 1, 2, 6, 8). ✓
11. Asking for changes + tabbing away no longer loses state → background generation owned by `generatingPath`; navigation does not cancel (Task 8). ✓
12. Revise keeps the plan visible and shows changes live (loader as when content present) → `fallback` in `StreamingPlanView` (Task 7, 8). ✓
13. Logs on AI triggers → `log.ts` + runner logging + file logger from main (Task 3). ✓

**Placeholder scan:** No TBD/TODO; complete code in every step; CLI/library specifics are concrete (`turndown`, the verified flags from Plan 3/4). ✓

**Type consistency:** `ComposerConfig` is defined once in `Composer.tsx` and consumed by `App.submitComposer` (Tasks 4, 8). New `PlanfoldApi` methods (`listFolders`/`renameFolder`/`deleteFolder`) are declared (Task 2), implemented in main + preload (Task 2), and called in App (Task 8). `VaultTree` props gain `folders` (all folders) + `onRenameFolder`/`onDeleteFolder`, matched between component (Task 6) and App (Task 8). `StreamingPlanView` gains `fallback?` (Task 7) passed by App (Task 8). The deleted `NewPlanComposer`/`PlanChatBox`/`EditableProse` have no remaining importers after Tasks 5 and 8. ✓

**Risks / follow-ups (noted, not blocking):**

- **contentEditable ↔ markdown round-trip** (turndown) is the riskiest piece: complex blocks (nested lists, tables, code) may not round-trip perfectly. Prototype on a real plan during Task 5; if fidelity is poor for a block type, fall back to read-only for that block. The reading typography is preserved either way.
- One generation at a time: while a run is active the composer is `busy` (disabled). Concurrent runs are out of scope.
- Tree is one folder level deep (nested folders collapse to their top-level), unchanged from prior plans.
