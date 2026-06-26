# Plan 023: Codex CLI backend (`codex-cli` AgentBackend)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat d0a59c3..HEAD -- src/main/agent/ src/main/index.ts src/renderer/src/models.ts src/shared/agent.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> material mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: MED (spawns an external CLI; output shape verified against a fixture, not a live capture)
- **Depends on**: none (Plan 080's `AgentBackend` registry already shipped — `getBackend`/`registerBackend` exist on `main`)
- **Category**: feature (agent backend)
- **Planned at**: commit `d0a59c3`, 2026-06-26

> **⚠ This plan was rewritten on 2026-06-26.** The original `023-provider-
> registry-and-codex-runner.md` targeted a `src/shared/providers.ts` `Provider`
> registry keyed by a `provider` field. **The codebase chose a different
> abstraction:** the `AgentBackend` interface (`src/main/agent/backend.ts`) +
> `registry.ts`, keyed by `backendId`. Plans 080–083 shipped it (Claude CLI +
> Anthropic API backends). This rewrite re-targets the Codex work onto that
> shipped architecture. There is **no** `src/shared/providers.ts` and there
> will not be — do not create one. The companion API backend is Plan 085.

## Why this matters

Planfold can generate plans with two backends today — the local `claude` CLI
(`ClaudeCliBackend`) and the Anthropic Messages API (`AnthropicApiBackend`) —
both registered in `src/main/index.ts:67-69` and selectable from the Settings
"Backend" picker (`src/renderer/src/components/settings/SettingsView.tsx:271-278`).
Users who run OpenAI's **Codex CLI** (`codex`, installed via
`npm i -g @openai/codex`, authenticated with `codex login`) cannot use it.

This plan adds a third backend, `CodexCliBackend` (id `codex-cli`), that spawns
`codex exec --json` and normalizes its NDJSON event stream to the shared
`AgentEvent` vocabulary via a new `mapCodexEvent` mapper — exactly the shape
`ClaudeCliBackend` already uses. After this plan a user with Codex installed
picks "Codex CLI" in Settings and generates a plan with it. No API key is
involved (Codex uses its own local login), so this is the lighter of the two
Codex plans; Plan 085 adds the keyed **API** path.

## Current state

### The backend abstraction this plan implements — `src/main/agent/backend.ts`

```ts
export interface AgentHandle {
  cancel(): void
}

export interface AgentBackend {
  /** Stable identifier, e.g. 'claude-cli' | 'anthropic-api' | 'codex-cli' */
  readonly id: string
  /** Human-readable label for Settings UI */
  readonly label: string
  start(req: GenerateRequest, onEvent: (event: AgentEvent) => void): AgentHandle
}
```

Invariants the doc-comment states and this backend MUST honour: exactly one
terminal event (`done | error`) per run; no events after `cancel()`; `cancel()`
idempotent.

### The registry — `src/main/agent/registry.ts`

```ts
export function registerBackend(b: AgentBackend): void { registry.set(b.id, b) }
export function getBackend(id: string): AgentBackend { /* throws if unknown */ }
export const DEFAULT_BACKEND_ID = 'claude-cli'
```

### Where backends are registered + dispatched — `src/main/index.ts:67-111`

```ts
export function registerIpc(): void {
  registerBackend(new ClaudeCliBackend({ log: createFileLogger(app.getPath('logs')) }))
  registerBackend(new AnthropicApiBackend())
  // ... ipc handlers ...
  ipcMain.handle(IPC.startGeneration, async (_event, req: GenerateRequest) => {
    const backend = getBackend(req.backendId ?? DEFAULT_BACKEND_ID)
    // ... runId, handle = backend.start(req, ...) ...
  })
}
```

`req.backendId` already exists on `GenerateRequest` (`src/shared/agent.ts:27-28`):

```ts
export interface GenerateRequest {
  task: string
  mode?: GenerationMode
  currentPlan?: string
  model?: string
  effort?: Effort
  contextDirs?: string[]
  /** Which agent backend to run. Defaults to 'claude-cli' when omitted. */
  backendId?: string
}
```

**No change to `GenerateRequest` is needed.** A Codex request is just
`{ ..., backendId: 'codex-cli' }`.

### The CLI backend pattern to mirror — `src/main/agent/claude-cli-backend.ts`

