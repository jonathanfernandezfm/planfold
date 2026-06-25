# Planfold — Config, Editing, Activity & Organize (M3) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Polish the planning loop: configurable generation (model / thinking effort / multiple context folders), per-paragraph editing plus a bottom chat box that revises the whole plan via the agent, plan organization (rename / move / delete / new folder via an actions menu _and_ drag-and-drop), drafts that appear in the tree the moment generation starts, a cleaner root (no `(root)` label), and a redesigned full-width inline "what the agent is doing" line that expands to show thinking and the full action log.

**Architecture:** Leaf pieces first, each TDD-tested in isolation (shared types → plan-format mutation → agent mapper → runner → vault ops → IPC → main → preload → hook → components), then one App integration task that wires them and one manual-verification task. Streaming reuses the existing controlled `PlanDocument` (append to `raw`, re-parse). Revision is the same agent pipeline in `mode: 'revise'` with the current plan in the prompt. Drafts are created as a real `.md` stub at generation start so they appear in the tree and are movable while streaming.

**Tech Stack:** Electron `child_process.spawn` + `claude` CLI (`--model`, `--effort`, `--add-dir`), React + Vitest + @testing-library/react, existing `@shared/plan-format` and `@shared/agent`.

**Depends on Plans 1–3 (implemented).** Plans against the current code: `map.ts` maps tool activity from `obj.type === 'assistant'`; `runner.ts` uses inline `--append-system-prompt` with `RunnerDeps.contractContent`; `GenerateRequest` currently has `task` + `contextDir` (this plan replaces `contextDir` with `contextDirs`). `vault.ts` already has `assertInsideVault`, `uniquePlanPath`, `slugify`, `fileExists`.

---

## File map

```
src/shared/agent.ts            MODIFY  Effort, GenerationMode, GenerateRequest{model,effort,contextDirs,mode,currentPlan}, AgentEvent +thinking
src/shared/ipc.ts              MODIFY  pickDirectory, createPlan, movePlan, renamePlan, deletePlan, createFolder + channels
src/shared/plan-format/mutations.ts   MODIFY  withProseEdit  (+ barrel export)
src/main/agent/map.ts          MODIFY  thinking_delta -> thinking event
src/main/agent/runner.ts       MODIFY  model/effort/--add-dir flags; revise contract + currentPlan prompt
src/main/vault.ts              MODIFY  createPlan, movePlan, renamePlan, deletePlan, createFolder
src/main/index.ts              MODIFY  register new IPC handlers
src/preload/index.ts           MODIFY  expose new methods
src/renderer/src/streaming/useGeneration.ts   MODIFY  thinking state
src/renderer/src/components/NewPlanComposer.tsx   MODIFY  model/effort/folders + defaults
src/renderer/src/components/InlineActivity.tsx    NEW     full-width, expandable (thinking + actions)
src/renderer/src/components/LiveActivityCard.tsx  DELETE  (replaced by InlineActivity)
src/renderer/src/components/PlanChatBox.tsx       NEW     bottom revise input
src/renderer/src/components/blocks/EditableProse.tsx  NEW per-paragraph editing
src/renderer/src/components/PlanDocument.tsx      MODIFY  editable prose + withProseEdit
src/renderer/src/components/VaultTree.tsx         MODIFY  no (root) label, actions menu, drag-and-drop
src/renderer/src/components/StreamingPlanView.tsx MODIFY  InlineActivity inline + thinking + editable=false
src/renderer/src/App.tsx       MODIFY  config, draft-at-start, revise, organize wiring
src/renderer/src/theme/global.css   MODIFY  new styles
```

---

## Task 1: Shared types

**Files:** Modify `src/shared/agent.ts`

- [ ] **Step 1: Replace `src/shared/agent.ts`**

```ts
export type ActivityKind = 'read' | 'grep' | 'glob' | 'bash' | 'edit' | 'skill' | 'tool'

export interface Activity {
  tool: string
  kind: ActivityKind
  detail: string
}

export type AgentEvent =
  | { type: 'text'; text: string }
  | { type: 'thinking'; text: string }
  | { type: 'activity'; activity: Activity }
  | { type: 'done'; ok: boolean }
  | { type: 'error'; message: string }

export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max'

export type GenerationMode = 'create' | 'revise'

export interface GenerateRequest {
  task: string
  mode?: GenerationMode
  currentPlan?: string
  model?: string
  effort?: Effort
  contextDirs?: string[]
}

export interface AgentEventMessage {
  runId: string
  event: AgentEvent
}
```

- [ ] **Step 2: Typecheck** — Run: `npm run typecheck` — Expected: errors only in files that still reference `GenerateRequest.contextDir` (runner, App). Those are fixed in later tasks; the type file itself compiles.

- [ ] **Step 3: Commit**

```bash
git add src/shared/agent.ts
git commit -m "feat(shared): add thinking event + model/effort/contextDirs/revise to GenerateRequest"
```

---

## Task 2: plan-format `withProseEdit`

**Files:** Modify `src/shared/plan-format/mutations.ts`, `src/shared/plan-format/mutations.test.ts`, `src/shared/plan-format/index.ts`

- [ ] **Step 1: Add the failing test to `mutations.test.ts`**

```ts
import { withProseEdit } from './mutations'

describe('withProseEdit', () => {
  it('replaces a prose block markdown without mutating the input', () => {
    const doc = {
      meta: { status: 'todo' },
      blocks: [{ kind: 'prose', markdown: '# Old' } as const]
    }
    const next = withProseEdit(doc, 0, '# New\n\nbody')
    expect(next.blocks[0]).toEqual({ kind: 'prose', markdown: '# New\n\nbody' })
    expect(doc.blocks[0]).toEqual({ kind: 'prose', markdown: '# Old' })
  })

  it('ignores a non-prose target index', () => {
    const doc = {
      meta: { status: 'todo' },
      blocks: [{ kind: 'tasks', items: [{ label: 'a', status: 'todo' }] } as const]
    }
    expect(withProseEdit(doc, 0, 'x').blocks[0]).toEqual(doc.blocks[0])
  })
})
```

- [ ] **Step 2: Run** — `npx vitest run src/shared/plan-format/mutations.test.ts` — Expected: FAIL (`withProseEdit` not exported).

- [ ] **Step 3: Append to `mutations.ts`**

```ts
export function withProseEdit(doc: PlanDoc, blockIndex: number, markdown: string): PlanDoc {
  const blocks = doc.blocks.map((block, i) =>
    i === blockIndex && block.kind === 'prose' ? { ...block, markdown } : block
  )
  return { ...doc, blocks }
}
```

- [ ] **Step 4: Export it from the barrel `src/shared/plan-format/index.ts`** — change the mutations export line to:

```ts
export { withForkSelection, withTaskStatus, withStatus, withProseEdit } from './mutations'
```

- [ ] **Step 5: Run** — `npx vitest run src/shared/plan-format/mutations.test.ts` — Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/shared/plan-format/mutations.ts src/shared/plan-format/mutations.test.ts src/shared/plan-format/index.ts
git commit -m "feat(plan-format): add withProseEdit"
```

---

## Task 3: Map thinking deltas

**Files:** Modify `src/main/agent/map.ts`, `src/main/agent/map.test.ts`

- [ ] **Step 1: Add the failing test to `map.test.ts`**

```ts
describe('mapClaudeEvent thinking', () => {
  it('maps a thinking_delta to a thinking event', () => {
    const line = {
      type: 'stream_event',
      event: {
        type: 'content_block_delta',
        index: 0,
        delta: { type: 'thinking_delta', thinking: 'considering…' }
      }
    }
    expect(mapClaudeEvent(line)).toEqual([{ type: 'thinking', text: 'considering…' }])
  })
})
```

- [ ] **Step 2: Run** — `npx vitest run src/main/agent/map.test.ts` — Expected: FAIL (returns `[]`).

- [ ] **Step 3: Extend the `content_block_delta` branch in `map.ts`** — replace that branch body with:

```ts
if (obj.type === 'stream_event' && obj.event?.type === 'content_block_delta') {
  const delta = obj.event.delta
  if (delta?.type === 'text_delta' && typeof delta.text === 'string') {
    return [{ type: 'text', text: delta.text }]
  }
  if (delta?.type === 'thinking_delta' && typeof delta.thinking === 'string') {
    return [{ type: 'thinking', text: delta.thinking }]
  }
  return []
}
```

- [ ] **Step 4: Run** — `npx vitest run src/main/agent/map.test.ts` — Expected: PASS (existing text/activity tests still green).

- [ ] **Step 5: Commit**

```bash
git add src/main/agent/map.ts src/main/agent/map.test.ts
git commit -m "feat(agent): map thinking_delta to thinking events"
```

---

## Task 4: Runner — model/effort/dirs + revise

**Files:** Modify `src/main/agent/runner.ts`, `src/main/agent/runner.test.ts`

- [ ] **Step 1: Replace `src/main/agent/runner.ts`**

```ts
import { spawn as nodeSpawn } from 'child_process'
import type { AgentEvent, GenerateRequest } from '../../shared/agent'
import { createLineBuffer } from './line-buffer'
import { mapClaudeEvent } from './map'

