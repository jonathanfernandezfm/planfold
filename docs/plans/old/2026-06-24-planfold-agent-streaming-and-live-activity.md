# Planfold — Agent Streaming + Live Activity (M2) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Generate a plan by driving the local `claude` CLI headlessly, streaming its text into the existing `PlanDocument` as it writes, and showing the agent's activity (files read, tools called) live — then save the finished plan into the vault.

**Architecture:** A main-process **Agent Runner** spawns `claude` in `stream-json` mode, splits its stdout into JSONL lines, and maps each line to a small normalized `AgentEvent` (`text` / `activity` / `done` / `error`). Those events are forwarded to the renderer over a one-way IPC channel (`webContents.send` → `ipcRenderer.on`). A renderer `useGeneration` hook accumulates `text` into a growing `raw` string and collects `activity` items. Because `PlanDocument` already re-parses on every `raw` change, streaming is just appending text. A **streaming-tolerant** split keeps any half-written `:::` block out of the parsed region (rendered as a plain "typing tail") so the document never flickers through a broken state. On completion the renderer saves the plan to the vault and opens it normally.

**Tech Stack:** Electron `child_process.spawn`, the local `claude` CLI (`--output-format stream-json --verbose --include-partial-messages`), React hooks, Vitest. Reuses Plan 1's `@shared/plan-format` and Plan 2's `PlanDocument` / IPC / vault.

**Depends on Plans 1–2:** `@shared/plan-format` (`parsePlan`/`serializePlan`), `@shared/ipc` (`PlanfoldApi`, `IPC`, `VaultEntry`), `src/main/{index,vault,config}.ts`, `src/preload/index.ts`, `src/renderer/src/App.tsx`, `src/renderer/src/components/PlanDocument.tsx`. These exist and pass tests.

**Backend (locked):** local `claude` CLI. Read-only run: `--permission-mode dontAsk --allowedTools "Read,Grep,Glob"`. The CLI is spawned with `cwd` = the context directory (the vault for M2; repo attachment is a later plan).

---

## CLI event reference (verified)

`claude -p "<task>" --output-format stream-json --verbose --include-partial-messages` emits one JSON object per line. The fields this plan depends on:

- Streamed text: `{ "type":"stream_event", "event":{ "type":"content_block_delta", "delta":{ "type":"text_delta", "text":"…" } } }`
- Tool activity (complete turn, full inputs): `{ "type":"assistant_message", "message":{ "content":[ { "type":"tool_use", "name":"Read", "input":{ "file_path":"…" } } ] } }`
- Final: `{ "type":"result", "exit_code":0 }` (we treat process `close` as authoritative for `done`).

The mapper ignores every other event type (`system`, `ping`, `content_block_start/stop`, `message_*`, `user_message`, `tool_result`).

---

## File Structure

```
src/
  shared/
    agent.ts                              # NEW: AgentEvent, Activity, ActivityKind, GenerateRequest, AgentEventMessage
    ipc.ts                                # MODIFY: add agent + savePlan methods/channels
  main/
    agent/
      map.ts                              # NEW: mapClaudeEvent + describeTool + activityKind (pure)
      map.test.ts                         # NEW
      fixtures/sample-stream.jsonl        # NEW
      line-buffer.ts                      # NEW: chunk → lines (pure)
      line-buffer.test.ts                 # NEW
      runner.ts                           # NEW: runAgent(req, onEvent, deps) — spawns claude
      runner.test.ts                      # NEW (injected fake spawn)
      plan-contract.md                    # NEW: --append-system-prompt-file content
    vault.ts                              # MODIFY: add uniquePlanPath
    vault.test.ts                         # MODIFY: test uniquePlanPath
    index.ts                              # MODIFY: register agent IPC + savePlan
  preload/
    index.ts                              # MODIFY: expose startGeneration/cancelGeneration/onAgentEvent/savePlan
  renderer/
    src/
      streaming/
        stable-pending.ts                 # NEW: split parsed-stable vs typing tail (pure)
        stable-pending.test.ts            # NEW
        useGeneration.ts                  # NEW: hook
        useGeneration.test.ts             # NEW
      components/
        LiveActivityCard.tsx              # NEW
        LiveActivityCard.test.tsx         # NEW
        DraftBar.tsx                      # NEW
        DraftBar.test.tsx                 # NEW
        NewPlanComposer.tsx               # NEW
        NewPlanComposer.test.tsx          # NEW
        StreamingPlanView.tsx             # NEW
        StreamingPlanView.test.tsx        # NEW
      App.tsx                             # MODIFY: new-plan mode (compose → stream → save)
      theme/global.css                    # MODIFY: streaming styles
```

---

## Task 1: Shared agent + IPC contracts

**Files:**

- Create: `src/shared/agent.ts`
- Modify: `src/shared/ipc.ts`

- [ ] **Step 1: Create `src/shared/agent.ts`**

```ts
export type ActivityKind = 'read' | 'grep' | 'glob' | 'bash' | 'edit' | 'skill' | 'tool'

export interface Activity {
  tool: string
  kind: ActivityKind
  detail: string
}

export type AgentEvent =
  | { type: 'text'; text: string }
  | { type: 'activity'; activity: Activity }
  | { type: 'done'; ok: boolean }
  | { type: 'error'; message: string }

export interface GenerateRequest {
  task: string
  contextDir?: string
}

export interface AgentEventMessage {
  runId: string
  event: AgentEvent
}
```

- [ ] **Step 2: Extend `src/shared/ipc.ts`**

Add the import at the top:

```ts
import type { GenerateRequest, AgentEventMessage } from './agent'
```

Add these methods to the `PlanfoldApi` interface (after `writePlan`):

```ts
  startGeneration(req: GenerateRequest): Promise<string>
  cancelGeneration(runId: string): Promise<void>
  onAgentEvent(callback: (message: AgentEventMessage) => void): () => void
  savePlan(title: string, raw: string): Promise<string>
```

Add these channels to the `IPC` object (after `writePlan`):

```ts
  startGeneration: 'agent:start',
  cancelGeneration: 'agent:cancel',
  agentEvent: 'agent:event',
  savePlan: 'vault:savePlan'
```

- [ ] **Step 3: Verify typecheck**

Run: `npm run typecheck`
Expected: no type errors.

- [ ] **Step 4: Commit**

```bash
git add src/shared/agent.ts src/shared/ipc.ts
git commit -m "feat(ipc): add agent streaming + savePlan contracts"
```