```ts
export class ClaudeCliBackend implements AgentBackend {
  readonly id = 'claude-cli'
  readonly label = 'Claude CLI'
  constructor(private readonly deps: RunnerDeps = {}) {}
  start(req: GenerateRequest, onEvent: (event: AgentEvent) => void): AgentHandle {
    return runAgent(req, onEvent, this.deps)
  }
}
```

`ClaudeCliBackend` is a thin wrapper over `runAgent` (`runner.ts`).
`runAgent` is **Claude-specific** (it hardcodes `spawn('claude', …)` and
`mapClaudeEvent`), so this plan does **not** reuse it. Instead `CodexCliBackend`
contains its own spawn + stream loop, structured identically to `runAgent`'s
body but for `codex` + `mapCodexEvent`.

### The streaming plumbing to copy — `src/main/agent/runner.ts:73-144`

The relevant shape (line buffer, `settled` guard, stdout/stderr/close/error
handlers, `kill()` on cancel):

```ts
const buffer = createLineBuffer()         // push(chunk: string): string[]; flush(): string[]
let settled = false
let stderrBuf = ''
const settle = (event: AgentEvent): void => { if (settled) return; settled = true; onEvent(event) }
const handleLines = (lines: string[]): void => {
  for (const line of lines) {
    let json: unknown
    try { json = JSON.parse(line) } catch { continue }
    for (const event of mapClaudeEvent(json)) onEvent(event)   // <-- mapCodexEvent here
  }
}
child.stdout?.setEncoding('utf8')
child.stdout?.on('data', (chunk: string) => handleLines(buffer.push(chunk)))
child.stderr?.setEncoding('utf8')
child.stderr?.on('data', (chunk: string) => { stderrBuf += chunk; log('stderr', chunk.trim()) })
child.on('close', (code: number | null) => {
  handleLines(buffer.flush())
  if (code === 0) settle({ type: 'done', ok: true })
  else settle({ type: 'error', message: stderrBuf.trim() ? `Exit ${code}: ${stderrBuf.trim()}` : `Exit ${code}` })
})
child.on('error', (err: Error) => settle({ type: 'error', message: err.message }))
return { cancel: () => { settled = true; child.kill() } }
```

`runner.ts` also exports the two system-prompt contracts and the prompt builder
this backend reuses (`runner.ts:27-49`):

```ts
export const CREATE_CONTRACT = `You are Planfold's planning agent. ...`
export const REVISE_CONTRACT = `You are Planfold's plan editor. ...`
export function buildPrompt(req: GenerateRequest): string {
  if (req.mode === 'revise' && req.currentPlan) {
    return `${req.task}\n\n--- CURRENT PLAN (revise this; output the full updated plan) ---\n${req.currentPlan}`
  }
  return req.task
}
```

### The mapper pattern to mirror — `src/main/agent/map.ts`

`mapClaudeEvent(line: unknown): AgentEvent[]` returns `[]` on any line it does
not recognize (never throws). `ActivityKind` is the shared enum
(`src/shared/agent.ts:1`): `'read' | 'grep' | 'glob' | 'bash' | 'edit' | 'skill' | 'tool'`.
The new `mapCodexEvent` follows the same never-throw contract.

### The renderer backend list — `src/renderer/src/models.ts:13-18`

```ts
export const BACKENDS = [
  { id: 'claude-cli', label: 'Claude CLI' },
  { id: 'anthropic-api', label: 'Anthropic API' }
] as const