const FORMAT_SPEC = `Planfold plan format:
- YAML frontmatter beginning with --- and a status: field.
- A single "# Title" heading.
- Markdown prose for explanation.
- Fork blocks for decisions:
:::fork{q="Question?"}
- option(id=a) First — tradeoff
- option(id=b, selected) Recommended — tradeoff
why: one sentence
:::
- Diagram blocks:
:::diagram{kind=flow}
A -> B* -> C
:::
- Task lists using [ ] todo, [/] doing, [x] done.`

const CREATE_CONTRACT = `You are Planfold's planning agent. Produce an implementation/feature plan for a developer.
Output ONLY the plan document — no preamble, no sign-off, no surrounding code fence.
${FORMAT_SPEC}
You may use Read, Grep, and Glob to inspect the working directory for context. Do not edit files.`

const REVISE_CONTRACT = `You are Planfold's plan editor. You receive an instruction followed by the current plan.
Apply the instruction and output the FULL updated plan, preserving parts not affected by the instruction.
Output ONLY the plan document — no preamble, no surrounding code fence.
${FORMAT_SPEC}
You may use Read, Grep, and Glob for context. Do not edit files.`

export interface AgentHandle {
  cancel(): void
}

export interface RunnerDeps {
  spawn?: typeof nodeSpawn
  contractContent?: string
}

function buildPrompt(req: GenerateRequest): string {
  if (req.mode === 'revise' && req.currentPlan) {
    return `${req.task}\n\n--- CURRENT PLAN (revise this; output the full updated plan) ---\n${req.currentPlan}`
  }
  return req.task
}

function buildArgs(req: GenerateRequest, contract: string): string[] {
  const args = [
    '-p',
    buildPrompt(req),
    '--output-format',
    'stream-json',
    '--verbose',
    '--include-partial-messages',
    '--permission-mode',
    'dontAsk',
    '--allowedTools',
    'Read,Grep,Glob',
    '--append-system-prompt',
    contract
  ]
  if (req.model) args.push('--model', req.model)
  if (req.effort) args.push('--effort', req.effort)
  const dirs = req.contextDirs ?? []
  for (let i = 1; i < dirs.length; i++) args.push('--add-dir', dirs[i])
  return args
}

export function runAgent(
  req: GenerateRequest,
  onEvent: (event: AgentEvent) => void,
  deps: RunnerDeps = {}
): AgentHandle {
  const spawn = deps.spawn ?? nodeSpawn
  const contract =
    deps.contractContent ?? (req.mode === 'revise' ? REVISE_CONTRACT : CREATE_CONTRACT)
  const dirs = req.contextDirs ?? []
  const child = spawn('claude', buildArgs(req, contract), { cwd: dirs[0] ?? process.cwd() })

  const buffer = createLineBuffer()
  let settled = false
  let stderrBuf = ''

  const settle = (event: AgentEvent): void => {
    if (settled) return
    settled = true
    onEvent(event)
  }
  const handleLines = (lines: string[]): void => {
    for (const line of lines) {
      let json: unknown
      try {
        json = JSON.parse(line)
      } catch {
        continue
      }
      for (const event of mapClaudeEvent(json)) onEvent(event)
    }
  }

  child.stdout?.setEncoding('utf8')
  child.stdout?.on('data', (chunk: string) => handleLines(buffer.push(chunk)))
  child.stderr?.setEncoding('utf8')
  child.stderr?.on('data', (chunk: string) => {
    stderrBuf += chunk
  })
  child.on('close', (code: number | null) => {
    handleLines(buffer.flush())
    if (code === 0) settle({ type: 'done', ok: true })
    else
      settle({
        type: 'error',
        message: stderrBuf.trim() ? `Exit ${code}: ${stderrBuf.trim()}` : `Exit ${code}`
      })
  })
  child.on('error', (err: Error) => settle({ type: 'error', message: err.message }))

  return {
    cancel: () => {
      settled = true
      child.kill()
    }
  }
}
```

- [ ] **Step 2: Update the flags test in `src/main/agent/runner.test.ts`** — replace the existing "passes the expected claude flags and cwd" test with these two (they use `contextDirs` and cover the new flags):

```ts
it('passes base flags and uses the first context dir as cwd', () => {
  const child = fakeChild()
  const spawn = vi.fn().mockReturnValue(child)
  runAgent({ task: 'T', contextDirs: ['/repo'] }, () => {}, {
    spawn: spawn as never,
    contractContent: 'C'
  })
  const [cmd, args, opts] = spawn.mock.calls[0]
  expect(cmd).toBe('claude')
  expect(args.slice(0, 12)).toEqual([
    '-p',
    'T',
    '--output-format',
    'stream-json',
    '--verbose',
    '--include-partial-messages',
    '--permission-mode',
    'dontAsk',
    '--allowedTools',
    'Read,Grep,Glob',
    '--append-system-prompt',
    'C'
  ])
  expect(opts).toEqual({ cwd: '/repo' })
})

it('adds --model, --effort, and --add-dir for extra dirs', () => {
  const child = fakeChild()
  const spawn = vi.fn().mockReturnValue(child)
  runAgent(
    { task: 'T', model: 'claude-opus-4-8', effort: 'high', contextDirs: ['/a', '/b', '/c'] },
    () => {},
    { spawn: spawn as never, contractContent: 'C' }
  )
  const args = spawn.mock.calls[0][1] as string[]
  expect(args).toContain('--model')
  expect(args[args.indexOf('--model') + 1]).toBe('claude-opus-4-8')
  expect(args[args.indexOf('--effort') + 1]).toBe('high')
  expect(args.filter((a) => a === '--add-dir')).toHaveLength(2)
  expect(args).toContain('/b')
  expect(args).toContain('/c')
  expect(spawn.mock.calls[0][2]).toEqual({ cwd: '/a' })
})

it('in revise mode includes the current plan in the prompt', () => {
  const child = fakeChild()
  const spawn = vi.fn().mockReturnValue(child)
  runAgent({ task: 'make it shorter', mode: 'revise', currentPlan: '# Existing' }, () => {}, {
    spawn: spawn as never,
    contractContent: 'C'
  })
  const args = spawn.mock.calls[0][1] as string[]
  const prompt = args[args.indexOf('-p') + 1]
  expect(prompt).toContain('make it shorter')
  expect(prompt).toContain('# Existing')
})
```

- [ ] **Step 3: Run** — `npx vitest run src/main/agent/runner.test.ts` — Expected: PASS (the existing stream/close/error tests are unchanged and still pass).

- [ ] **Step 4: Commit**

```bash
git add src/main/agent/runner.ts src/main/agent/runner.test.ts
git commit -m "feat(agent): model/effort/multi-dir flags + revise mode"
```

---

## Task 5: Vault organize operations

**Files:** Modify `src/main/vault.ts`, `src/main/vault.test.ts`

- [ ] **Step 1: Add the failing tests to `vault.test.ts`** (reuse the existing temp-dir `dir` setup; add imports as needed)

```ts
import { mkdirSync, existsSync, readFileSync } from 'fs'
import { createPlan, movePlan, renamePlan, deletePlan, createFolder } from './vault'

describe('createPlan', () => {
  it('creates a stub with frontmatter + H1 and returns its path', async () => {
    const p = await createPlan(dir, 'My Draft')
    expect(p).toBe(join(dir, 'my-draft.md'))
    expect(readFileSync(p, 'utf8')).toBe('---\nstatus: doing\n---\n\n# My Draft\n')
  })
})

describe('movePlan', () => {
  it('moves a plan into a folder, creating it', async () => {
    const src = await createPlan(dir, 'Plan A')
    const moved = await movePlan(dir, src, 'Portal')
    expect(moved).toBe(join(dir, 'Portal', 'plan-a.md'))
    expect(existsSync(src)).toBe(false)
    expect(existsSync(moved)).toBe(true)
  })

  it('moves a plan back to root', async () => {
    mkdirSync(join(dir, 'X'))
    const src = await createPlan(join(dir, 'X'), 'Inside')
    const moved = await movePlan(dir, src, '')
    expect(moved).toBe(join(dir, 'inside.md'))
  })
})