---

## Task 2: Claude event mapper

**Files:**

- Create: `src/main/agent/map.ts`, `src/main/agent/map.test.ts`, `src/main/agent/fixtures/sample-stream.jsonl`

- [ ] **Step 1: Create the fixture `src/main/agent/fixtures/sample-stream.jsonl`**

```jsonl
{"type":"system","subtype":"init","session_id":"s1"}
{"type":"stream_event","event":{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"# Migrate auth"}},"session_id":"s1"}
{"type":"assistant_message","message":{"role":"assistant","content":[{"type":"tool_use","id":"toolu_1","name":"Read","input":{"file_path":"auth/session.ts"}}]},"session_id":"s1"}
{"type":"stream_event","event":{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":" state to Context"}},"session_id":"s1"}
{"type":"result","session_id":"s1","exit_code":0}
```

- [ ] **Step 2: Write the failing tests**

```ts
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { mapClaudeEvent, describeTool, activityKind } from './map'

const lines = readFileSync(join(__dirname, 'fixtures/sample-stream.jsonl'), 'utf8')
  .split('\n')
  .filter((l) => l.trim())
  .map((l) => JSON.parse(l))

describe('mapClaudeEvent', () => {
  it('maps a text_delta to a text event', () => {
    expect(mapClaudeEvent(lines[1])).toEqual([{ type: 'text', text: '# Migrate auth' }])
  })

  it('maps an assistant tool_use to an activity event with detail', () => {
    expect(mapClaudeEvent(lines[2])).toEqual([
      { type: 'activity', activity: { tool: 'Read', kind: 'read', detail: 'auth/session.ts' } }
    ])
  })

  it('ignores system, result, and unknown events', () => {
    expect(mapClaudeEvent(lines[0])).toEqual([])
    expect(mapClaudeEvent(lines[4])).toEqual([])
    expect(mapClaudeEvent({ type: 'ping' })).toEqual([])
    expect(mapClaudeEvent('not an object')).toEqual([])
  })
})

describe('describeTool', () => {
  it('describes common tools from their input', () => {
    expect(describeTool('Read', { file_path: 'a.ts' })).toBe('a.ts')
    expect(describeTool('Grep', { pattern: 'foo' })).toBe('foo')
    expect(describeTool('Glob', { pattern: '**/*.ts' })).toBe('**/*.ts')
    expect(describeTool('Bash', { command: 'ls' })).toBe('ls')
    expect(describeTool('Unknown', {})).toBe('')
  })
})

describe('activityKind', () => {
  it('maps tool names to kinds, defaulting to tool', () => {
    expect(activityKind('Read')).toBe('read')
    expect(activityKind('Grep')).toBe('grep')
    expect(activityKind('Mystery')).toBe('tool')
  })
})
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `npx vitest run src/main/agent/map.test.ts`
Expected: FAIL — `map.ts` not found.

- [ ] **Step 4: Implement `src/main/agent/map.ts`**

```ts
import type { ActivityKind, AgentEvent } from '../../shared/agent'

const KIND: Record<string, ActivityKind> = {
  Read: 'read',
  Grep: 'grep',
  Glob: 'glob',
  Bash: 'bash',
  Edit: 'edit'
}

export function activityKind(tool: string): ActivityKind {
  return KIND[tool] ?? 'tool'
}

export function describeTool(tool: string, input: Record<string, unknown>): string {
  switch (tool) {
    case 'Read':
    case 'Edit':
      return String(input.file_path ?? '')
    case 'Grep':
    case 'Glob':
      return String(input.pattern ?? '')
    case 'Bash':
      return String(input.command ?? '')
    default:
      return ''
  }
}

interface ContentBlock {
  type: string
  name?: string
  input?: Record<string, unknown>
}