export const DEFAULT_BACKEND_ID = 'claude-cli'
```

The Settings "Backend" `SingleSelect` renders directly from `BACKENDS`
(`SettingsView.tsx:276`: `options={BACKENDS.map((b) => ({ value: b.id, label: b.label }))}`),
so adding one entry here is the entire UI change — no new component.

### Codex CLI facts (from openai/codex docs — the spawn-builder relies on these)

- **Binary**: `codex` (`npm i -g @openai/codex`).
- **Non-interactive run**: `codex exec "<prompt>"`.
- **`--json`** emits a JSON Lines (NDJSON) event stream on stdout. Documented
  event types: `thread.started`, `turn.started`, `item.started`,
  `item.completed`, `turn.completed`, `turn.failed`, `error`. Item types include
  `agent_message` (text), `reasoning` (thinking), `command_execution` (bash),
  plus `file_change` / `mcp_tool_call` / `web_search`.
- **`--sandbox read-only`**: the default, pinned so user config can't widen it
  (Planfold only plans, never edits).
- **`--skip-git-repo-check`**: REQUIRED — Planfold passes arbitrary vault
  folders that are usually not git repos; without it `codex exec` refuses to run.
- **Model**: `-m <MODEL>` / `--model <MODEL>`. Codex models are `gpt-…` ids
  (e.g. `gpt-5-codex`), NOT Claude ids. The app's `model` dropdown is Claude-only
  today, so this backend passes `--model` ONLY when the request's model id looks
  like a Codex/OpenAI model; otherwise it omits the flag and lets `codex` use its
  configured default (see Step 1, `codexModel`).
- **Effort**: `-c reasoning_effort=low|medium|high` (config override). Codex
  accepts only 3 levels; the app's `Effort` type has 5 (`low|medium|high|xhigh|max`),
  so `xhigh`/`max` clamp to `high`.

Sample NDJSON (documented shape — also the fallback fixture in Step 4):

```
{"type":"thread.started","thread_id":"0199a213-81c0-7800-8aa1-bbab2a035a53"}
{"type":"turn.started"}
{"type":"item.started","item":{"id":"item_1","type":"command_execution","command":"ls","status":"in_progress"}}
{"type":"item.completed","item":{"id":"item_3","type":"agent_message","text":"Repo contains docs and sdk directories."}}
{"type":"turn.completed","usage":{"input_tokens":24763,"output_tokens":122}}
```

### Repo conventions to match

- **Main-process imports are relative** (`../../shared/agent`), not aliased — see
  `claude-cli-backend.ts:3`.
- **No comments in source** beyond the existing contract block-strings
  (`CLAUDE.md` convention; `map.ts`/`claude-cli-backend.ts` have none).
- **Deps-injection test seam**: `RunnerDeps` (`runner.ts:38-42`) exposes
  `spawn` so tests pass a fake child. `CodexDeps` mirrors it.
- **Co-located Vitest tests** (`*.test.ts` next to source).
- **Errors never throw out of the backend** — non-zero exit / `turn.failed`
  become `{ type: 'error', message }`.

## Commands you will need

This project uses **pnpm** (`pnpm-lock.yaml`; `package.json` declares
`packageManager: pnpm@10.15.0`). Run from the repo root
`E:\development\projects\planfold`.

| Purpose   | Command          | Expected on success  |
| --------- | ---------------- | -------------------- |
| Typecheck | `pnpm typecheck` | exit 0, no errors    |
| Tests     | `pnpm test`      | all pass             |
| One file  | `pnpm test -- codex` | the new codex tests pass |
| Build     | `pnpm build`     | completes, no errors |

No new npm dependencies — this backend only spawns a CLI.

## Scope

**In scope** (the only files you may create or modify):

- `src/main/agent/map-codex.ts` (create — `mapCodexEvent`)
- `src/main/agent/map-codex.test.ts` (create)
- `src/main/agent/codex-cli-backend.ts` (create — the backend class)
- `src/main/agent/codex-cli-backend.test.ts` (create)
- `src/main/agent/fixtures/codex-stream.jsonl` (create — test fixture)
- `src/main/index.ts` (register the new backend — one import + one line)
- `src/renderer/src/models.ts` (add the `BACKENDS` entry — one line)
- `docs/plans/README.md` (update this plan's status row)

**Out of scope** (do NOT touch, even though they look related):

- `src/main/agent/runner.ts`, `claude-cli-backend.ts`, `map.ts`,
  `anthropic-*` — unchanged. Do not refactor `runAgent` to be "generic"; copy
  its loop into the Codex backend instead.
- `src/shared/agent.ts` — `backendId` already exists; no change.
- `src/main/secrets.ts` and any API-key code — Codex CLI uses local `codex
  login`, not a stored key. The keyed path is Plan 085.
- The Settings model dropdown (`MODELS`) — staying Claude-only is intentional
  here (see Maintenance notes). Only `BACKENDS` gains an entry.
- `src/shared/providers.ts` — does not exist; do NOT create it.

## Git workflow

- Branch: `advisor/023-codex-cli-backend`.
- Conventional commits, e.g. `feat(agent): add Codex CLI backend (codex exec --json)`.
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1 — Create the Codex backend `src/main/agent/codex-cli-backend.ts`

Create it with this exact shape. The `start()` body is `runAgent`'s streaming
loop (see Current state) with `codex` + `mapCodexEvent` substituted.

```ts
import { spawn as nodeSpawn } from 'child_process'
import type { AgentBackend, AgentHandle } from './backend'
import type { AgentEvent, GenerateRequest } from '../../shared/agent'
import { createLineBuffer } from './line-buffer'
import { mapCodexEvent } from './map-codex'
import { CREATE_CONTRACT, REVISE_CONTRACT, buildPrompt } from './runner'
import { noopLogger, type AgentLogger } from './log'