describe('renamePlan', () => {
  it('rewrites the H1 and renames the file', async () => {
    const src = await createPlan(dir, 'Old Title')
    const renamed = await renamePlan(dir, src, 'New Title')
    expect(renamed).toBe(join(dir, 'new-title.md'))
    expect(existsSync(src)).toBe(false)
    expect(readFileSync(renamed, 'utf8')).toContain('# New Title')
  })
})

describe('deletePlan', () => {
  it('removes the file', async () => {
    const src = await createPlan(dir, 'Gone')
    await deletePlan(dir, src)
    expect(existsSync(src)).toBe(false)
  })
})

describe('createFolder', () => {
  it('creates a folder under the vault', async () => {
    await createFolder(dir, 'Ideas')
    expect(existsSync(join(dir, 'Ideas'))).toBe(true)
  })
})
```

- [ ] **Step 2: Run** — `npx vitest run src/main/vault.test.ts` — Expected: FAIL (new functions not exported).

- [ ] **Step 3: Edit `src/main/vault.ts`** — extend the `path` import and append the functions.

Change the path import line to:

```ts
import { basename, dirname, extname, join, relative, resolve, sep } from 'path'
```

Append at the end of the file:

```ts
async function ensureUnique(path: string): Promise<string> {
  if (!(await fileExists(path))) return path
  const ext = extname(path)
  const stem = path.slice(0, path.length - ext.length)
  let n = 2
  let candidate = `${stem}-${n}${ext}`
  // eslint-disable-next-line no-await-in-loop
  while (await fileExists(candidate)) {
    n++
    candidate = `${stem}-${n}${ext}`
  }
  return candidate
}

function setH1(raw: string, title: string): string {
  if (/^#\s+.+$/m.test(raw)) return raw.replace(/^#\s+.+$/m, `# ${title}`)
  const fm = /^---\n[\s\S]*?\n---\n/.exec(raw)
  if (fm) return `${raw.slice(0, fm[0].length)}\n# ${title}\n\n${raw.slice(fm[0].length)}`
  return `# ${title}\n\n${raw}`
}

export async function createPlan(vaultDir: string, title: string): Promise<string> {
  const path = await uniquePlanPath(vaultDir, title)
  await writePlan(path, `---\nstatus: doing\n---\n\n# ${title}\n`)
  return path
}

export async function movePlan(
  vaultDir: string,
  filePath: string,
  folder: string
): Promise<string> {
  assertInsideVault(vaultDir, filePath)
  const destDir = folder ? join(vaultDir, folder) : vaultDir
  assertInsideVault(vaultDir, destDir)
  await fs.mkdir(destDir, { recursive: true })
  let dest = join(destDir, basename(filePath))
  if (resolve(dest) === resolve(filePath)) return filePath
  dest = await ensureUnique(dest)
  await fs.rename(filePath, dest)
  return dest
}

export async function renamePlan(
  vaultDir: string,
  filePath: string,
  title: string
): Promise<string> {
  assertInsideVault(vaultDir, filePath)
  const raw = await fs.readFile(filePath, 'utf8')
  const updated = setH1(raw, title)
  let dest = join(dirname(filePath), `${slugify(title)}.md`)
  if (resolve(dest) !== resolve(filePath)) dest = await ensureUnique(dest)
  await fs.writeFile(dest, updated, 'utf8')
  if (resolve(dest) !== resolve(filePath)) await fs.rm(filePath)
  return dest
}

export async function deletePlan(vaultDir: string, filePath: string): Promise<void> {
  assertInsideVault(vaultDir, filePath)
  await fs.rm(filePath)
}

export async function createFolder(vaultDir: string, folder: string): Promise<void> {
  const dir = join(vaultDir, folder)
  assertInsideVault(vaultDir, dir)
  await fs.mkdir(dir, { recursive: true })
}
```

- [ ] **Step 4: Run** — `npx vitest run src/main/vault.test.ts` — Expected: PASS (existing tests included).

- [ ] **Step 5: Commit**

```bash
git add src/main/vault.ts src/main/vault.test.ts
git commit -m "feat(vault): createPlan, movePlan, renamePlan, deletePlan, createFolder"
```

---

## Task 6: IPC contract additions

**Files:** Modify `src/shared/ipc.ts`

- [ ] **Step 1: Add methods to the `PlanfoldApi` interface** (after `savePlan`):

```ts
  pickDirectory(): Promise<string | null>
  createPlan(title: string): Promise<string>
  movePlan(path: string, folder: string): Promise<string>
  renamePlan(path: string, title: string): Promise<string>
  deletePlan(path: string): Promise<void>
  createFolder(folder: string): Promise<void>
```

- [ ] **Step 2: Add channels to the `IPC` object** (after `savePlan`):

```ts
  pickDirectory: 'dialog:pickDirectory',
  createPlan: 'vault:createPlan',
  movePlan: 'vault:movePlan',
  renamePlan: 'vault:renamePlan',
  deletePlan: 'vault:deletePlan',
  createFolder: 'vault:createFolder'
```

- [ ] **Step 3: Typecheck** — Run: `npm run typecheck` — Expected: errors only in `preload/index.ts` (doesn't yet implement the new methods) and any file using `contextDir`. Fixed in later tasks.

- [ ] **Step 4: Commit**

```bash
git add src/shared/ipc.ts
git commit -m "feat(ipc): add pickDirectory + plan organize contracts"
```

---

## Task 7: Main process handlers

**Files:** Modify `src/main/index.ts`

- [ ] **Step 1: Update the `./vault` import** to include the new functions:

```ts
import {
  listPlans,
  readPlan,
  writePlan,
  assertInsideVault,
  uniquePlanPath,
  createPlan,
  movePlan,
  renamePlan,
  deletePlan,
  createFolder
} from './vault'
```

- [ ] **Step 2: Add these handlers inside `registerIpc()`** (after the `savePlan` handler):

```ts
ipcMain.handle(IPC.pickDirectory, async () => {
  if (!mainWindow) return null
  const result = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory'] })
  return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0]
})

const requireVault = async (): Promise<string> => {
  const dir = await readVaultDir(configPath())
  if (!dir) throw new Error('No vault selected')
  return dir
}

ipcMain.handle(IPC.createPlan, async (_event, title: string) =>
  createPlan(await requireVault(), title)
)
ipcMain.handle(IPC.movePlan, async (_event, path: string, folder: string) =>
  movePlan(await requireVault(), path, folder)
)
ipcMain.handle(IPC.renamePlan, async (_event, path: string, title: string) =>
  renamePlan(await requireVault(), path, title)
)
ipcMain.handle(IPC.deletePlan, async (_event, path: string) =>
  deletePlan(await requireVault(), path)
)
ipcMain.handle(IPC.createFolder, async (_event, folder: string) =>
  createFolder(await requireVault(), folder)
)
```

- [ ] **Step 3: Typecheck** — Run: `npm run typecheck` — Expected: no errors in `main/`.

- [ ] **Step 4: Commit**

```bash
git add src/main/index.ts
git commit -m "feat(main): wire pickDirectory + organize IPC handlers"
```

---

## Task 8: Preload bridge additions

**Files:** Modify `src/preload/index.ts`

- [ ] **Step 1: Add these entries to the `api` object** (after `savePlan`):

```ts
  pickDirectory: () => ipcRenderer.invoke(IPC.pickDirectory),
  createPlan: (title) => ipcRenderer.invoke(IPC.createPlan, title),
  movePlan: (path, folder) => ipcRenderer.invoke(IPC.movePlan, path, folder),
  renamePlan: (path, title) => ipcRenderer.invoke(IPC.renamePlan, path, title),
  deletePlan: (path) => ipcRenderer.invoke(IPC.deletePlan, path),
  createFolder: (folder) => ipcRenderer.invoke(IPC.createFolder, folder),