export function mapClaudeEvent(line: unknown): AgentEvent[] {
  if (typeof line !== 'object' || line === null) return []
  const obj = line as Record<string, any>

  if (obj.type === 'stream_event' && obj.event?.type === 'content_block_delta') {
    const delta = obj.event.delta
    if (delta?.type === 'text_delta' && typeof delta.text === 'string') {
      return [{ type: 'text', text: delta.text }]
    }
    return []
  }

  if (obj.type === 'assistant_message') {
    const content: ContentBlock[] = obj.message?.content ?? []
    const events: AgentEvent[] = []
    for (const block of content) {
      if (block.type === 'tool_use' && typeof block.name === 'string') {
        events.push({
          type: 'activity',
          activity: {
            tool: block.name,
            kind: activityKind(block.name),
            detail: describeTool(block.name, block.input ?? {})
          }
        })
      }
    }
    return events
  }

  return []
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run src/main/agent/map.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/main/agent/map.ts src/main/agent/map.test.ts src/main/agent/fixtures/sample-stream.jsonl
git commit -m "feat(agent): map claude stream-json events to AgentEvents"
```

---

## Task 3: Line buffer

**Files:**

- Create: `src/main/agent/line-buffer.ts`, `src/main/agent/line-buffer.test.ts`

stdout arrives in arbitrary chunks; this reassembles complete newline-delimited lines and holds the trailing partial.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, it, expect } from 'vitest'
import { createLineBuffer } from './line-buffer'

describe('createLineBuffer', () => {
  it('emits complete lines and holds the partial tail', () => {
    const buf = createLineBuffer()
    expect(buf.push('a\nb\nc')).toEqual(['a', 'b'])
    expect(buf.push('de\n')).toEqual(['cde'])
  })

  it('skips blank lines', () => {
    const buf = createLineBuffer()
    expect(buf.push('a\n\n\nb\n')).toEqual(['a', 'b'])
  })

  it('flush returns the remaining partial, then nothing', () => {
    const buf = createLineBuffer()
    buf.push('tail')
    expect(buf.flush()).toEqual(['tail'])
    expect(buf.flush()).toEqual([])
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/main/agent/line-buffer.test.ts`
Expected: FAIL — `line-buffer.ts` not found.

- [ ] **Step 3: Implement `src/main/agent/line-buffer.ts`**

```ts
export interface LineBuffer {
  push(chunk: string): string[]
  flush(): string[]
}

export function createLineBuffer(): LineBuffer {
  let pending = ''
  return {
    push(chunk: string): string[] {
      pending += chunk
      const parts = pending.split('\n')
      pending = parts.pop() ?? ''
      return parts.filter((line) => line.trim() !== '')
    },
    flush(): string[] {
      const rest = pending
      pending = ''
      return rest.trim() ? [rest] : []
    }
  }
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/main/agent/line-buffer.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/main/agent/line-buffer.ts src/main/agent/line-buffer.test.ts
git commit -m "feat(agent): add stdout line buffer"
```

---

## Task 4: Agent runner + plan contract

**Files:**

- Create: `src/main/agent/runner.ts`, `src/main/agent/runner.test.ts`, `src/main/agent/plan-contract.md`

The runner spawns `claude`, pipes stdout through the line buffer + mapper, and calls `onEvent`. `spawn` is injectable so the unit test drives a fake child process with no real CLI.

- [ ] **Step 1: Create the agent contract `src/main/agent/plan-contract.md`**

```markdown
You are Planfold's planning agent. Your job is to produce an implementation/feature
plan for a developer, written in the **Planfold plan format** (a small Markdown superset).

Output ONLY the plan document. No preamble, no sign-off, and do NOT wrap the whole
document in a code fence.

Begin with YAML frontmatter, then the plan body:

---

## status: doing

# <Short imperative title>

Then write the plan using these constructs:

- Normal Markdown prose for explanation. Keep it readable and concise.
- For a genuine decision with alternatives, use a fork block:

:::fork{q="The decision question?"}

- option(id=short-id) First approach — one-line tradeoff
- option(id=other-id, selected) Recommended approach — one-line tradeoff
- option(id=third-id) Third approach — one-line tradeoff
  why: one sentence explaining the recommended choice
  :::

- For a simple flow or relationship, use a diagram block (arrow-separated nodes; mark
  the key node with a trailing asterisk):

:::diagram{kind=flow}
Input -> Transformer\* -> Output
:::

- For concrete steps, use a task list. Use [ ] for todo, [/] for in-progress, [x] for done:

- [ ] First step
- [ ] Second step

You may use the Read, Grep, and Glob tools to inspect the working directory for context
before writing. Do not attempt to edit files — you only produce the plan text.
```

- [ ] **Step 2: Write the failing test**

```ts
import { describe, it, expect, vi } from 'vitest'
import { EventEmitter } from 'events'
import { runAgent } from './runner'
import type { AgentEvent } from '../../shared/agent'

function fakeChild() {
  const child = new EventEmitter() as EventEmitter & {
    stdout: EventEmitter & { setEncoding: () => void }
    kill: () => void
  }
  const stdout = new EventEmitter() as EventEmitter & { setEncoding: () => void }
  stdout.setEncoding = () => {}
  child.stdout = stdout
  child.kill = vi.fn()
  return child
}

describe('runAgent', () => {
  it('streams text + activity events then a done event on close', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    const events: AgentEvent[] = []

    runAgent({ task: 'Plan auth migration' }, (e) => events.push(e), {
      spawn: spawn as never,
      contractPath: '/contract.md'
    })

    child.stdout.emit(
      'data',
      '{"type":"stream_event","event":{"type":"content_block_delta","delta":{"type":"text_delta","text":"# Plan"}}}\n'
    )
    child.stdout.emit(
      'data',
      '{"type":"assistant_message","message":{"content":[{"type":"tool_use","name":"Read","input":{"file_path":"a.ts"}}]}}\n'
    )
    child.emit('close', 0)

    expect(events).toEqual([
      { type: 'text', text: '# Plan' },
      { type: 'activity', activity: { tool: 'Read', kind: 'read', detail: 'a.ts' } },
      { type: 'done', ok: true }
    ])
  })

  it('passes the expected claude flags and cwd', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    runAgent({ task: 'T', contextDir: '/repo' }, () => {}, {
      spawn: spawn as never,
      contractPath: '/c.md'
    })

    const [cmd, args, opts] = spawn.mock.calls[0]
    expect(cmd).toBe('claude')
    expect(args).toEqual([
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
      '--append-system-prompt-file',
      '/c.md'
    ])
    expect(opts).toEqual({ cwd: '/repo' })
  })

  it('emits an error event when the process errors', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    const events: AgentEvent[] = []
    runAgent({ task: 'T' }, (e) => events.push(e), { spawn: spawn as never, contractPath: '/c.md' })
    child.emit('error', new Error('spawn failed'))
    expect(events).toEqual([{ type: 'error', message: 'spawn failed' }])
  })
})
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `npx vitest run src/main/agent/runner.test.ts`
Expected: FAIL — `runner.ts` not found.

- [ ] **Step 4: Implement `src/main/agent/runner.ts`**

```ts
import { spawn as nodeSpawn } from 'child_process'
import { join } from 'path'
import type { AgentEvent, GenerateRequest } from '../../shared/agent'
import { createLineBuffer } from './line-buffer'
import { mapClaudeEvent } from './map'

export interface AgentHandle {
  cancel(): void
}

export interface RunnerDeps {
  spawn?: typeof nodeSpawn
  contractPath?: string
}

export function runAgent(
  req: GenerateRequest,
  onEvent: (event: AgentEvent) => void,
  deps: RunnerDeps = {}
): AgentHandle {
  const spawn = deps.spawn ?? nodeSpawn
  const contractPath = deps.contractPath ?? join(__dirname, 'plan-contract.md')

  const args = [
    '-p',
    req.task,
    '--output-format',
    'stream-json',
    '--verbose',
    '--include-partial-messages',
    '--permission-mode',
    'dontAsk',
    '--allowedTools',
    'Read,Grep,Glob',
    '--append-system-prompt-file',
    contractPath
  ]

  const child = spawn('claude', args, { cwd: req.contextDir ?? process.cwd() })
  const buffer = createLineBuffer()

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
  child.on('close', (code: number | null) => {
    handleLines(buffer.flush())
    onEvent({ type: 'done', ok: code === 0 })
  })
  child.on('error', (err: Error) => onEvent({ type: 'error', message: err.message }))

  return { cancel: () => child.kill() }
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `npx vitest run src/main/agent/runner.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/main/agent/runner.ts src/main/agent/runner.test.ts src/main/agent/plan-contract.md
git commit -m "feat(agent): add claude runner + plan contract"
```

---

## Task 5: Vault `uniquePlanPath`

**Files:**

- Modify: `src/main/vault.ts`, `src/main/vault.test.ts`

Derives a collision-free `.md` path in the vault from a plan title.

- [ ] **Step 1: Add the failing tests to `src/main/vault.test.ts`**

Add this block (keep the existing tests; reuse the existing `dir` temp-dir setup):

```ts
import { writeFileSync, existsSync } from 'fs'
import { uniquePlanPath } from './vault'

describe('uniquePlanPath', () => {
  it('slugifies the title into a .md path in the vault root', async () => {
    const p = await uniquePlanPath(dir, 'Migrate Auth to Context!')
    expect(p).toBe(join(dir, 'migrate-auth-to-context.md'))
  })

  it('avoids collisions by appending a numeric suffix', async () => {
    writeFileSync(join(dir, 'plan.md'), 'x')
    const p = await uniquePlanPath(dir, 'Plan')
    expect(p).toBe(join(dir, 'plan-2.md'))
    expect(existsSync(p)).toBe(false)
  })

  it('falls back to "plan" for an empty title', async () => {
    const p = await uniquePlanPath(dir, '   ')
    expect(p).toBe(join(dir, 'plan.md'))
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/main/vault.test.ts`
Expected: FAIL — `uniquePlanPath` not exported.

- [ ] **Step 3: Implement `uniquePlanPath` in `src/main/vault.ts`**

Add at the end of the file:

```ts
function slugify(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug || 'plan'
}

export async function uniquePlanPath(vaultDir: string, title: string): Promise<string> {
  const base = slugify(title)
  let candidate = join(vaultDir, `${base}.md`)
  let n = 2
  // eslint-disable-next-line no-await-in-loop
  while (await fileExists(candidate)) {
    candidate = join(vaultDir, `${base}-${n}.md`)
    n++
  }
  return candidate
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await fs.access(path)
    return true
  } catch {
    return false
  }
}
```

(`fs` and `join` are already imported at the top of `vault.ts` from Plan 1.)

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/main/vault.test.ts`
Expected: PASS — including the existing list/read/write tests.

- [ ] **Step 5: Commit**

```bash
git add src/main/vault.ts src/main/vault.test.ts
git commit -m "feat(vault): add uniquePlanPath"
```

---

## Task 6: Main process — register agent IPC + savePlan

**Files:**

- Modify: `src/main/index.ts`

- [ ] **Step 1: Add imports near the top of `src/main/index.ts`**

```ts
import { listPlans, readPlan, writePlan, assertInsideVault, uniquePlanPath } from './vault'
import { runAgent, type AgentHandle } from './agent/runner'
import type { GenerateRequest } from '../shared/agent'
```

(Replace the existing `./vault` import line with the one above; it adds `uniquePlanPath`.)

- [ ] **Step 2: Add run tracking state below `let mainWindow`**

```ts
const runs = new Map<string, AgentHandle>()
let runCounter = 0
```

- [ ] **Step 3: Add these handlers inside `registerIpc()` (after the `writePlan` handler)**

```ts
ipcMain.handle(IPC.startGeneration, (_event, req: GenerateRequest) => {
  const runId = `run-${++runCounter}`
  const handle = runAgent(req, (event) => {
    mainWindow?.webContents.send(IPC.agentEvent, { runId, event })
    if (event.type === 'done' || event.type === 'error') runs.delete(runId)
  })
  runs.set(runId, handle)
  return runId
})

ipcMain.handle(IPC.cancelGeneration, (_event, runId: string) => {
  runs.get(runId)?.cancel()
  runs.delete(runId)
})

ipcMain.handle(IPC.savePlan, async (_event, title: string, raw: string) => {
  const dir = await readVaultDir(configPath())
  if (!dir) throw new Error('No vault selected')
  const path = await uniquePlanPath(dir, title)
  await writePlan(path, raw)
  return path
})
```

- [ ] **Step 4: Verify typecheck**

Run: `npm run typecheck`
Expected: no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/main/index.ts
git commit -m "feat(main): wire agent generation IPC + savePlan"
```

---

## Task 7: Preload — expose the streaming API

**Files:**

- Modify: `src/preload/index.ts`

- [ ] **Step 1: Replace `src/preload/index.ts`**

```ts
import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../shared/ipc'
import type { PlanfoldApi } from '../shared/ipc'
import type { AgentEventMessage } from '../shared/agent'

const api: PlanfoldApi = {
  getVault: () => ipcRenderer.invoke(IPC.getVault),
  pickVault: () => ipcRenderer.invoke(IPC.pickVault),
  listPlans: () => ipcRenderer.invoke(IPC.listPlans),
  readPlan: (path) => ipcRenderer.invoke(IPC.readPlan, path),
  writePlan: (path, raw) => ipcRenderer.invoke(IPC.writePlan, path, raw),
  startGeneration: (req) => ipcRenderer.invoke(IPC.startGeneration, req),
  cancelGeneration: (runId) => ipcRenderer.invoke(IPC.cancelGeneration, runId),
  onAgentEvent: (callback: (message: AgentEventMessage) => void) => {
    const listener = (_event: unknown, message: AgentEventMessage): void => callback(message)
    ipcRenderer.on(IPC.agentEvent, listener)
    return () => ipcRenderer.removeListener(IPC.agentEvent, listener)
  },
  savePlan: (title, raw) => ipcRenderer.invoke(IPC.savePlan, title, raw)
}

contextBridge.exposeInMainWorld('planfold', api)
```

- [ ] **Step 2: Verify typecheck**

Run: `npm run typecheck`
Expected: no type errors (preload satisfies the full `PlanfoldApi`).

- [ ] **Step 3: Commit**

```bash
git add src/preload/index.ts
git commit -m "feat(preload): expose agent streaming + savePlan"
```

---

## Task 8: Streaming-tolerant split

**Files:**

- Create: `src/renderer/src/streaming/stable-pending.ts`, `src/renderer/src/streaming/stable-pending.test.ts`

Keeps a half-written `:::` block out of the parsed region so `PlanDocument` never renders a broken fork mid-stream.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, it, expect } from 'vitest'
import { stableAndPending } from './stable-pending'

describe('stableAndPending', () => {
  it('treats fully-closed content as entirely stable', () => {
    const raw = '# Title\n\n:::fork{q="Q?"}\n- option(id=a, selected) A\n:::\n\nmore'
    expect(stableAndPending(raw)).toEqual({ stable: raw, pending: '' })
  })

  it('moves an unterminated block into pending', () => {
    const raw = '# Title\n\nintro\n\n:::fork{q="Q?"}\n- option(id=a) A'
    const { stable, pending } = stableAndPending(raw)
    expect(stable).toBe('# Title\n\nintro\n')
    expect(pending).toBe(':::fork{q="Q?"}\n- option(id=a) A')
  })

  it('returns everything stable when there is no open block', () => {
    expect(stableAndPending('just prose')).toEqual({ stable: 'just prose', pending: '' })
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/renderer/src/streaming/stable-pending.test.ts`
Expected: FAIL — `stable-pending.ts` not found.

- [ ] **Step 3: Implement `src/renderer/src/streaming/stable-pending.ts`**

```ts
export interface SplitResult {
  stable: string
  pending: string
}

export function stableAndPending(raw: string): SplitResult {
  const lines = raw.split('\n')
  let inFence = false
  let openIndex = -1

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!inFence && /^:::(fork|diagram)\b/.test(line)) {
      inFence = true
      openIndex = i
    } else if (inFence && /^:::\s*$/.test(line)) {
      inFence = false
      openIndex = -1
    }
  }

  if (inFence && openIndex >= 0) {
    return {
      stable: lines.slice(0, openIndex).join('\n'),
      pending: lines.slice(openIndex).join('\n')
    }
  }
  return { stable: raw, pending: '' }
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/renderer/src/streaming/stable-pending.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/streaming/stable-pending.ts src/renderer/src/streaming/stable-pending.test.ts
git commit -m "feat(renderer): add streaming-tolerant split"
```

---

## Task 9: `useGeneration` hook

**Files:**

- Create: `src/renderer/src/streaming/useGeneration.ts`, `src/renderer/src/streaming/useGeneration.test.ts`

Subscribes to agent events, accumulates streamed text into `raw`, collects activities, and tracks status. One generation at a time, so events are not runId-filtered.

- [ ] **Step 1: Write the failing test**

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { useGeneration } from './useGeneration'
import type { AgentEventMessage, PlanfoldApi } from '@shared/ipc'

let emit: (message: AgentEventMessage) => void

beforeEach(() => {
  const api: Partial<PlanfoldApi> = {
    startGeneration: vi.fn().mockResolvedValue('run-1'),
    cancelGeneration: vi.fn().mockResolvedValue(undefined),
    onAgentEvent: (cb) => {
      emit = cb
      return () => {}
    }
  }
  ;(window as unknown as { planfold: Partial<PlanfoldApi> }).planfold = api
})

describe('useGeneration', () => {
  it('accumulates text and activities and ends on done', async () => {
    const { result } = renderHook(() => useGeneration())

    await act(async () => {
      await result.current.start({ task: 'plan it' })
    })
    expect(result.current.status).toBe('drafting')

    act(() => {
      emit({ runId: 'run-1', event: { type: 'text', text: '# A' } })
      emit({ runId: 'run-1', event: { type: 'text', text: ' B' } })
      emit({
        runId: 'run-1',
        event: { type: 'activity', activity: { tool: 'Read', kind: 'read', detail: 'a.ts' } }
      })
    })
    expect(result.current.raw).toBe('# A B')
    expect(result.current.activities).toHaveLength(1)

    act(() => emit({ runId: 'run-1', event: { type: 'done', ok: true } }))
    await waitFor(() => expect(result.current.status).toBe('done'))
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/renderer/src/streaming/useGeneration.test.ts`
Expected: FAIL — `useGeneration.ts` not found.

- [ ] **Step 3: Implement `src/renderer/src/streaming/useGeneration.ts`**

```ts
import { useCallback, useRef, useState } from 'react'
import type { Activity, AgentEvent, GenerateRequest } from '@shared/agent'

export type GenStatus = 'idle' | 'drafting' | 'done' | 'error'

export interface GenerationState {
  raw: string
  activities: Activity[]
  status: GenStatus
  start: (req: GenerateRequest) => Promise<void>
  cancel: () => void
}

export function useGeneration(): GenerationState {
  const [raw, setRaw] = useState('')
  const [activities, setActivities] = useState<Activity[]>([])
  const [status, setStatus] = useState<GenStatus>('idle')
  const runIdRef = useRef<string | null>(null)
  const unsubRef = useRef<(() => void) | null>(null)

  const cleanup = useCallback((): void => {
    unsubRef.current?.()
    unsubRef.current = null
  }, [])

  const apply = useCallback(
    (event: AgentEvent): void => {
      if (event.type === 'text') setRaw((r) => r + event.text)
      else if (event.type === 'activity') setActivities((a) => [...a, event.activity])
      else if (event.type === 'done') {
        setStatus('done')
        cleanup()
      } else if (event.type === 'error') {
        setStatus('error')
        cleanup()
      }
    },
    [cleanup]
  )

  const start = useCallback(
    async (req: GenerateRequest): Promise<void> => {
      setRaw('')
      setActivities([])
      setStatus('drafting')
      unsubRef.current = window.planfold.onAgentEvent(({ event }) => apply(event))
      runIdRef.current = await window.planfold.startGeneration(req)
    },
    [apply]
  )

  const cancel = useCallback((): void => {
    if (runIdRef.current) window.planfold.cancelGeneration(runIdRef.current)
    setStatus('idle')
    cleanup()
  }, [cleanup])

  return { raw, activities, status, start, cancel }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/renderer/src/streaming/useGeneration.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/streaming/useGeneration.ts src/renderer/src/streaming/useGeneration.test.ts
git commit -m "feat(renderer): add useGeneration hook"
```

---

## Task 10: LiveActivityCard

**Files:**

- Create: `src/renderer/src/components/LiveActivityCard.tsx`, `src/renderer/src/components/LiveActivityCard.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { LiveActivityCard } from './LiveActivityCard'
import type { Activity } from '@shared/agent'

const activities: Activity[] = [
  { tool: 'Grep', kind: 'grep', detail: 'getSession(' },
  { tool: 'Read', kind: 'read', detail: 'auth/session.ts' }
]

describe('LiveActivityCard', () => {
  it('renders nothing when there are no activities', () => {
    const { container } = render(<LiveActivityCard activities={[]} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows recent activity details with the last marked current', () => {
    render(<LiveActivityCard activities={activities} />)
    expect(screen.getByText('getSession(')).toBeInTheDocument()
    const current = screen.getByText('auth/session.ts').closest('.act')
    expect(current).toHaveClass('now')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/renderer/src/components/LiveActivityCard.test.tsx`
Expected: FAIL — `LiveActivityCard.tsx` not found.

- [ ] **Step 3: Implement `src/renderer/src/components/LiveActivityCard.tsx`**

```tsx
import type { Activity } from '@shared/agent'

export function LiveActivityCard({ activities }: { activities: Activity[] }): JSX.Element | null {
  if (activities.length === 0) return null
  const recent = activities.slice(-4)
  return (
    <div className="actcard">
      <div className="trail">
        {recent.map((activity, i) => (
          <div key={i} className={'act' + (i === recent.length - 1 ? ' now' : ' done')}>
            <span className="act-kind">{activity.kind}</span>
            <span className="act-detail">{activity.detail || activity.tool}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/renderer/src/components/LiveActivityCard.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/components/LiveActivityCard.tsx src/renderer/src/components/LiveActivityCard.test.tsx
git commit -m "feat(renderer): add LiveActivityCard"
```

---

## Task 11: DraftBar

**Files:**

- Create: `src/renderer/src/components/DraftBar.tsx`, `src/renderer/src/components/DraftBar.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { DraftBar } from './DraftBar'

describe('DraftBar', () => {
  it('shows a Stop button while drafting and calls onCancel', () => {
    const onCancel = vi.fn()
    render(<DraftBar status="drafting" model="claude-opus-4-8 · local" onCancel={onCancel} />)
    expect(screen.getByText('Drafting plan…')).toBeInTheDocument()
    expect(screen.getByText('claude-opus-4-8 · local')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect(onCancel).toHaveBeenCalled()
  })

  it('shows completion and hides Stop when done', () => {
    render(<DraftBar status="done" model="m" onCancel={() => {}} />)
    expect(screen.getByText('Draft complete')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull()
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/renderer/src/components/DraftBar.test.tsx`
Expected: FAIL — `DraftBar.tsx` not found.

- [ ] **Step 3: Implement `src/renderer/src/components/DraftBar.tsx`**

```tsx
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
        <button type="button" className="btn stop" onClick={onCancel}>
          Stop
        </button>
      )}
    </div>
  )
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/renderer/src/components/DraftBar.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/components/DraftBar.tsx src/renderer/src/components/DraftBar.test.tsx
git commit -m "feat(renderer): add DraftBar"
```

---

## Task 12: NewPlanComposer

**Files:**

- Create: `src/renderer/src/components/NewPlanComposer.tsx`, `src/renderer/src/components/NewPlanComposer.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { NewPlanComposer } from './NewPlanComposer'

describe('NewPlanComposer', () => {
  it('disables submit until there is a task and submits trimmed text', () => {
    const onSubmit = vi.fn()
    render(<NewPlanComposer onSubmit={onSubmit} />)
    const button = screen.getByRole('button', { name: 'Generate plan' })
    expect(button).toBeDisabled()

    fireEvent.change(screen.getByPlaceholderText(/Describe the task/), {
      target: { value: '  migrate auth  ' }
    })
    expect(button).toBeEnabled()
    fireEvent.click(button)
    expect(onSubmit).toHaveBeenCalledWith('migrate auth')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/renderer/src/components/NewPlanComposer.test.tsx`
Expected: FAIL — `NewPlanComposer.tsx` not found.

- [ ] **Step 3: Implement `src/renderer/src/components/NewPlanComposer.tsx`**

```tsx
import { useState } from 'react'

export function NewPlanComposer({ onSubmit }: { onSubmit: (task: string) => void }): JSX.Element {
  const [task, setTask] = useState('')
  const trimmed = task.trim()
  return (
    <div className="composer">
      <h2 className="composer-title">New plan</h2>
      <textarea
        className="composer-input"
        placeholder="Describe the task to plan…"
        value={task}
        onChange={(e) => setTask(e.target.value)}
      />
      <button
        type="button"
        className="composer-go"
        disabled={trimmed === ''}
        onClick={() => onSubmit(trimmed)}
      >
        Generate plan
      </button>
    </div>
  )
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/renderer/src/components/NewPlanComposer.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/components/NewPlanComposer.tsx src/renderer/src/components/NewPlanComposer.test.tsx
git commit -m "feat(renderer): add NewPlanComposer"
```

---

## Task 13: StreamingPlanView

**Files:**

- Create: `src/renderer/src/components/StreamingPlanView.tsx`, `src/renderer/src/components/StreamingPlanView.test.tsx`

Composes the stable parsed document, the typing tail for any half-written block, the activity card, and the draft bar.

- [ ] **Step 1: Write the failing test**

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { StreamingPlanView } from './StreamingPlanView'
import type { Activity } from '@shared/agent'

const activities: Activity[] = [{ tool: 'Read', kind: 'read', detail: 'a.ts' }]

describe('StreamingPlanView', () => {
  it('renders stable prose and keeps a half-written fork in the typing tail', () => {
    const raw = '# Title\n\nintro paragraph\n\n:::fork{q="Q?"}\n- option(id=a) A'
    render(
      <StreamingPlanView
        raw={raw}
        activities={activities}
        status="drafting"
        model="m"
        onCancel={() => {}}
      />
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Title' })).toBeInTheDocument()
    // the unterminated fork is shown as raw typing-tail text, not parsed into options
    expect(screen.getByText(/:::fork\{q="Q\?"\}/)).toBeInTheDocument()
    expect(screen.getByText('a.ts')).toBeInTheDocument()
    expect(screen.getByText('Drafting plan…')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/renderer/src/components/StreamingPlanView.test.tsx`
Expected: FAIL — `StreamingPlanView.tsx` not found.

- [ ] **Step 3: Implement `src/renderer/src/components/StreamingPlanView.tsx`**

```tsx
import type { Activity } from '@shared/agent'
import type { GenStatus } from '../streaming/useGeneration'
import { stableAndPending } from '../streaming/stable-pending'
import { PlanDocument } from './PlanDocument'
import { LiveActivityCard } from './LiveActivityCard'
import { DraftBar } from './DraftBar'

export function StreamingPlanView({
  raw,
  activities,
  status,
  model,
  onCancel
}: {
  raw: string
  activities: Activity[]
  status: GenStatus
  model: string
  onCancel: () => void
}): JSX.Element {
  const { stable, pending } = stableAndPending(raw)
  return (
    <div className="streaming">
      <PlanDocument raw={stable} onChange={() => {}} />
      {pending && (
        <pre className="typing-tail">
          {pending}
          <span className="cursor" />
        </pre>
      )}
      {status === 'drafting' && <LiveActivityCard activities={activities} />}
      <DraftBar status={status} model={model} onCancel={onCancel} />
    </div>
  )
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/renderer/src/components/StreamingPlanView.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/components/StreamingPlanView.tsx src/renderer/src/components/StreamingPlanView.test.tsx
git commit -m "feat(renderer): add StreamingPlanView"
```

---

## Task 14: App wiring + streaming styles

**Files:**

- Modify: `src/renderer/src/App.tsx`, `src/renderer/src/App.test.tsx`, `src/renderer/src/theme/global.css`

Adds a **New plan** button that opens the composer; submitting starts generation and shows the streaming view; on completion the plan is saved to the vault and opened normally.

- [ ] **Step 1: Append streaming styles to `src/renderer/src/theme/global.css`**

```css
.newplan {
  margin: 8px 6px 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border: 1px dashed var(--line);
  border-radius: 9px;
  color: var(--ink-soft);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  background: none;
  width: calc(100% - 12px);
  font-family: var(--ui);
}

.composer {
  max-width: 640px;
  margin: 60px auto;
  padding: 0 24px;
}
.composer-title {
  font-family: var(--read);
  font-size: 26px;
  margin: 0 0 16px;
}
.composer-input {
  width: 100%;
  min-height: 120px;
  padding: 14px;
  border: 1px solid var(--line);
  border-radius: 12px;
  font-family: var(--read);
  font-size: 16px;
  resize: vertical;
  background: #fff;
}
.composer-go {
  margin-top: 14px;
  font-family: var(--ui);
  font-size: 14px;
  font-weight: 500;
  padding: 10px 16px;
  border: none;
  border-radius: 10px;
  background: var(--accent);
  color: #fff;
  cursor: pointer;
}
.composer-go:disabled {
  opacity: 0.45;
  cursor: default;
}

.streaming {
  max-width: 720px;
  width: 100%;
  padding: 24px 28px 96px;
}
.typing-tail {
  font-family: var(--mono);
  font-size: 13px;
  color: #46413a;
  white-space: pre-wrap;
  background: #f6f4ef;
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 12px 14px;
  margin: 6px 0;
}
.cursor {
  display: inline-block;
  width: 2px;
  height: 15px;
  background: var(--accent);
  vertical-align: -2px;
  margin-left: 1px;
  animation: blink 1s steps(2) infinite;
}
@keyframes blink {
  50% {
    opacity: 0;
  }
}

.actcard {
  margin: 12px 0;
  border: 1px solid #e7e4f4;
  border-radius: 13px;
  background: linear-gradient(180deg, #fbfaff, #f6f4fe);
  padding: 13px 14px;
  max-width: 440px;
}
.trail {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.act {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}
.act.done {
  color: #9a958c;
}
.act.now {
  color: #37327a;
  font-weight: 500;
}
.act-kind {
  text-transform: uppercase;
  letter-spacing: 0.05em;
  font-size: 10px;
  opacity: 0.7;
}
.act-detail {
  font-family: var(--mono);
  font-size: 11px;
}

.draftbar {
  position: sticky;
  bottom: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 18px;
  padding: 9px 4px;
  border-top: 1px solid var(--line);
  background: var(--paper);
  font-size: 12px;
  color: var(--ink-soft);
}
.draftbar .g {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--doing);
}
.draft-label {
  flex: 0 0 auto;
}
.modelchip {
  margin-left: auto;
  font-family: var(--mono);
  font-size: 11px;
  color: #37327a;
  background: var(--accent-soft);
  border: 1px solid #ddd9f6;
  border-radius: 7px;
  padding: 3px 8px;
}
.btn.stop {
  font-family: var(--ui);
  font-size: 12px;
  font-weight: 500;
  padding: 5px 11px;
  border-radius: 8px;
  border: 1px solid #eccaca;
  background: #fff;
  color: #a23b3b;
  cursor: pointer;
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
    readPlan: vi.fn().mockResolvedValue('---\nstatus: todo\n---\n\n# My Plan\n'),
    writePlan: vi.fn().mockResolvedValue(undefined),
    startGeneration: vi.fn().mockResolvedValue('run-1'),
    cancelGeneration: vi.fn().mockResolvedValue(undefined),
    onAgentEvent: (cb) => {
      emit = cb
      return () => {}
    },
    savePlan: vi.fn().mockResolvedValue('/v/migrate-auth.md'),
    ...overrides
  }
  ;(window as unknown as { planfold: PlanfoldApi }).planfold = api
  return api
}

beforeEach(() => {
  installApi()
})

describe('App generation flow', () => {
  it('opens the composer, streams, and saves the plan on completion', async () => {
    const api = installApi()
    render(<App />)

    fireEvent.click(await screen.findByRole('button', { name: /New plan/ }))
    fireEvent.change(screen.getByPlaceholderText(/Describe the task/), {
      target: { value: 'migrate auth' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate plan' }))

    await waitFor(() =>
      expect(api.startGeneration).toHaveBeenCalledWith({ task: 'migrate auth', contextDir: '/v' })
    )

    act_emit({ runId: 'run-1', event: { type: 'text', text: '# Migrate auth\n' } })
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Migrate auth' })
    ).toBeInTheDocument()

    act_emit({ runId: 'run-1', event: { type: 'done', ok: true } })
    await waitFor(() =>
      expect(api.savePlan).toHaveBeenCalledWith('Migrate auth', '# Migrate auth\n')
    )
  })
})

// helper: wrap emit in React act() (function declaration is hoisted)
function act_emit(message: AgentEventMessage): void {
  act(() => emit(message))
}
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `npx vitest run src/renderer/src/App.test.tsx`
Expected: FAIL — `App` has no New plan / generation flow yet.

- [ ] **Step 4: Replace `src/renderer/src/App.tsx`**

```tsx
import { useCallback, useEffect, useState } from 'react'
import type { VaultEntry } from '@shared/ipc'
import { VaultTree } from './components/VaultTree'
import { PlanDocument } from './components/PlanDocument'
import { NewPlanComposer } from './components/NewPlanComposer'
import { StreamingPlanView } from './components/StreamingPlanView'
import { useGeneration } from './streaming/useGeneration'

type Mode = 'view' | 'compose' | 'stream'

function titleFromRaw(raw: string, fallback: string): string {
  const match = /^#\s+(.+)$/m.exec(raw)
  return match ? match[1].trim() : fallback
}

export default function App(): JSX.Element {
  const [vaultDir, setVaultDir] = useState<string | null>(null)
  const [entries, setEntries] = useState<VaultEntry[]>([])
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [raw, setRaw] = useState<string>('')
  const [mode, setMode] = useState<Mode>('view')
  const [task, setTask] = useState<string>('')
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

  // when a streaming run finishes, save it to the vault and open it
  useEffect(() => {
    if (mode !== 'stream' || gen.status !== 'done') return
    const title = titleFromRaw(gen.raw, task || 'Untitled plan')
    window.planfold.savePlan(title, gen.raw).then(async (path) => {
      await refresh()
      setSelectedPath(path)
      setRaw(gen.raw)
      setMode('view')
    })
  }, [mode, gen.status, gen.raw, task, refresh])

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

  const submitTask = async (t: string): Promise<void> => {
    setTask(t)
    setMode('stream')
    await gen.start({ task: t, contextDir: vaultDir ?? undefined })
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
        <VaultTree entries={entries} selectedPath={selectedPath} onSelect={openPlan} />
      </aside>
      <main className="stage">
        {mode === 'compose' && <NewPlanComposer onSubmit={submitTask} />}
        {mode === 'stream' && (
          <StreamingPlanView
            raw={gen.raw}
            activities={gen.activities}
            status={gen.status}
            model="claude-opus-4-8 · local"
            onCancel={gen.cancel}
          />
        )}
        {mode === 'view' &&
          (selectedPath ? (
            <PlanDocument raw={raw} onChange={onChange} />
          ) : (
            <div className="empty">Select a plan or start a new one.</div>
          ))}
      </main>
    </div>
  )
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `npx vitest run src/renderer/src/App.test.tsx`
Expected: PASS.

- [ ] **Step 6: Run the full suite + typecheck**

Run: `npm test && npm run typecheck`
Expected: all suites PASS; no type errors.

- [ ] **Step 7: Commit**

```bash
git add src/renderer/src/App.tsx src/renderer/src/App.test.tsx src/renderer/src/theme/global.css
git commit -m "feat(renderer): wire new-plan generation flow (compose -> stream -> save)"
```

---

## Task 15: Manual verification with the real `claude` CLI

**Files:** none (verification only)

Requires the `claude` CLI installed and authenticated (run `claude --version` first).

- [ ] **Step 1: Sanity-check the CLI stream format**

Run:

```bash
claude -p "Say hello in one short sentence." --output-format stream-json --verbose --include-partial-messages
```

Expected: newline-delimited JSON; you see `stream_event` lines with `content_block_delta` → `text_delta`, and a final `result` line. If field names differ from `src/main/agent/fixtures/sample-stream.jsonl`, update the fixture **and** `map.ts` together and re-run `npx vitest run src/main/agent/map.test.ts`.

- [ ] **Step 2: Launch the app**

Run: `npm run dev`
Expected: the Planfold window opens; choose the `examples/vault` folder if not already selected.

- [ ] **Step 3: Drive a real generation**

1. Click **+ New plan**.
2. Type a task, e.g., _"Plan adding a rate-limit middleware to the Express API."_
3. Click **Generate plan**.

Confirm:

- Prose streams into the document with the reading typography as the agent writes.
- A half-written `:::fork` (if any) appears in the monospace typing tail, then snaps into a rendered fork once closed.
- The **live activity card** shows tool activity (e.g., `read`/`grep` with a path) while drafting.
- The **draft bar** shows "Drafting plan…", the `claude-opus-4-8 · local` chip, and a **Stop** button.
- On completion, the bar reads "Draft complete", the plan is saved into the vault, appears in the tree, and opens in normal (editable) view.

- [ ] **Step 4: Verify persistence**

Open the newly created file under `examples/vault/` in a text editor.
Expected: it contains valid Planfold-format markdown (frontmatter + `#` title + any forks/tasks) — the same content that streamed on screen.

- [ ] **Step 5: Commit any fixture/mapper reconciliation from Step 1 (if needed)**

```bash
git add -A
git commit -m "chore(agent): reconcile stream fixture with live claude output"
```

(If Step 1 required no changes, skip this commit.)

---

## Self-Review

**Spec coverage (against §3 live-agent transparency, §6 Agent Runner, §7 PlanGenerationController/DraftBar):**

- Drive local `claude` CLI headlessly with streaming → Tasks 4, 6. ✓
- Normalized event stream (text/activity/done/error) decoupling renderer from backend → Tasks 1–2. ✓
- Stream text into the existing renderer as it writes → Tasks 9, 13, 14 (append to `raw`; `PlanDocument` re-parses). ✓
- Inline live activity (what it reads / tools called, with detail) → Tasks 2, 10, 13. ✓
- Tolerant incremental parsing (no broken mid-stream blocks) — flagged as the riskiest piece in the spec → Task 8. ✓
- DraftBar with model chip + stop → Tasks 11, 14. ✓
- New-plan composer + save to vault → Tasks 5, 6, 12, 14. ✓
- Live end-to-end verification against the real CLI → Task 15. ✓

**Deferred to Plan 4 / later (intentional):** repo/branch attachment as agent context (M2 uses the vault dir as `cwd`), select-text→ask, reconsider affordance, provenance gutter depth, multi-model/multi-backend config, git-backed versioning. Noted where relevant.

**Placeholder scan:** No TBD/TODO. Every code step is complete; the CLI flag set, event shapes, and tool names are the verified ones (Claude Code v2.1.186+). Task 15 Step 1 is an explicit reconciliation guard, not a placeholder. ✓

**Type consistency across tasks:** `AgentEvent` discriminants (`text`/`activity`/`done`/`error`) and `Activity` (`tool`/`kind`/`detail`) are defined once (Task 1) and used identically by `map.ts` (2), `runner.ts` (4), `useGeneration` (9), and the components (10–13). `PlanfoldApi` additions (Task 1) are implemented in preload (Task 7) and consumed in `useGeneration`/`App` (9, 14). `GenStatus` (`idle`/`drafting`/`done`/`error`) is shared by `useGeneration`, `DraftBar`, and `StreamingPlanView`. `startGeneration({ task, contextDir })` shape matches between `App` (14), `useGeneration` (9), preload (7), and the main handler (6). ✓