export interface CodexDeps {
  spawn?: typeof nodeSpawn
  contractContent?: string
  log?: AgentLogger
}

/** Pass --model only for Codex/OpenAI model ids; never a Claude id. */
export function codexModel(model?: string): string | undefined {
  if (!model) return undefined
  return /^(gpt|o\d|codex)/i.test(model) ? model : undefined
}

/** Codex accepts low|medium|high; clamp the app's 5-level Effort down. */
export function clampCodexEffort(effort?: string): 'low' | 'medium' | 'high' | undefined {
  if (effort === 'low' || effort === 'medium' || effort === 'high') return effort
  if (effort === 'xhigh' || effort === 'max') return 'high'
  return undefined
}

export function buildCodexArgs(req: GenerateRequest, contract: string): string[] {
  const prompt = contract ? `${contract}\n\n--- TASK ---\n${buildPrompt(req)}` : buildPrompt(req)
  const args = ['exec', '--json', '--sandbox', 'read-only', '--skip-git-repo-check', prompt]
  const model = codexModel(req.model)
  if (model) args.push('--model', model)
  const effort = clampCodexEffort(req.effort)
  if (effort) args.push('-c', `reasoning_effort=${effort}`)
  return args
}

export class CodexCliBackend implements AgentBackend {
  readonly id = 'codex-cli'
  readonly label = 'Codex CLI'

  constructor(private readonly deps: CodexDeps = {}) {}

  start(req: GenerateRequest, onEvent: (event: AgentEvent) => void): AgentHandle {
    const spawn = this.deps.spawn ?? nodeSpawn
    const log: AgentLogger = this.deps.log ?? noopLogger
    const contract =
      this.deps.contractContent ?? (req.mode === 'revise' ? REVISE_CONTRACT : CREATE_CONTRACT)
    const dirs = req.contextDirs ?? []
    const child = spawn('codex', buildCodexArgs(req, contract), {
      cwd: dirs[0] ?? process.cwd()
    })
    log('spawn', {
      backend: 'codex-cli',
      mode: req.mode ?? 'create',
      model: codexModel(req.model),
      effort: clampCodexEffort(req.effort),
      dirs,
      promptChars: buildPrompt(req).length
    })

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
        for (const event of mapCodexEvent(json)) {
          log('event', event.type)
          onEvent(event)
        }
      }
    }

    child.stdout?.setEncoding('utf8')
    child.stdout?.on('data', (chunk: string) => handleLines(buffer.push(chunk)))
    child.stderr?.setEncoding('utf8')
    child.stderr?.on('data', (chunk: string) => {
      stderrBuf += chunk
      log('stderr', chunk.trim())
    })
    child.on('close', (code: number | null) => {
      handleLines(buffer.flush())
      log('close', { code })
      if (code === 0) settle({ type: 'done', ok: true })
      else
        settle({
          type: 'error',
          message: stderrBuf.trim() ? `Exit ${code}: ${stderrBuf.trim()}` : `Exit ${code}`
        })
    })
    child.on('error', (err: Error) => {
      log('error', err.message)
      settle({ type: 'error', message: err.message })
    })

    return {
      cancel: () => {
        settled = true
        child.kill()
      }
    }
  }
}
```

Notes:

- The contract is **prepended** to the prompt (Codex has no
  `--append-system-prompt`); this is version-stable (no special flag).
- Extra context dirs beyond `dirs[0]` are **not** forwarded in v1 — `codex exec`
  runs with `cwd = dirs[0]` and its read-only sandbox. Multi-dir context is a
  deferred follow-up (see Maintenance notes); do not invent a `--add-dir` flag.
- `noopLogger`/`AgentLogger` come from `./log` (same as `runner.ts:5`).

**Verify**: `pnpm typecheck` → exit 0 (this will fail until Step 2 creates
`map-codex.ts`; run it after Step 2 if it errors only on the missing import).

### Step 2 — Create the event mapper `src/main/agent/map-codex.ts`

Translates `codex exec --json` NDJSON lines to `AgentEvent[]`. Never throws —
unknown lines return `[]` (mirrors `mapClaudeEvent`).

```ts
import type { ActivityKind, AgentEvent } from '../../shared/agent'