```

- [ ] **Step 2: Typecheck** — Run: `npm run typecheck` — Expected: no errors (preload now satisfies the full `PlanfoldApi`).

- [ ] **Step 3: Commit**

```bash
git add src/preload/index.ts
git commit -m "feat(preload): expose pickDirectory + organize methods"
```

---

## Task 9: `useGeneration` — thinking state

**Files:** Modify `src/renderer/src/streaming/useGeneration.ts`, `src/renderer/src/streaming/useGeneration.test.ts`

- [ ] **Step 1: Add a failing assertion to `useGeneration.test.ts`** — inside the existing "accumulates text and activities" test, after the activity emit, add:

```ts
act(() => emit({ runId: 'run-1', event: { type: 'thinking', text: 'hmm ' } }))
act(() => emit({ runId: 'run-1', event: { type: 'thinking', text: 'ok' } }))
expect(result.current.thinking).toBe('hmm ok')
```

- [ ] **Step 2: Run** — `npx vitest run src/renderer/src/streaming/useGeneration.test.ts` — Expected: FAIL (`thinking` undefined).

- [ ] **Step 3: Edit `useGeneration.ts`** — add `thinking` to the interface, state, apply, reset, and return.

Add to `GenerationState`:

```ts
thinking: string
```

Add state (next to the others):

```ts
const [thinking, setThinking] = useState('')
```

In `apply`, add a branch (before `activity`):

```ts
if (event.type === 'thinking') setThinking((t) => t + event.text)
```

In `start`, reset it (alongside `setRaw('')`):

```ts
setThinking('')
```

In `cancel`, reset it (alongside `setRaw('')`):

```ts
setThinking('')
```

Add `thinking` to the returned object:

```ts
return { raw, thinking, activities, status, start, cancel }
```

- [ ] **Step 4: Run** — `npx vitest run src/renderer/src/streaming/useGeneration.test.ts` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/streaming/useGeneration.ts src/renderer/src/streaming/useGeneration.test.ts
git commit -m "feat(renderer): accumulate thinking in useGeneration"
```

---

## Task 10: New plan composer — model / effort / context folders

**Files:** Replace `src/renderer/src/components/NewPlanComposer.tsx`, `src/renderer/src/components/NewPlanComposer.test.tsx`

- [ ] **Step 1: Replace `NewPlanComposer.tsx`**

```tsx
import { useEffect, useState } from 'react'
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

interface Defaults {
  model: string
  effort: Effort
  contextDirs: string[]
}
function loadDefaults(): Defaults {
  try {
    const d = JSON.parse(localStorage.getItem(DEFAULTS_KEY) ?? '') as Partial<Defaults>
    return {
      model: d.model ?? 'claude-opus-4-8',
      effort: d.effort ?? 'medium',
      contextDirs: d.contextDirs ?? []
    }
  } catch {
    return { model: 'claude-opus-4-8', effort: 'medium', contextDirs: [] }
  }
}

export function NewPlanComposer({
  onSubmit
}: {
  onSubmit: (config: ComposerConfig) => void
}): JSX.Element {
  const [task, setTask] = useState('')
  const [model, setModel] = useState('claude-opus-4-8')
  const [effort, setEffort] = useState<Effort>('medium')
  const [contextDirs, setContextDirs] = useState<string[]>([])

  useEffect(() => {
    const d = loadDefaults()
    setModel(d.model)
    setEffort(d.effort)
    setContextDirs(d.contextDirs)
  }, [])

  const addDir = async (): Promise<void> => {
    const dir = await window.planfold.pickDirectory()
    if (dir && !contextDirs.includes(dir)) setContextDirs([...contextDirs, dir])
  }
  const removeDir = (dir: string): void => setContextDirs(contextDirs.filter((d) => d !== dir))

  const trimmed = task.trim()
  const submit = (): void => {
    localStorage.setItem(DEFAULTS_KEY, JSON.stringify({ model, effort, contextDirs }))
    onSubmit({ task: trimmed, model, effort, contextDirs })
  }

  return (
    <div className="composer">
      <h2 className="composer-title">New plan</h2>
      <textarea
        className="composer-input"
        placeholder="Describe the task to plan…"
        value={task}
        onChange={(e) => setTask(e.target.value)}
      />
      <div className="composer-row">
        <label className="field">
          <span className="field-label">Model</span>
          <select value={model} onChange={(e) => setModel(e.target.value)}>
            {MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Thinking</span>
          <select value={effort} onChange={(e) => setEffort(e.target.value as Effort)}>
            {EFFORTS.map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="composer-dirs">
        <div className="field-label">Context folders</div>
        {contextDirs.map((d) => (
          <div key={d} className="dir-chip">
            <span className="dir-path">{d}</span>
            <button type="button" aria-label={`Remove ${d}`} onClick={() => removeDir(d)}>
              ×
            </button>
          </div>
        ))}
        <button type="button" className="dir-add" onClick={addDir}>
          + Add folder
        </button>
      </div>
      <button type="button" className="composer-go" disabled={trimmed === ''} onClick={submit}>
        Generate plan
      </button>
    </div>
  )
}
```

- [ ] **Step 2: Replace `NewPlanComposer.test.tsx`**

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { NewPlanComposer } from './NewPlanComposer'
import type { PlanfoldApi } from '@shared/ipc'

beforeEach(() => {
  localStorage.clear()
  ;(window as unknown as { planfold: Partial<PlanfoldApi> }).planfold = {
    pickDirectory: vi.fn().mockResolvedValue('/repo/x')
  }
})

describe('NewPlanComposer', () => {
  it('disables submit until there is a task, then submits config with defaults', () => {
    const onSubmit = vi.fn()
    render(<NewPlanComposer onSubmit={onSubmit} />)
    const go = screen.getByRole('button', { name: 'Generate plan' })
    expect(go).toBeDisabled()
    fireEvent.change(screen.getByPlaceholderText(/Describe the task/), {
      target: { value: '  migrate auth  ' }
    })
    expect(go).toBeEnabled()
    fireEvent.click(go)
    expect(onSubmit).toHaveBeenCalledWith({
      task: 'migrate auth',
      model: 'claude-opus-4-8',
      effort: 'medium',
      contextDirs: []
    })
  })

  it('adds a context folder via the directory picker', async () => {
    const onSubmit = vi.fn()
    render(<NewPlanComposer onSubmit={onSubmit} />)
    fireEvent.click(screen.getByRole('button', { name: '+ Add folder' }))
    expect(await screen.findByText('/repo/x')).toBeInTheDocument()
  })
})
```

- [ ] **Step 3: Run** — `npx vitest run src/renderer/src/components/NewPlanComposer.test.tsx` — Expected: PASS (after FAIL on first run before the component rewrite, per TDD; run once to see red if implementing incrementally).

- [ ] **Step 4: Commit**

```bash
git add src/renderer/src/components/NewPlanComposer.tsx src/renderer/src/components/NewPlanComposer.test.tsx
git commit -m "feat(renderer): composer model/effort/context-folder config"
```

---

## Task 11: InlineActivity (full-width, expandable thinking + actions)

**Files:** Create `src/renderer/src/components/InlineActivity.tsx`, `src/renderer/src/components/InlineActivity.test.tsx`; delete `LiveActivityCard.tsx` + `LiveActivityCard.test.tsx`

- [ ] **Step 1: Write the failing test `InlineActivity.test.tsx`**

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { InlineActivity } from './InlineActivity'
import type { Activity } from '@shared/agent'

const activities: Activity[] = [
  { tool: 'Grep', kind: 'grep', detail: 'getSession(' },
  { tool: 'Read', kind: 'read', detail: 'auth/session.ts' }
]

describe('InlineActivity', () => {
  it('renders nothing with no activity and no thinking', () => {
    const { container } = render(<InlineActivity activities={[]} thinking="" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the latest activity as a single summary line and expands to thinking + actions', () => {
    render(<InlineActivity activities={activities} thinking={'reasoning text'} />)
    expect(screen.getByText(/auth\/session\.ts/)).toBeInTheDocument()
    expect(screen.queryByText('reasoning text')).toBeNull()
    fireEvent.click(screen.getByRole('button', { expanded: false }))
    expect(screen.getByText('reasoning text')).toBeInTheDocument()
    expect(screen.getByText(/getSession\(/)).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run** — `npx vitest run src/renderer/src/components/InlineActivity.test.tsx` — Expected: FAIL (not found).

- [ ] **Step 3: Implement `InlineActivity.tsx`**

```tsx
import { useState } from 'react'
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
    <div className={'inline-activity' + (open ? ' open' : '')}>
      <button type="button" className="ia-line" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="ia-spark">✦</span>
        <span className="ia-summary">{summary}</span>
        <span className="ia-chevron">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="ia-panel">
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
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 4: Run** — `npx vitest run src/renderer/src/components/InlineActivity.test.tsx` — Expected: PASS.

- [ ] **Step 5: Delete the old component**

```bash
git rm src/renderer/src/components/LiveActivityCard.tsx src/renderer/src/components/LiveActivityCard.test.tsx
```

(It is replaced by `InlineActivity`; `StreamingPlanView` is updated in Task 15 to use it.)

- [ ] **Step 6: Commit**