const KIND: Record<string, ActivityKind> = {
  command_execution: 'bash',
  file_change: 'edit',
  mcp_tool_call: 'tool',
  web_search: 'tool'
}

function activityKind(itemType: string): ActivityKind {
  return KIND[itemType] ?? 'tool'
}

interface CodexItem {
  type?: string
  text?: string
  command?: string
  path?: string
  tool?: string
}

function describeItem(item: CodexItem): string {
  if (typeof item.command === 'string') return item.command
  if (typeof item.path === 'string') return item.path
  if (typeof item.tool === 'string') return item.tool
  return ''
}

export function mapCodexEvent(line: unknown): AgentEvent[] {
  if (typeof line !== 'object' || line === null) return []
  const obj = line as Record<string, unknown>
  const t = obj.type as string | undefined

  if (t === 'turn.failed' || t === 'error') {
    const message = typeof obj.message === 'string' ? obj.message : 'Codex run failed'
    return [{ type: 'error', message }]
  }

  if (t === 'item.started' || t === 'item.completed') {
    const item = (obj.item ?? {}) as CodexItem
    if (item.type === 'agent_message' && typeof item.text === 'string') {
      // emit text on completed only (started carries no/partial text)
      return t === 'item.completed' ? [{ type: 'text', text: item.text }] : []
    }
    if (item.type === 'reasoning' && typeof item.text === 'string') {
      return t === 'item.completed' ? [{ type: 'thinking', text: item.text }] : []
    }
    if (
      item.type === 'command_execution' ||
      item.type === 'file_change' ||
      item.type === 'mcp_tool_call' ||
      item.type === 'web_search'
    ) {
      // one activity row per action, on started
      if (t === 'item.started') {
        return [
          {
            type: 'activity',
            activity: { tool: item.type, kind: activityKind(item.type), detail: describeItem(item) }
          }
        ]
      }
    }
  }

  return []
}
```

Design notes:

- `agent_message`/`reasoning` text is emitted on `item.completed` only — the
  fixture (Step 4) carries the full text there. If a real capture (Step 4 path
  6a) shows streamed partial text on a delta event instead, that is a STOP
  condition — report the fixture (the renderer expects whole-text events here,
  not deltas; Codex does not stream `agent_message` deltas in the documented
  `--json` shape).
- Activity fires on `item.started` so the UI shows the action as it begins.
- `command_execution` → `bash` kind so the existing inline-activity label works
  unchanged.

**Verify**: `pnpm typecheck` → exit 0.

### Step 3 — Verify the Codex CLI flag assumptions (only if `codex` is installed)

From a shell:

```
codex exec --help
```

Confirm each flag the spawn-builder emits exists and accepts the form used:

| Flag in `buildCodexArgs`              | Expected on `--help`                      |
| ------------------------------------- | ----------------------------------------- |
| `exec` subcommand                     | `codex exec [PROMPT]`                     |
| `--json`                              | boolean, "JSON Lines output"              |
| `--sandbox read-only`                 | `--sandbox <MODE>` with `read-only` valid |
| `--skip-git-repo-check`               | boolean                                   |
| `--model <MODEL>` (or `-m`)           | string                                    |
| `-c reasoning_effort=…` (or `--config`) | override form                           |

**If any flag is wrong**: fix ONLY `buildCodexArgs` in `codex-cli-backend.ts` to
match `--help`. Record the substitution in your final report. This is the one
place this plan allows behavior adjustment without a STOP — the flags are the
single externally-verified input.

**If `codex` is not installed**: skip this step. The Step 5 tests use a fake
spawn + the fixture, so the plan still verifies. Record "codex CLI not installed
locally; flag check deferred" in your final report.

**Verify**: `pnpm typecheck` → exit 0 after any substitution.

### Step 4 — Create the test fixture `src/main/agent/fixtures/codex-stream.jsonl`

**4a (preferred — real capture)**, only if `codex` is installed and logged in.
From a scratch directory **outside** the planfold repo:

```
codex exec --json --sandbox read-only --skip-git-repo-check "Write a 2-sentence plan to add a button." > codex-capture.jsonl
```

Copy it to `src/main/agent/fixtures/codex-stream.jsonl`. Replace any
`thread_id` / session-id values with the literal `"<redacted>"`. One JSON object
per line.

**4b (fallback — hand-built)**, if `codex` is unavailable. Create the file with
exactly:

```
{"type":"thread.started","thread_id":"<redacted>"}
{"type":"turn.started"}
{"type":"item.started","item":{"id":"item_1","type":"command_execution","command":"ls","status":"in_progress"}}
{"type":"item.completed","item":{"id":"item_1","type":"command_execution","command":"ls","status":"completed"}}
{"type":"item.completed","item":{"id":"item_2","type":"reasoning","text":"Considering the plan format."}}
{"type":"item.completed","item":{"id":"item_3","type":"agent_message","text":"# Add the button\n\nRender a `<Button>` in the header."}}
{"type":"turn.completed","usage":{"input_tokens":10,"output_tokens":20}}
```

The fallback must be replaced by a real capture (4a) before this ships to users
— record that as a follow-up in your final report. It is sufficient for the
unit tests.

**Verify**: `Test-Path src/main/agent/fixtures/codex-stream.jsonl` → `True`.

### Step 5 — Add the tests

**5a.** Create `src/main/agent/map-codex.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { mapCodexEvent } from './map-codex'
import type { AgentEvent } from '../../shared/agent'

const fixture = readFileSync(join(__dirname, 'fixtures/codex-stream.jsonl'), 'utf8')

describe('mapCodexEvent', () => {
  it('ignores non-object lines', () => {
    expect(mapCodexEvent(null)).toEqual([])
    expect(mapCodexEvent('string')).toEqual([])
  })

  it('maps an agent_message item.completed to a text event', () => {
    const line = JSON.parse(
      '{"type":"item.completed","item":{"id":"i","type":"agent_message","text":"hi"}}'
    )
    expect(mapCodexEvent(line)).toEqual([{ type: 'text', text: 'hi' }])
  })

  it('does NOT emit text on item.started for agent_message', () => {
    const line = JSON.parse(
      '{"type":"item.started","item":{"id":"i","type":"agent_message","text":"partial"}}'
    )
    expect(mapCodexEvent(line)).toEqual([])
  })

  it('maps a command_execution item.started to a bash activity', () => {
    const line = JSON.parse(
      '{"type":"item.started","item":{"id":"i","type":"command_execution","command":"ls"}}'
    )
    expect(mapCodexEvent(line)).toEqual([
      { type: 'activity', activity: { tool: 'command_execution', kind: 'bash', detail: 'ls' } }
    ])
  })

  it('maps turn.failed to an error event', () => {
    const line = JSON.parse('{"type":"turn.failed","message":"boom"}')
    expect(mapCodexEvent(line)).toEqual([{ type: 'error', message: 'boom' }])
  })

  it('parses every line of the captured fixture and yields at least one text event', () => {
    const events: AgentEvent[] = []
    for (const raw of fixture.split('\n')) {
      const trimmed = raw.trim()
      if (!trimmed) continue
      events.push(...mapCodexEvent(JSON.parse(trimmed)))
    }
    expect(events.some((e) => e.type === 'text')).toBe(true)
  })
})
```

**5b.** Create `src/main/agent/codex-cli-backend.test.ts`. Reuse the `fakeChild`
helper pattern from `runner.test.ts:6-20`.

```ts
import { describe, it, expect, vi } from 'vitest'
import { EventEmitter } from 'events'
import { CodexCliBackend, buildCodexArgs } from './codex-cli-backend'
import type { AgentEvent } from '../../shared/agent'

function fakeChild() {
  const child = new EventEmitter() as EventEmitter & {
    stdout: EventEmitter & { setEncoding: () => void }
    stderr: EventEmitter & { setEncoding: () => void }
    kill: () => void
  }
  const stdout = new EventEmitter() as EventEmitter & { setEncoding: () => void }
  stdout.setEncoding = () => {}
  child.stdout = stdout
  const stderr = new EventEmitter() as EventEmitter & { setEncoding: () => void }
  stderr.setEncoding = () => {}
  child.stderr = stderr
  child.kill = vi.fn()
  return child
}