```bash
git add src/renderer/src/components/InlineActivity.tsx src/renderer/src/components/InlineActivity.test.tsx
git commit -m "feat(renderer): inline expandable activity line; drop LiveActivityCard"
```

---

## Task 12: PlanChatBox (bottom revise input)

**Files:** Create `src/renderer/src/components/PlanChatBox.tsx`, `src/renderer/src/components/PlanChatBox.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { PlanChatBox } from './PlanChatBox'

describe('PlanChatBox', () => {
  it('submits the trimmed instruction and clears the input', () => {
    const onSubmit = vi.fn()
    render(<PlanChatBox onSubmit={onSubmit} />)
    const input = screen.getByPlaceholderText(/Ask AI to change/)
    fireEvent.change(input, { target: { value: '  make step 3 detailed  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(onSubmit).toHaveBeenCalledWith('make step 3 detailed')
    expect((input as HTMLTextAreaElement).value).toBe('')
  })

  it('submits on Cmd/Ctrl+Enter', () => {
    const onSubmit = vi.fn()
    render(<PlanChatBox onSubmit={onSubmit} />)
    const input = screen.getByPlaceholderText(/Ask AI to change/)
    fireEvent.change(input, { target: { value: 'shorten it' } })
    fireEvent.keyDown(input, { key: 'Enter', ctrlKey: true })
    expect(onSubmit).toHaveBeenCalledWith('shorten it')
  })
})
```

- [ ] **Step 2: Run** — `npx vitest run src/renderer/src/components/PlanChatBox.test.tsx` — Expected: FAIL (not found).

- [ ] **Step 3: Implement `PlanChatBox.tsx`**

```tsx
import { useState } from 'react'

export function PlanChatBox({
  onSubmit,
  disabled
}: {
  onSubmit: (instruction: string) => void
  disabled?: boolean
}): JSX.Element {
  const [text, setText] = useState('')
  const trimmed = text.trim()

  const submit = (): void => {
    if (!trimmed) return
    onSubmit(trimmed)
    setText('')
  }

  return (
    <div className="chatbox">
      <textarea
        className="chatbox-input"
        placeholder="Ask AI to change this plan…"
        value={text}
        disabled={disabled}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') submit()
        }}
      />
      <button
        type="button"
        className="chatbox-go"
        disabled={disabled || trimmed === ''}
        onClick={submit}
      >
        Send
      </button>
    </div>
  )
}
```

- [ ] **Step 4: Run** — `npx vitest run src/renderer/src/components/PlanChatBox.test.tsx` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/components/PlanChatBox.tsx src/renderer/src/components/PlanChatBox.test.tsx
git commit -m "feat(renderer): add PlanChatBox revise input"
```

---

## Task 13: EditableProse + PlanDocument per-paragraph editing

**Files:** Create `src/renderer/src/components/blocks/EditableProse.tsx`, `EditableProse.test.tsx`; modify `src/renderer/src/components/PlanDocument.tsx`, `PlanDocument.test.tsx`

- [ ] **Step 1: Write the failing test `EditableProse.test.tsx`**

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { EditableProse } from './EditableProse'

describe('EditableProse', () => {
  it('renders prose, edits on double-click, and saves on blur', () => {
    const onEdit = vi.fn()
    render(<EditableProse markdown={'# Title'} onEdit={onEdit} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Title' })).toBeInTheDocument()
    fireEvent.doubleClick(screen.getByRole('heading', { level: 1, name: 'Title' }))
    const editor = screen.getByRole('textbox')
    fireEvent.change(editor, { target: { value: '# Changed' } })
    fireEvent.blur(editor)
    expect(onEdit).toHaveBeenCalledWith('# Changed')
  })

  it('does not call onEdit when cancelled with Escape', () => {
    const onEdit = vi.fn()
    render(<EditableProse markdown={'# Title'} onEdit={onEdit} />)
    fireEvent.doubleClick(screen.getByRole('heading', { level: 1, name: 'Title' }))
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' })
    expect(onEdit).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Run** — `npx vitest run src/renderer/src/components/blocks/EditableProse.test.tsx` — Expected: FAIL (not found).

- [ ] **Step 3: Implement `EditableProse.tsx`**

```tsx
import { useState } from 'react'
import { Prose } from './Prose'

export function EditableProse({
  markdown,
  onEdit
}: {
  markdown: string
  onEdit: (markdown: string) => void
}): JSX.Element {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(markdown)

  if (!editing) {
    return (
      <div
        className="editable-prose"
        onDoubleClick={() => {
          setDraft(markdown)
          setEditing(true)
        }}
      >
        <Prose markdown={markdown} />
      </div>
    )
  }

  const save = (): void => {
    setEditing(false)
    if (draft !== markdown) onEdit(draft)
  }

  return (
    <textarea
      className="prose-editor"
      autoFocus
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setEditing(false)
          setDraft(markdown)
        } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          save()
        }
      }}
    />
  )
}
```

- [ ] **Step 4: Run** — `npx vitest run src/renderer/src/components/blocks/EditableProse.test.tsx` — Expected: PASS.

- [ ] **Step 5: Update `PlanDocument.tsx`** — add an `editable` prop (default `true`), use `EditableProse` for prose when editable, and wire `withProseEdit`.

Replace the imports + signature + prose case:

```tsx
import { useMemo } from 'react'
import {
  parsePlan,
  serializePlan,
  withForkSelection,
  withTaskStatus,
  withProseEdit
} from '@shared/plan-format'
import type { TaskStatus } from '@shared/plan-format'
import { Prose } from './blocks/Prose'
import { EditableProse } from './blocks/EditableProse'
import { ForkBlock } from './blocks/ForkBlock'
import { TaskList } from './blocks/TaskList'
import { DiagramBlock } from './blocks/DiagramBlock'