describe('CodexCliBackend', () => {
  it('has the codex-cli id and label', () => {
    const b = new CodexCliBackend()
    expect(b.id).toBe('codex-cli')
    expect(b.label).toBe('Codex CLI')
  })

  it('spawns codex with exec/--json/read-only/skip-git-repo-check and cwd=dirs[0]', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    new CodexCliBackend({ spawn: spawn as never, contractContent: 'C' }).start(
      { task: 'T', contextDirs: ['/repo'], backendId: 'codex-cli' },
      () => {}
    )
    const [cmd, args, opts] = spawn.mock.calls[0]
    expect(cmd).toBe('codex')
    expect(args.slice(0, 5)).toEqual(['exec', '--json', '--sandbox', 'read-only', '--skip-git-repo-check'])
    const prompt = args[5]
    expect(prompt).toContain('C')
    expect(prompt).toContain('T')
    expect(opts).toEqual({ cwd: '/repo' })
  })

  it('clamps codex effort to high when xhigh is requested', () => {
    expect(buildCodexArgs({ task: 'T', effort: 'xhigh' }, 'C')).toContain('reasoning_effort=high')
  })

  it('omits --model for a Claude model id but passes Codex ids through', () => {
    expect(buildCodexArgs({ task: 'T', model: 'claude-opus-4-8' }, 'C')).not.toContain('--model')
    const codexArgs = buildCodexArgs({ task: 'T', model: 'gpt-5-codex' }, 'C')
    expect(codexArgs).toContain('--model')
    expect(codexArgs).toContain('gpt-5-codex')
  })

  it('maps an agent_message line to a text event and ends with done on close', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    const events: AgentEvent[] = []
    new CodexCliBackend({ spawn: spawn as never, contractContent: 'C' }).start(
      { task: 'T', backendId: 'codex-cli' },
      (e) => events.push(e)
    )
    child.stdout.emit(
      'data',
      '{"type":"item.completed","item":{"id":"i","type":"agent_message","text":"# Plan"}}\n'
    )
    child.emit('close', 0)
    expect(events).toContainEqual({ type: 'text', text: '# Plan' })
    expect(events[events.length - 1]).toEqual({ type: 'done', ok: true })
  })
})
```

**Verify**: `pnpm test -- codex` → all map-codex (6) + codex-cli-backend (5)
tests pass.

### Step 6 — Register the backend in `src/main/index.ts`

**6a.** Add the import near the existing backend imports (`index.ts:20-22`):

```ts
import { CodexCliBackend } from './agent/codex-cli-backend'
```

**6b.** Register it inside `registerIpc()` next to the others (`index.ts:68-69`):

```ts
  registerBackend(new ClaudeCliBackend({ log: createFileLogger(app.getPath('logs')) }))
  registerBackend(new AnthropicApiBackend())
  registerBackend(new CodexCliBackend({ log: createFileLogger(app.getPath('logs')) }))