export function PlanDocument({
  raw,
  onChange,
  editable = true
}: {
  raw: string
  onChange: (nextRaw: string) => void | Promise<void>
  editable?: boolean
}): JSX.Element {
  const doc = useMemo(() => parsePlan(raw), [raw])

  const selectFork = (index: number, optionId: string): void | Promise<void> =>
    onChange(serializePlan(withForkSelection(doc, index, optionId)))
  const toggleTask = (index: number, itemIndex: number, next: TaskStatus): void | Promise<void> =>
    onChange(serializePlan(withTaskStatus(doc, index, itemIndex, next)))
  const editProse = (index: number, markdown: string): void | Promise<void> =>
    onChange(serializePlan(withProseEdit(doc, index, markdown)))
```

Replace the `case 'prose':` return with:

```tsx
          case 'prose':
            return editable ? (
              <EditableProse key={i} markdown={block.markdown} onEdit={(md) => editProse(i, md)} />
            ) : (
              <Prose key={i} markdown={block.markdown} />
            )
```

- [ ] **Step 6: Add an editable test to `PlanDocument.test.tsx`**

```tsx
it('emits updated raw after editing a prose block', () => {
  const onChange = vi.fn()
  const raw = '---\nstatus: todo\n---\n\n# Title\n\nold body'
  render(<PlanDocument raw={raw} onChange={onChange} />)
  fireEvent.doubleClick(screen.getByText('old body'))
  const editor = screen.getByRole('textbox')
  fireEvent.change(editor, { target: { value: '# Title\n\nnew body' } })
  fireEvent.blur(editor)
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(onChange.mock.calls[0][0] as string).toContain('new body')
})
```

(Ensure `fireEvent` and `vi` are imported in the test file.)

- [ ] **Step 7: Run** — `npx vitest run src/renderer/src/components/PlanDocument.test.tsx src/renderer/src/components/blocks/EditableProse.test.tsx` — Expected: PASS (existing PlanDocument tests still green: prose renders inside `EditableProse`).

- [ ] **Step 8: Commit**

```bash
git add src/renderer/src/components/blocks/EditableProse.tsx src/renderer/src/components/blocks/EditableProse.test.tsx src/renderer/src/components/PlanDocument.tsx src/renderer/src/components/PlanDocument.test.tsx
git commit -m "feat(renderer): per-paragraph editing via EditableProse"
```

---

## Task 14: VaultTree — no (root) label, actions menu, drag-and-drop

**Files:** Replace `src/renderer/src/components/VaultTree.tsx`, `VaultTree.test.tsx`

- [ ] **Step 1: Replace `VaultTree.tsx`**

```tsx
import { useState } from 'react'
import type { VaultEntry } from '@shared/ipc'

interface Props {
  entries: VaultEntry[]
  selectedPath: string | null
  folders: string[]
  onSelect: (path: string) => void
  onMove: (path: string, folder: string) => void
  onRename: (path: string, title: string) => void
  onDelete: (path: string) => void
  onNewFolder: (name: string) => void
}

export function VaultTree(props: Props): JSX.Element {
  const { entries, selectedPath, folders, onSelect, onMove, onRename, onDelete, onNewFolder } =
    props
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [renameText, setRenameText] = useState('')
  const [newFolder, setNewFolder] = useState(false)
  const [newFolderText, setNewFolderText] = useState('')

  const root = entries.filter((e) => e.folder === '')
  const grouped = new Map<string, VaultEntry[]>()
  for (const e of entries) {
    if (!e.folder) continue
    const list = grouped.get(e.folder) ?? []
    list.push(e)
    grouped.set(e.folder, list)
  }

  const allowDrop = (ev: React.DragEvent): void => ev.preventDefault()
  const dropTo =
    (folder: string) =>
    (ev: React.DragEvent): void => {
      ev.preventDefault()
      const path = ev.dataTransfer.getData('text/plain')
      if (path) onMove(path, folder)
    }

  const commitRename = (path: string): void => {
    if (renameText.trim()) onRename(path, renameText.trim())
    setRenaming(null)
  }
  const commitNewFolder = (): void => {
    if (newFolderText.trim()) onNewFolder(newFolderText.trim())
    setNewFolder(false)
    setNewFolderText('')
  }

  const renderRow = (e: VaultEntry): JSX.Element => {
    if (renaming === e.path) {
      return (
        <div key={e.path} className="trow">
          <input
            className="rename-input"
            autoFocus
            value={renameText}
            onChange={(ev) => setRenameText(ev.target.value)}
            onBlur={() => commitRename(e.path)}
            onKeyDown={(ev) => {
              if (ev.key === 'Enter') commitRename(e.path)
              if (ev.key === 'Escape') setRenaming(null)
            }}
          />
        </div>
      )
    }
    return (
      <div
        key={e.path}
        className={'trow' + (e.path === selectedPath ? ' on' : '')}
        draggable
        onDragStart={(ev) => ev.dataTransfer.setData('text/plain', e.path)}
      >
        <button type="button" className="trow-main" onClick={() => onSelect(e.path)}>
          <span className="name">{e.title}</span>
          <span className={'rstat ' + e.status}>{e.status}</span>
        </button>
        <button
          type="button"
          className="trow-more"
          aria-label={`Actions for ${e.title}`}
          onClick={() => setMenuFor(menuFor === e.path ? null : e.path)}
        >
          ⋯
        </button>
        {menuFor === e.path && (
          <div className="menu" role="menu">
            <button
              type="button"
              onClick={() => {
                setMenuFor(null)
                setRenaming(e.path)
                setRenameText(e.title)
              }}
            >
              Rename
            </button>
            <div className="menu-sub">
              <span className="menu-sub-label">Move to</span>
              <button
                type="button"
                onClick={() => {
                  setMenuFor(null)
                  onMove(e.path, '')
                }}
              >
                Root
              </button>
              {folders
                .filter((f) => f !== e.folder)
                .map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => {
                      setMenuFor(null)
                      onMove(e.path, f)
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
                setMenuFor(null)
                onDelete(e.path)
              }}
            >
              Delete
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <nav className="tree">
      <div className="tree-root" onDragOver={allowDrop} onDrop={dropTo('')}>
        {root.map(renderRow)}
      </div>
      {[...grouped.entries()].map(([folder, items]) => (
        <div key={folder}>
          <div className="trow folder" onDragOver={allowDrop} onDrop={dropTo(folder)}>
            <span className="name">{folder}</span>
          </div>
          <div className="children">{items.map(renderRow)}</div>
        </div>
      ))}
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
    </nav>
  )
}
```

- [ ] **Step 2: Replace `VaultTree.test.tsx`**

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
    title: 'Auth',
    status: 'doing'
  },
  { path: '/v/loose.md', relPath: 'loose.md', folder: '', title: 'Loose', status: 'todo' }
]
const noop = (): void => {}
const baseProps = {
  entries,
  selectedPath: null,
  folders: ['Portal'],
  onSelect: noop,
  onMove: noop,
  onRename: noop,
  onDelete: noop,
  onNewFolder: noop
}

function dataTransfer(initial: Record<string, string> = {}) {
  const store = { ...initial }
  return {
    getData: (k: string) => store[k] ?? '',
    setData: (k: string, v: string) => {
      store[k] = v
    }
  }
}

describe('VaultTree', () => {
  it('does not render a (root) label and shows root entries directly', () => {
    render(<VaultTree {...baseProps} />)
    expect(screen.queryByText('(root)')).toBeNull()
    expect(screen.getByText('Loose')).toBeInTheDocument()
    expect(screen.getByText('Portal')).toBeInTheDocument()
  })

  it('moves a plan via the actions menu', () => {
    const onMove = vi.fn()
    render(<VaultTree {...baseProps} onMove={onMove} />)
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Loose' }))
    fireEvent.click(screen.getByRole('button', { name: 'Portal' }))
    expect(onMove).toHaveBeenCalledWith('/v/loose.md', 'Portal')
  })

  it('deletes a plan via the actions menu', () => {
    const onDelete = vi.fn()
    render(<VaultTree {...baseProps} onDelete={onDelete} />)
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Loose' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onDelete).toHaveBeenCalledWith('/v/loose.md')
  })

  it('moves a plan via drag-and-drop onto a folder header', () => {
    const onMove = vi.fn()
    render(<VaultTree {...baseProps} onMove={onMove} />)
    const dt = dataTransfer()
    fireEvent.dragStart(screen.getByText('Loose').closest('.trow')!, { dataTransfer: dt })
    fireEvent.drop(screen.getByText('Portal').closest('.folder')!, { dataTransfer: dt })
    expect(onMove).toHaveBeenCalledWith('/v/loose.md', 'Portal')
  })

  it('creates a new folder', () => {
    const onNewFolder = vi.fn()
    render(<VaultTree {...baseProps} onNewFolder={onNewFolder} />)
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
git commit -m "feat(renderer): vault tree organize (menu + DnD), drop (root) label"
```

---

## Task 15: StreamingPlanView — inline activity + thinking

**Files:** Modify `src/renderer/src/components/StreamingPlanView.tsx`, `StreamingPlanView.test.tsx`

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
  activities,
  thinking,
  status,
  model,
  onCancel
}: {
  raw: string
  activities: Activity[]
  thinking: string
  status: GenStatus
  model: string
  onCancel: () => void
}): JSX.Element {
  const { stable, pending } = stableAndPending(raw)
  return (
    <div className="streaming">
      <PlanDocument raw={stable} onChange={() => {}} editable={false} />
      {pending && (
        <pre className="typing-tail">
          {pending}
          <span className="cursor" />
        </pre>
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
  it('renders stable prose, keeps a half-written fork in the typing tail, and shows inline activity', () => {
    const raw = '# Title\n\nintro\n\n:::fork{q="Q?"}\n- option(id=a) A'
    render(
      <StreamingPlanView
        raw={raw}
        activities={activities}
        thinking=""
        status="drafting"
        model="m"
        onCancel={() => {}}
      />
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Title' })).toBeInTheDocument()
    expect(screen.getByText(/:::fork\{q="Q\?"\}/)).toBeInTheDocument()
    expect(screen.getByText(/a\.ts/)).toBeInTheDocument()
  })
})
```

- [ ] **Step 3: Run** — `npx vitest run src/renderer/src/components/StreamingPlanView.test.tsx` — Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/renderer/src/components/StreamingPlanView.tsx src/renderer/src/components/StreamingPlanView.test.tsx
git commit -m "feat(renderer): inline activity + thinking in streaming view"
```

---

## Task 16: App integration + styles

**Files:** Replace `src/renderer/src/App.tsx`, `src/renderer/src/App.test.tsx`; append to `src/renderer/src/theme/global.css`

This wires: config-driven generation, draft-created-at-start (so it appears in the tree and is movable while streaming), the bottom chat box revise flow, and the organize handlers.

- [ ] **Step 1: Replace `src/renderer/src/App.tsx`**

```tsx
import { useCallback, useEffect, useRef, useState } from 'react'
import type { VaultEntry } from '@shared/ipc'
import type { Effort } from '@shared/agent'
import { VaultTree } from './components/VaultTree'
import { PlanDocument } from './components/PlanDocument'
import { NewPlanComposer, type ComposerConfig } from './components/NewPlanComposer'
import { StreamingPlanView } from './components/StreamingPlanView'
import { PlanChatBox } from './components/PlanChatBox'
import { useGeneration } from './streaming/useGeneration'

type Mode = 'view' | 'compose' | 'stream'
const DEFAULTS_KEY = 'planfold.genDefaults'

function deriveTitle(task: string): string {
  const first = task.split('\n')[0].trim()
  return first ? first.slice(0, 60) : 'Untitled plan'
}
function loadGenDefaults(): { model?: string; effort?: Effort; contextDirs?: string[] } {
  try {
    return JSON.parse(localStorage.getItem(DEFAULTS_KEY) ?? '{}')
  } catch {
    return {}
  }
}

export default function App(): JSX.Element {
  const [vaultDir, setVaultDir] = useState<string | null>(null)
  const [entries, setEntries] = useState<VaultEntry[]>([])
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [raw, setRaw] = useState('')
  const [mode, setMode] = useState<Mode>('view')
  const [streamModel, setStreamModel] = useState('claude-opus-4-8')
  const streamTargetRef = useRef<string | null>(null)
  const savingRef = useRef(false)
  const gen = useGeneration()

  const refresh = useCallback(async (): Promise<void> => {
    setEntries(await window.planfold.listPlans())
  }, [])

  useEffect(() => {
    window.planfold.getVault().then(async (dir) => {
      setVaultDir(dir)
      if (dir) await refresh()
    })
  }, [refresh])

  // persist a finished stream to its target file, then open it
  useEffect(() => {
    if (mode !== 'stream' || gen.status !== 'done' || savingRef.current) return
    const target = streamTargetRef.current
    if (!target) return
    savingRef.current = true
    window.planfold.writePlan(target, gen.raw).then(async () => {
      await refresh()
      setSelectedPath(target)
      setRaw(gen.raw)
      savingRef.current = false
      setMode('view')
    })
  }, [mode, gen.status, gen.raw, refresh])

  const folders = [...new Set(entries.map((e) => e.folder).filter(Boolean))].sort()

  const pickVault = async (): Promise<void> => {
    const dir = await window.planfold.pickVault()
    if (dir) {
      setVaultDir(dir)
      await refresh()
    }
  }

  const openPlan = async (path: string): Promise<void> => {
    setMode('view')
    setSelectedPath(path)
    setRaw(await window.planfold.readPlan(path))
  }

  const onChange = async (nextRaw: string): Promise<void> => {
    if (!selectedPath) return
    setRaw(nextRaw)
    await window.planfold.writePlan(selectedPath, nextRaw)
    await refresh()
  }

  const startCompose = (): void => {
    setSelectedPath(null)
    setMode('compose')
  }

  const submitTask = async (config: ComposerConfig): Promise<void> => {
    const path = await window.planfold.createPlan(deriveTitle(config.task))
    await refresh()
    setSelectedPath(path)
    streamTargetRef.current = path
    setStreamModel(config.model)
    setMode('stream')
    const contextDirs = config.contextDirs.length ? config.contextDirs : vaultDir ? [vaultDir] : []
    await gen.start({ task: config.task, model: config.model, effort: config.effort, contextDirs })
  }

  const reviseCurrent = async (instruction: string): Promise<void> => {
    if (!selectedPath) return
    const d = loadGenDefaults()
    streamTargetRef.current = selectedPath
    setStreamModel(d.model ?? 'claude-opus-4-8')
    setMode('stream')
    const contextDirs =
      d.contextDirs && d.contextDirs.length ? d.contextDirs : vaultDir ? [vaultDir] : []
    await gen.start({
      task: instruction,
      mode: 'revise',
      currentPlan: raw,
      model: d.model,
      effort: d.effort,
      contextDirs
    })
  }

  const onMove = async (path: string, folder: string): Promise<void> => {
    const np = await window.planfold.movePlan(path, folder)
    await refresh()
    if (selectedPath === path) setSelectedPath(np)
  }
  const onRename = async (path: string, title: string): Promise<void> => {
    const np = await window.planfold.renamePlan(path, title)
    await refresh()
    if (selectedPath === path) {
      setSelectedPath(np)
      setRaw(await window.planfold.readPlan(np))
    }
  }
  const onDelete = async (path: string): Promise<void> => {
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
        <button type="button" className="newplan" onClick={startCompose}>
          + New plan
        </button>
        <VaultTree
          entries={entries}
          selectedPath={selectedPath}
          folders={folders}
          onSelect={openPlan}
          onMove={onMove}
          onRename={onRename}
          onDelete={onDelete}
          onNewFolder={onNewFolder}
        />
      </aside>
      <main className="stage">
        {mode === 'compose' && <NewPlanComposer onSubmit={submitTask} />}
        {mode === 'stream' && (
          <StreamingPlanView
            raw={gen.raw}
            activities={gen.activities}
            thinking={gen.thinking}
            status={gen.status}
            model={`${streamModel} · local`}
            onCancel={gen.cancel}
          />
        )}
        {mode === 'view' &&
          (selectedPath ? (
            <>
              <PlanDocument raw={raw} onChange={onChange} />
              <PlanChatBox onSubmit={reviseCurrent} />
            </>
          ) : (
            <div className="empty">Select a plan or start a new one.</div>
          ))}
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
  { path: '/v/p.md', relPath: 'p.md', folder: '', title: 'My Plan', status: 'todo' }
]
let emit: (message: AgentEventMessage) => void

function installApi(overrides: Partial<PlanfoldApi> = {}): PlanfoldApi {
  const api: PlanfoldApi = {
    getVault: vi.fn().mockResolvedValue('/v'),
    pickVault: vi.fn().mockResolvedValue('/v'),
    listPlans: vi.fn().mockResolvedValue(entries),
    readPlan: vi.fn().mockResolvedValue('---\nstatus: todo\n---\n\n# My Plan\n\nbody'),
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
    movePlan: vi.fn().mockResolvedValue('/v/Portal/p.md'),
    renamePlan: vi.fn().mockResolvedValue('/v/renamed.md'),
    deletePlan: vi.fn().mockResolvedValue(undefined),
    createFolder: vi.fn().mockResolvedValue(undefined),
    ...overrides
  }
  ;(window as unknown as { planfold: PlanfoldApi }).planfold = api
  return api
}

beforeEach(() => {
  localStorage.clear()
  installApi()
})

describe('App new-plan flow', () => {
  it('creates the draft at start, streams, and writes to its path on done', async () => {
    const api = installApi()
    render(<App />)

    fireEvent.click(await screen.findByRole('button', { name: /New plan/ }))
    fireEvent.change(screen.getByPlaceholderText(/Describe the task/), {
      target: { value: 'migrate auth' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate plan' }))

    // draft file created up front (so it shows in the tree and is movable)
    await waitFor(() => expect(api.createPlan).toHaveBeenCalledWith('migrate auth'))
    await waitFor(() => expect(api.startGeneration).toHaveBeenCalled())
    const req = (api.startGeneration as ReturnType<typeof vi.fn>).mock.calls[0][0]
    expect(req).toMatchObject({
      task: 'migrate auth',
      model: 'claude-opus-4-8',
      effort: 'medium',
      contextDirs: ['/v']
    })

    act(() => emit({ runId: 'run-1', event: { type: 'text', text: '# Migrate auth\n' } }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Migrate auth' })
    ).toBeInTheDocument()

    act(() => emit({ runId: 'run-1', event: { type: 'done', ok: true } }))
    await waitFor(() =>
      expect(api.writePlan).toHaveBeenCalledWith('/v/migrate-auth.md', '# Migrate auth\n')
    )
  })

  it('revises the current plan via the chat box', async () => {
    const api = installApi()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: /My Plan/ }))
    fireEvent.change(await screen.findByPlaceholderText(/Ask AI to change/), {
      target: { value: 'shorten it' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(api.startGeneration).toHaveBeenCalled())
    const req = (api.startGeneration as ReturnType<typeof vi.fn>).mock.calls[0][0]
    expect(req).toMatchObject({ task: 'shorten it', mode: 'revise' })
    expect(req.currentPlan).toContain('# My Plan')
  })
})
```

- [ ] **Step 3: Append styles to `src/renderer/src/theme/global.css`**

```css
/* composer config */
.composer-row {
  display: flex;
  gap: 14px;
  margin-top: 14px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.field-label {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--ink-soft);
}
.field select {
  font-family: var(--ui);
  font-size: 13px;
  padding: 7px 9px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: #fff;
}
.composer-dirs {
  margin-top: 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  align-items: flex-start;
}
.dir-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-family: var(--mono);
  font-size: 11.5px;
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 4px 8px;
  background: #fff;
}
.dir-chip button {
  all: unset;
  cursor: pointer;
  color: var(--ink-soft);
}
.dir-add {
  all: unset;
  cursor: pointer;
  font-size: 12.5px;
  color: var(--accent);
  font-weight: 500;
}

/* inline activity */
.inline-activity {
  margin: 8px 0 2px;
  border-top: 1px solid var(--line);
}
.ia-line {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 7px 0;
  background: none;
  border: none;
  cursor: pointer;
  font-family: var(--ui);
  font-size: 12.5px;
  color: var(--ink-soft);
  text-align: left;
}
.ia-spark {
  color: var(--accent);
}
.ia-summary {
  flex: 1;
  font-family: var(--mono);
  font-size: 11.5px;
  color: #46413a;
}
.ia-chevron {
  color: var(--ink-soft);
}
.ia-panel {
  padding: 6px 0 10px;
}
.ia-section {
  margin-bottom: 10px;
}
.ia-h {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--ink-soft);
  margin-bottom: 5px;
}
.ia-thinking {
  font-family: var(--read);
  font-style: italic;
  font-size: 13.5px;
  color: #4a4660;
  white-space: pre-wrap;
  max-height: 180px;
  overflow: auto;
  margin: 0;
  background: #fbfaff;
  border: 1px solid #e7e4f4;
  border-radius: 8px;
  padding: 10px;
}
.ia-actions {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.ia-actions li {
  font-size: 12px;
  font-family: var(--mono);
  color: #46413a;
}
.ia-kind {
  text-transform: uppercase;
  font-size: 10px;
  letter-spacing: 0.05em;
  opacity: 0.6;
  margin-right: 6px;
}

/* bottom chat box */
.chatbox {
  position: sticky;
  bottom: 0;
  display: flex;
  gap: 8px;
  align-items: flex-end;
  max-width: 720px;
  width: 100%;
  margin: 0 auto;
  padding: 12px 28px 18px;
  background: linear-gradient(180deg, rgba(252, 251, 249, 0), var(--paper) 30%);
}
.chatbox-input {
  flex: 1;
  min-height: 42px;
  max-height: 160px;
  resize: vertical;
  padding: 10px 12px;
  font-family: var(--ui);
  font-size: 14px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: #fff;
}
.chatbox-go {
  font-family: var(--ui);
  font-size: 13px;
  font-weight: 500;
  padding: 10px 16px;
  border: none;
  border-radius: 10px;
  background: var(--accent);
  color: #fff;
  cursor: pointer;
}
.chatbox-go:disabled {
  opacity: 0.45;
  cursor: default;
}

/* per-paragraph editing */
.editable-prose {
  border-radius: 8px;
}
.editable-prose:hover {
  background: rgba(124, 140, 255, 0.05);
}
.prose-editor {
  width: 100%;
  min-height: 120px;
  font-family: var(--mono);
  font-size: 13.5px;
  line-height: 1.55;
  padding: 12px;
  border: 1px solid var(--accent);
  border-radius: 10px;
  background: #fff;
  resize: vertical;
}

/* tree organize */
.tree-root {
  min-height: 6px;
}
.trow {
  position: relative;
}
.trow-main {
  display: flex;
  align-items: center;
  gap: 7px;
  flex: 1;
  min-width: 0;
  background: none;
  border: none;
  text-align: left;
  cursor: pointer;
  font-family: var(--ui);
  font-size: 13px;
  color: var(--ink);
  padding: 0;
}
.trow-more {
  all: unset;
  cursor: pointer;
  padding: 0 6px;
  color: var(--ink-soft);
  opacity: 0;
}
.trow:hover .trow-more {
  opacity: 1;
}
.menu {
  position: absolute;
  right: 6px;
  top: 26px;
  z-index: 20;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 10px;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.12);
  padding: 5px;
  min-width: 150px;
  display: flex;
  flex-direction: column;
}
.menu button {
  all: unset;
  cursor: pointer;
  font-size: 12.5px;
  padding: 6px 9px;
  border-radius: 7px;
  color: var(--ink);
}
.menu button:hover {
  background: #f1eee8;
}
.menu-sub {
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
  margin: 4px 0;
  padding: 5px 0;
}
.menu-sub-label {
  display: block;
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--ink-soft);
  padding: 2px 9px;
}
.menu-danger {
  color: #a23b3b;
}
.rename-input {
  width: 100%;
  font-family: var(--ui);
  font-size: 13px;
  padding: 5px 8px;
  border: 1px solid var(--accent);
  border-radius: 7px;
  background: #fff;
}
.newfolder {
  all: unset;
  cursor: pointer;
  margin: 8px 8px 0;
  font-size: 12px;
  color: var(--ink-soft);
}
```

- [ ] **Step 4: Run the full suite + typecheck**

Run: `npm test && npm run typecheck`
Expected: all suites PASS; no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/App.tsx src/renderer/src/App.test.tsx src/renderer/src/theme/global.css
git commit -m "feat(app): config generation, draft-at-start, revise chat, organize wiring + styles"
```

---

## Task 17: Manual verification

**Files:** none. Requires the `claude` CLI installed/authenticated.

- [ ] **Step 1: Launch** — `npm run dev`; select `examples/vault` if prompted.

- [ ] **Step 2: Configurable generation**
  1. Click **+ New plan**.
  2. Set **Model** (e.g. Sonnet 4.6), **Thinking** (e.g. high), and **Add folder** to attach one or more context repos.
  3. Type a task, click **Generate plan**.
     Confirm: the draft appears in the tree immediately (status `doing`) **before** streaming finishes; streaming begins.

- [ ] **Step 3: Inline activity + thinking**
      Confirm: a single **full-width line** sits just below the streamed text and moves down as the plan is written; clicking it expands a panel showing **Thinking** (when effort is high enough) and the full **Actions** log.

- [ ] **Step 4: Move a draft while it streams**
      Drag the streaming draft into a folder (or use ⋯ → Move to). Confirm it relocates and, on completion, the finished plan is written to its **current** location.

- [ ] **Step 5: Editing**
      Open a finished plan. Double-click a paragraph → edit → blur; confirm the file updates. Then use the **bottom chat box**: type "make the steps more detailed" and Send; confirm the plan re-streams a revised version and saves back to the same file.

- [ ] **Step 6: Organize**
      Confirm there is **no `(root)` label** and root plans sit flush. Use ⋯ → **Rename**, ⋯ → **Move to**, ⋯ → **Delete**, and **+ New folder**; confirm each reflects on disk under `examples/vault/`.

- [ ] **Step 7: Commit any reconciliation** (only if live CLI output required tweaks to `map.ts`/fixtures)

```bash
git add -A
git commit -m "chore(agent): reconcile thinking/model output with live CLI"
```

---

## Self-Review

**Coverage of the six requests:**

1. Configurable model / thinking / multiple context folders → Tasks 1, 4, 6–8, 10, 16 (composer config → `GenerateRequest` → `--model`/`--effort`/`--add-dir`). ✓
2. Plans editable + movable between folders → per-paragraph edit (Tasks 2, 13) + bottom chat-box whole-doc revise (Tasks 4, 12, 16) + move/rename/delete (Tasks 5–8, 14, 16). ✓
3. Draft visible in tree during creation + movable → `createPlan` at start + `streamTargetRef` (Tasks 5, 16); movable via Task 14. ✓
4. No `(root)` label, root padding → Task 14 (`tree-root`, no header for root). ✓
5. Full-width inline activity line, one line below, moves with the write head → Task 11 + placed after content in Task 15. ✓
6. Expandable to thinking/reasoning/actions → thinking event (Tasks 1, 3, 9) + expandable panel (Task 11). ✓

**Placeholder scan:** No TBD/TODO; every code/test step is complete; CLI flags are the verified ones (`--model`, `--effort`, `--add-dir`, `thinking_delta`). ✓

**Type consistency:** `GenerateRequest` (`task`/`mode`/`currentPlan`/`model`/`effort`/`contextDirs`) is defined once (Task 1) and used identically in runner (4), useGeneration/App (9, 16); the old `contextDir` is removed everywhere (runner + runner test in Task 4, App in Task 16). `ComposerConfig` (Task 10) matches `submitTask` (Task 16). New `PlanfoldApi` methods (Task 6) are implemented in main (7) + preload (8) and consumed in App (16). `editable?: boolean` on `PlanDocument` (Task 13) is passed `false` only by `StreamingPlanView` (Task 15). `gen.thinking` (Task 9) flows to `StreamingPlanView` → `InlineActivity` (Tasks 15, 11). ✓

**Known follow-ups (out of scope, noted):** drag-and-drop reorder _within_ a folder (only cross-folder move is implemented); the revise flow re-streams the whole plan rather than diffing; thinking only appears on models/effort that emit it. None block the six requests.