```

(Pass the file logger like `ClaudeCliBackend` does so Codex runs are logged too.)

**Verify**: `pnpm typecheck` → exit 0; `pnpm build` → exit 0.

### Step 7 — Add the backend to the renderer picker — `src/renderer/src/models.ts`

Add one entry to `BACKENDS`:

```ts
export const BACKENDS = [
  { id: 'claude-cli', label: 'Claude CLI' },
  { id: 'anthropic-api', label: 'Anthropic API' },
  { id: 'codex-cli', label: 'Codex CLI' }
] as const
```

That is the entire UI change — the Settings "Backend" `SingleSelect`
(`SettingsView.tsx:271-278`) renders from `BACKENDS` automatically.

**Verify**: `pnpm typecheck` → exit 0. Then `pnpm test` → all pass (the existing
`SettingsView`/`models` tests do not assert the exact `BACKENDS` length, so they
stay green — confirm).

### Step 8 — Full verification

Run, in order:

```
pnpm typecheck
pnpm test
pnpm build
```

All three must succeed. `pnpm test` must show the prior suite **plus** the new
`map-codex` (6) and `codex-cli-backend` (5) tests, with no existing test
regressing.

## Test plan

- **`map-codex.test.ts`**: non-object guard; `agent_message` completed → text;
  `agent_message` started → no text; `command_execution` started → bash
  activity; `turn.failed` → error; fixture parses fully and yields a text event.
  Pattern source: `src/main/agent/map.test.ts` + the fixture-read style in any
  existing `*.test.ts` that reads `fixtures/`.
- **`codex-cli-backend.test.ts`**: id/label; spawn args + cwd; effort clamp;
  model gating (Claude id omitted, Codex id passed); end-to-end agent_message →
  text + done. Pattern source: `runner.test.ts` (`fakeChild` + `spawn.mock`).
- **No real-CLI integration test** — by design; the fake spawn + fixture is the
  contract, so the suite runs on any machine without `codex` installed.
- Verification: `pnpm test` → all pass including the 11 new tests; existing
  `runner.test.ts`, `map.test.ts`, `registry.test.ts`, `anthropic-*` stay green.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `src/main/agent/codex-cli-backend.ts`, `map-codex.ts`, and
      `fixtures/codex-stream.jsonl` exist with the shapes specified.
- [ ] `pnpm typecheck` exits 0.
- [ ] `pnpm test` exits 0; the new `map-codex` (6) and `codex-cli-backend` (5)
      tests exist and pass; the full prior suite stays green.
- [ ] `pnpm build` completes without errors.
- [ ] `getBackend('codex-cli')` resolves (the backend is registered in
      `index.ts`) — proven by `pnpm build` plus a grep:
      `grep -n "CodexCliBackend" src/main/index.ts` returns the import + the
      `registerBackend` call.
- [ ] `BACKENDS` in `src/renderer/src/models.ts` includes
      `{ id: 'codex-cli', label: 'Codex CLI' }`.
- [ ] `grep -rn "providers" src/shared` returns no new `providers.ts` module
      (the old approach was NOT revived).
- [ ] No files outside the in-scope list are modified (`git status`), except
      `docs/plans/README.md`.
- [ ] `docs/plans/README.md` status row for Plan 023 updated.
- [ ] Manual check (only if `codex` is installed + logged in): `pnpm dev`,
      Settings → Backend → "Codex CLI", generate a plan — the streaming panel
      renders Codex output. If not installed, skip and note it.

## STOP conditions

Stop and report back (do not improvise) if:

- The `AgentBackend`/`registry` excerpts in "Current state" do not match the
  live code at `src/main/agent/backend.ts` / `registry.ts` / `index.ts:67-111`
  (the architecture drifted since this plan was written).
- `runner.ts` no longer exports `CREATE_CONTRACT`, `REVISE_CONTRACT`, or
  `buildPrompt` (Step 1 imports them).
- `codex exec --help` (Step 3) shows a flag the builder relies on does not exist
  AND has no documented alternative — report the actual `--help` output.
- A real Codex capture (Step 4a) streams `agent_message` as incremental delta
  events rather than whole text on `item.completed` — the mapper would need a
  stateful accumulator; report the fixture and pause.
- A step's verification fails twice after a reasonable fix attempt.
- The work appears to require touching any file outside the in-scope list (e.g.
  you find yourself editing `GenerateRequest`, `runner.ts`, or creating
  `src/shared/providers.ts` — none should be necessary).

## Maintenance notes

- **Adding a fourth backend**: implement `AgentBackend`, register it in
  `index.ts`, add a `BACKENDS` entry. The registry does the rest — same recipe
  this plan follows.
- **Multi-dir context (deferred)**: this backend forwards only `dirs[0]` as
  `cwd`. If you later add extra context dirs, first confirm `codex exec`'s flag
  for it (do not assume `--add-dir`), add it to `buildCodexArgs`, and add a
  spawn-args test.
- **Codex models in the picker (deferred)**: the Settings `MODELS` dropdown is
  Claude-only, so a Codex run currently uses Codex's own default model
  (`codexModel` drops Claude ids). A future plan can make the model dropdown
  backend-aware (filter `MODELS` by selected backend, add `gpt-…` ids). That is
  the modern successor to the superseded Plan 025 — build it on `BACKENDS`/
  `backendId`, not on a `Provider` registry.
- **Mapper refinement**: if a future Codex `--json` version streams partial
  `agent_message` deltas, update `map-codex.ts` to emit on the delta event; the
  fixture "parses every line" test is the safety net.
- **Reviewer focus**: (1) exactly one terminal event and none after `cancel()`
  (the `settled` guard); (2) `mapCodexEvent` never throws on malformed input;
  (3) the fixture is committed and parsed by the test; (4) no Claude model id is
  ever passed to `codex` (the model-gating test is the guard).
- **Companion plan**: 085 adds the keyed **Codex API** backend (OpenAI Responses
  API). The two share nothing but the `AgentBackend` contract; they can land in
  either order.
