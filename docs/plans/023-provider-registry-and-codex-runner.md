# Plan 023: Provider registry + Codex runner (multi-provider backend)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat c7dd24c..HEAD -- src/main/agent/runner.ts src/main/agent/runner.test.ts src/main/agent/map.ts src/shared/agent.ts src/main/index.ts src/preload/index.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> material mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: MED
- **Depends on**: none
- **Category**: feature (backend / agent runner)
- **Planned at**: commit `c7dd24c`, 2026-06-25

## Why this matters

Planfold today spawns exactly one CLI — `claude` — via a hardcoded command
string in `src/main/agent/runner.ts:77`, and `mapClaudeEvent` is the only event
translator. The renderer's model list is Claude-only (`src/renderer/src/models.ts`).
The product direction (see `docs/to-do.md` line 5: "CLIs, API and models
integration configuration") calls for multiple providers.

This plan is the **backend half** of multi-provider support. It introduces a
`Provider` registry in `src/shared`, threads an optional `provider` field
through `GenerateRequest`, refactors the runner to **dispatch by provider**
(spawn the right binary, build the right CLI args, and route NDJSON lines
through the right event mapper), and adds **Codex** as the second provider
alongside Claude. Nothing user-visible changes here — the renderer keeps
sending Claude requests by default; plans 024 (status detection) and 025
(settings + picker UI) build on top of this. The existing Claude runner tests
must stay green unchanged because `provider` defaults to `'claude'`.

This plan deliberately stops at the runner boundary. It does **not** add UI,
IPC for status, settings storage, or enable/disable — those are 024 and 025.

## Current state

### File roles

| File                                         | Role                                                                                                                                           |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/main/agent/runner.ts`                   | Spawns the `claude` CLI, builds args, pipes stdout lines through `mapClaudeEvent`. **In scope** — refactor to dispatch by provider; add Codex. |
| `src/main/agent/runner.test.ts`              | Spawns a fake child, asserts args + mapped events. **In scope** — keep all existing Claude tests green; add Codex arg + mapping tests.         |
| `src/main/agent/map.ts`                      | `mapClaudeEvent(line) → AgentEvent[]`. **In scope** — leave its body intact; export it from the new providers module.                          |
| `src/shared/agent.ts`                        | Defines `GenerateRequest` (no `provider` field yet) and `AgentEvent`. **In scope** — add `provider?: ProviderId`.                              |
| `src/shared/providers.ts`                    | **CREATE.** The provider registry: `ProviderId`, `Provider`, `PROVIDERS`, plus per-provider spawn-builder + mapper wiring.                     |
| `src/main/agent/map-codex.ts`                | **CREATE.** `mapCodexEvent(line) → AgentEvent[]`.                                                                                              |
| `src/main/agent/fixtures/codex-stream.jsonl` | **CREATE.** A captured (or hand-built) sample of `codex exec --json` NDJSON used as the test fixture.                                          |
| `src/main/index.ts`                          | Passes `req` straight into `runAgent`. **Out of scope** — no change needed (`provider` rides along on `GenerateRequest`).                      |
| `src/preload/index.ts`                       | `startGeneration(req)` forwards `req`. **Out of scope**.                                                                                       |

### The current runner — `src/main/agent/runner.ts:34-77`

```ts
export interface RunnerDeps {
  spawn?: typeof nodeSpawn
  contractContent?: string
  log?: AgentLogger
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

export function runAgent(req, onEvent, deps = {}) {
  // ...
  const child = spawn('claude', buildArgs(req, contract), { cwd: dirs[0] ?? process.cwd() })
  // ... stdout → buffer → JSON.parse(line) → mapClaudeEvent(json) → onEvent
}
```

The mapper dispatch (`mapClaudeEvent(json)` at `runner.ts:97`) is the only
provider-specific call inside the stream loop. Everything else (line buffer,
`settled` guard, close/error handling) is provider-agnostic and must stay.

### `GenerateRequest` — `src/shared/agent.ts:20-27`

```ts
export interface GenerateRequest {
  task: string
  mode?: GenerationMode
  currentPlan?: string
  model?: string
  effort?: Effort
  contextDirs?: string[]
}
```

### Existing test contract (must remain green) — `src/main/agent/runner.test.ts:50-84`

```ts
it('passes base flags and uses the first context dir as cwd', () => {
  // ...
  runAgent({ task: 'T', contextDirs: ['/repo'] }, () => {}, { spawn, contractContent: 'C' })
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
```

These tests call `runAgent` with **no `provider`** and assert `cmd === 'claude'`.
The refactor must keep that true: `provider` defaults to `'claude'` and the
Claude spawn-builder must produce the **exact same** arg vector it does today.

### Codex CLI facts (authoritative, from openai/codex docs)

These are verified facts the Codex spawn-builder relies on:

- **Binary**: `codex` (installed via `npm i -g @openai/codex` or `brew install --cask codex`).
- **Non-interactive subcommand**: `codex exec "<prompt>"`.
- **Default sandbox is `read-only`** — matches our read-only planning need; we pass `--sandbox read-only` explicitly so behavior is pinned regardless of user config.
- **`--json`** switches stdout to a JSON Lines (NDJSON) stream of events. Documented event types: `thread.started`, `turn.started`, `item.started`, `item.completed`, `turn.completed`, `turn.failed`, `error`. Item types include `agent_message` (text), `reasoning` (thinking), `command_execution` (bash activity), plus file-change / MCP / web-search items.
- **`--skip-git-repo-check`** is REQUIRED — Planfold passes arbitrary vault folders that are usually not git repos; without this flag `codex exec` refuses to run.
- Sample NDJSON shape (from the official docs):
  ```
  {"type":"thread.started","thread_id":"0199a213-81c0-7800-8aa1-bbab2a035a53"}
  {"type":"turn.started"}
  {"type":"item.started","item":{"id":"item_1","type":"command_execution","command":"bash -lc ls","status":"in_progress"}}
  {"type":"item.completed","item":{"id":"item_3","type":"agent_message","text":"Repo contains docs, sdk, and examples directories."}}
  {"type":"turn.completed","usage":{"input_tokens":24763,"cached_input_tokens":24448,"output_tokens":122,"reasoning_output_tokens":0}}
  ```

Flags that are NOT documented on the page above and must be confirmed against
the installed CLI before relying on them (see Step 4's verification):

- Model selection: `-m <MODEL>` / `--model <MODEL>` (standard codex flag).
- Reasoning effort: `-c reasoning_effort=low|medium|high` (config override form).
- Working directory: `-C <DIR>` / `--cd <DIR>`.

### Repo conventions to match

- **Imports**: `src/shared/*` is imported via the `@shared/*` alias in the renderer, but the main process uses **relative** paths (`../../shared/agent`) — see `runner.ts:2`. Match the relative style in main-process files.
- **Spawn injection for tests**: `RunnerDeps.spawn` is the seam. Keep it; the new dispatch must still let tests pass a fake `spawn`.
- **No comments in source** per repo convention (`CLAUDE.md` and existing files). The `FORMAT_SPEC` / contract constants in `runner.ts:7-32` are the only block comments; do not add more.
- **Error handling**: the runner surfaces non-zero exit as `{ type:'error', message }` and never throws. Codex must do the same — `turn.failed` / non-zero exit + stderr is the error path.
- **Effort type**: `Effort = 'low'|'medium'|'high'|'xhigh'|'max'` (`src/shared/agent.ts:16`). Codex only accepts `low|medium|high`. The Codex spawn-builder must **clamp** `xhigh`/`max` down to `high` (do not pass them through; codex would reject).

## Commands you will need

This project uses **npm** (lockfile is `package-lock.json`). Run from the repo
root `E:\development\projects\planfold`.

| Purpose   | Command             | Expected on success  |
| --------- | ------------------- | -------------------- |
| Typecheck | `npm run typecheck` | exit 0, no errors    |
| Tests     | `npm test`          | all pass             |
| Build     | `npm run build`     | completes, no errors |

## Scope

**In scope** (the only files you may create or modify):

- `src/shared/providers.ts` (create)
- `src/shared/agent.ts` (add `provider?: ProviderId` to `GenerateRequest`)
- `src/main/agent/map-codex.ts` (create)
- `src/main/agent/fixtures/codex-stream.jsonl` (create)
- `src/main/agent/runner.ts` (dispatch by provider; move Claude spawn-builder into the registry)
- `src/main/agent/runner.test.ts` (add Codex tests; keep Claude tests green)
- `src/main/agent/map.ts` (unchanged body; ensure it is still exported and consumed via the registry)
- `docs/plans/README.md` (update this plan's status row)

**Out of scope** (do NOT touch, even though they look related):

- Any renderer file. `src/renderer/src/models.ts`, `Composer.tsx`, `settings/*`, `useSettings.ts`, `SettingsView.tsx` are all plan 025.
- Any IPC / preload / main-`index.ts` change beyond what's needed for the runner to compile. `GenerateRequest` gains an optional field, so existing callers stay valid without edits.
- Status detection (`provider installed?` / `logged in?`) — that is plan 024.
- The plan-format code under `src/shared/plan-format/`.
- `src/main/agent/line-buffer.ts`, `log.ts` — provider-agnostic, leave them.

## Git workflow

- Branch: `feat/provider-registry-codex-runner`
- Commit style: conventional commits (matches `git log`, e.g.
  `feat(agent): add provider registry and Codex runner`).
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1 — Create `src/shared/providers.ts`

This is the one new shared module that both the runner (main) and the future
settings/picker (renderer, plan 025) import. It defines the provider identity
and the per-provider **spawn plan** + **event mapper** wiring. Mappers live
next to the runner (main-side) and are registered into the registry from the
runner entrypoint to keep `src/shared` free of Node-only imports.

Create with exactly this shape:

```ts
export type ProviderId = 'claude' | 'codex'

export interface ModelOption {
  id: string
  label: string
}

export interface ProviderSpawnPlan {
  command: string
  args: string[]
  cwd: string
}

export interface Provider {
  id: ProviderId
  label: string
  binary: string
  models: ModelOption[]
}

export const PROVIDER_MODELS: Record<ProviderId, ModelOption[]> = {
  claude: [
    { id: 'claude-opus-4-8', label: 'Opus 4.8' },
    { id: 'claude-sonnet-4-6', label: 'Sonnet 4.6' },
    { id: 'claude-haiku-4-5-20251001', label: 'Haiku 4.5' }
  ],
  codex: [
    { id: 'gpt-5-codex', label: 'GPT-5 Codex' },
    { id: 'gpt-5.1', label: 'GPT-5.1' },
    { id: 'gpt-5', label: 'GPT-5' }
  ]
}

export const PROVIDERS: Record<ProviderId, Provider> = {
  claude: {
    id: 'claude',
    label: 'Claude',
    binary: 'claude',
    models: PROVIDER_MODELS.claude
  },
  codex: {
    id: 'codex',
    label: 'Codex',
    binary: 'codex',
    models: PROVIDER_MODELS.codex
  }
}

export const PROVIDER_LIST: Provider[] = [PROVIDERS.claude, PROVIDERS.codex]

export const DEFAULT_PROVIDER: ProviderId = 'claude'

export function getProvider(id: ProviderId | undefined): Provider {
  return PROVIDERS[id ?? DEFAULT_PROVIDER]
}
```

Notes for the executor:

- The registry intentionally carries **no per-provider effort list**. Effort
  is a property of the request (`GenerateRequest.effort`, the shared 5-level
  `Effort` type from `src/shared/agent.ts:16`), not of the provider. Claude
  accepts all 5; Codex accepts only `low|medium|high` and the Codex
  spawn-builder clamps `xhigh`/`max` → `high` (Step 3c). The renderer's effort
  control always shows the global 5 levels (plan 025) — do not re-introduce a
  per-provider effort list.
- The Codex `models` list is the best-known default as of 2026-06. If `npm run typecheck` is happy, the labels are fine; the IDs are only used as opaque strings passed to the CLI. (Verified flag/ID confirmation happens in Step 4.)
- Do **not** import anything Node-only here. The registry is data + types. The mapper wiring is added in Step 3, in the runner.

**Verify**: `npm run typecheck` → exit 0 (confirms the new file compiles and the alias-less relative imports are correct).

### Step 2 — Add `provider` to `GenerateRequest`

In `src/shared/agent.ts`, extend the interface (lines 20-27):

```ts
import type { ProviderId } from './providers'

export interface GenerateRequest {
  task: string
  mode?: GenerationMode
  currentPlan?: string
  provider?: ProviderId
  model?: string
  effort?: Effort
  contextDirs?: string[]
}
```

`src/shared/agent.ts` and `src/shared/providers.ts` now reference each other
(agent imports the type, providers does not import agent). That is a one-way
edge — fine.

**Verify**: `npm run typecheck` → exit 0.

### Step 3 — Refactor `runner.ts` to dispatch by provider

The goal: keep the Claude arg vector **byte-identical** to today (so
`runner.test.ts:50-84` stays green), but route through a per-provider
spawn-builder selected from the registry.

**3a.** Add imports at the top of `src/main/agent/runner.ts` (alongside the
existing `import { mapClaudeEvent } from './map'`):

```ts
import type { ProviderId, ProviderSpawnPlan } from '../../shared/providers'
import { getProvider } from '../../shared/providers'
import { mapCodexEvent } from './map-codex'
```

**3b.** Rename `buildArgs` → `buildClaudePlan` and change its return type to
`ProviderSpawnPlan`. Move the binary name out of the `spawn` call and into the
plan. Concretely, replace the existing `buildArgs` function with:

```ts
function buildClaudePlan(req: GenerateRequest, contract: string): ProviderSpawnPlan {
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
  return { command: 'claude', args, cwd: dirs[0] ?? process.cwd() }
}
```

This is the same logic, just packaged. The existing test asserts
`args.slice(0, 12)` equals the exact vector and `opts === { cwd: '/repo' }` —
both still hold.

**3c.** Add the Codex spawn-builder right below it:

```ts
function buildCodexPlan(req: GenerateRequest, contract: string): ProviderSpawnPlan {
  const dirs = req.contextDirs ?? []
  const prompt = contract ? `${contract}\n\n--- TASK ---\n${buildPrompt(req)}` : buildPrompt(req)
  const args = ['exec', '--json', '--sandbox', 'read-only', '--skip-git-repo-check', prompt]
  if (req.model) args.push('--model', req.model)
  if (req.effort) {
    const level: 'low' | 'medium' | 'high' =
      req.effort === 'xhigh' || req.effort === 'max' ? 'high' : req.effort
    args.push('-c', `reasoning_effort=${level}`)
  }
  if (dirs[0]) {
    args.push('-C')
    args.push(dirs[0])
  }
  for (let i = 1; i < dirs.length; i++) {
    args.push('--add-dir')
    args.push(dirs[i])
  }
  return { command: 'codex', args, cwd: dirs[0] ?? process.cwd() }
}
```

Why this shape:

- Codex has no `--append-system-prompt`. We prepend the contract to the prompt
  text (same place the current plan goes for revise mode). This is the most
  version-stable choice — it depends on no codex-specific system-prompt flag.
- `--sandbox read-only` is the default but pinned so user config cannot widen it.
- `--skip-git-repo-check` is mandatory for non-repo vault folders.
- Effort is clamped to codex's `low|medium|high`. `xhigh`/`max` collapse to `high`.
- Extra context dirs (`--add-dir`) is a documented codex flag; confirm in Step 4.

**3d.** Add a dispatch map and a mapper registry just above `runAgent`:

```ts
const SPAWN_BUILDERS: Record<
  ProviderId,
  (req: GenerateRequest, contract: string) => ProviderSpawnPlan
> = {
  claude: buildClaudePlan,
  codex: buildCodexPlan
}

type EventMapper = (line: unknown) => AgentEvent[]
const EVENT_MAPPERS: Record<ProviderId, EventMapper> = {
  claude: mapClaudeEvent,
  codex: mapCodexEvent
}
```

**3e.** Rewrite the body of `runAgent` to use the dispatch. The only lines that
change are the spawn call and the mapper call. Replace:

```ts
const child = spawn('claude', buildArgs(req, contract), { cwd: dirs[0] ?? process.cwd() })
```

with:

```ts
const provider = getProvider(req.provider)
const plan = SPAWN_BUILDERS[provider.id](req, contract)
const mapEvent = EVENT_MAPPERS[provider.id]
const child = spawn(plan.command, plan.args, { cwd: plan.cwd })
```

And inside `handleLines`, replace `for (const event of mapClaudeEvent(json))`
with `for (const event of mapEvent(json))`. Leave the `log('spawn', ...)`
line as-is — it logs `req.model`, `req.effort`, `req.contextDirs`; you may
add `provider: provider.id` to that payload if you wish, but it is not required.

**Verify**: `npm run typecheck` → exit 0. Then `npm test -- runner` → the
existing 6 tests pass unchanged (they call `runAgent` without `provider`, which
defaults to claude; the spawn plan is identical).

### Step 4 — Verify the Codex CLI flag assumptions

Before writing the Codex mapper tests, confirm the flags the spawn-builder
emits are accepted by an installed `codex`. From a shell:

```
codex exec --help
```

(If `codex` is not installed, skip this step — the mapper tests in Step 6 use
the fixture, not a real spawn, so the plan still verifies. Record "codex CLI
not installed locally; flag check deferred" in your final report.)

Confirm each of these is listed and accepts the form the spawn-builder uses:

| Flag in spawn-builder                   | Expected form on `--help`                 |
| --------------------------------------- | ----------------------------------------- |
| `exec` subcommand                       | `codex exec [PROMPT]`                     |
| `--json`                                | boolean flag, "JSON Lines output"         |
| `--sandbox read-only`                   | `--sandbox <MODE>` with `read-only` valid |
| `--skip-git-repo-check`                 | boolean flag                              |
| `--model <MODEL>` (or `-m`)             | string flag                               |
| `-c reasoning_effort=…` (or `--config`) | override form                             |
| `-C <DIR>` / `--cd <DIR>`               | string flag                               |
| `--add-dir <DIR>`                       | repeatable string flag                    |

**If any flag is wrong**: fix ONLY `buildCodexPlan` in `runner.ts` to match
what `--help` documents. Do not change `buildClaudePlan` or the dispatch. Note
the substitution in your final report. This is the one place this plan lets you
adjust behavior without hitting a STOP condition — because the flags are the
single externally-verified input.

**Verify**: re-run `npm run typecheck` after any substitution → exit 0.

### Step 5 — Create the Codex event mapper `src/main/agent/map-codex.ts`

This translates `codex exec --json` NDJSON lines into the shared `AgentEvent`
shape. It must never throw — bad lines return `[]` (mirror `mapClaudeEvent`'s
guard at `map.ts:36-37`).

Create:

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

function describeItem(item: Record<string, unknown>): string {
  if (typeof item['command'] === 'string') return String(item['command'])
  if (typeof item['path'] === 'string') return String(item['path'])
  if (typeof item['tool'] === 'string') return String(item['tool'])
  return ''
}

interface CodexItem {
  type: string
  text?: string
  command?: string
  path?: string
  tool?: string
  status?: string
}

export function mapCodexEvent(line: unknown): AgentEvent[] {
  if (typeof line !== 'object' || line === null) return []
  const obj = line as Record<string, any>
  const t = obj.type as string | undefined

  if (t === 'turn.failed' || t === 'error') {
    const message = typeof obj.message === 'string' ? obj.message : 'Codex turn failed'
    return [{ type: 'error', message }]
  }

  if (t === 'item.started' || t === 'item.completed') {
    const item = (obj.item ?? {}) as CodexItem
    if (item.type === 'agent_message' && typeof item.text === 'string') {
      return [{ type: 'text', text: item.text }]
    }
    if (item.type === 'reasoning' && typeof item.text === 'string') {
      return [{ type: 'thinking', text: item.text }]
    }
    if (
      item.type === 'command_execution' ||
      item.type === 'file_change' ||
      item.type === 'mcp_tool_call' ||
      item.type === 'web_search'
    ) {
      if (t === 'item.started') {
        return [
          {
            type: 'activity',
            activity: {
              tool: item.type,
              kind: activityKind(item.type),
              detail: describeItem(item as Record<string, unknown>)
            }
          }
        ]
      }
    }
  }

  return []
}
```

Design notes (read before deviating):

- `agent_message` text is emitted for BOTH `item.started` and `item.completed`
  because the captured fixture may carry the full text on `completed` only, or
  stream it across both. The Step 6 fixture-capture decides whether this causes
  duplication. **If the captured fixture shows partial text on `item.started`
  and full text on `item.completed`**, change the mapper to emit text ONLY on
  `item.completed` for `agent_message`. That refinement is allowed without a
  STOP (it is matching real output, same rationale as Step 4).
- Activity events fire on `item.started` only (one activity row per action),
  mirroring how Claude emits one `tool_use` block per action.
- `command_execution` maps to the existing `bash` kind so the existing
  `.inline-activity` UI label works without renderer changes.
- `turn.failed` / `error` map to `{ type:'error' }`. The runner's close handler
  is the other error path; either is fine — `settle()` is idempotent.

**Verify**: `npm run typecheck` → exit 0.

### Step 6 — Capture the Codex fixture and write it to disk

The fixture is what makes the mapper tests honest. Two paths:

**6a (preferred — real capture).** If `codex` is installed and logged in, run
from any scratch git repo (NOT the planfold repo — keep scratch output out of
the working tree):

```
codex exec --json --sandbox read-only --skip-git-repo-check "Write a 2-sentence plan to add a button." > codex-capture.jsonl
```

Copy the resulting `codex-capture.jsonl` to
`src/main/agent/fixtures/codex-stream.jsonl`. Trim or redact any
`thread_id` / session IDs — replace their values with the literal `"<redacted>"`
string. The file is JSONL: one JSON object per line.

**6b (fallback — hand-built).** If `codex` is not available, create
`src/main/agent/fixtures/codex-stream.jsonl` with this exact content (derived
from the documented sample shape in openai/codex docs):

```
{"type":"thread.started","thread_id":"<redacted>"}
{"type":"turn.started"}
{"type":"item.started","item":{"id":"item_1","type":"command_execution","command":"ls","status":"in_progress"}}
{"type":"item.completed","item":{"id":"item_1","type":"command_execution","command":"ls","status":"completed"}}
{"type":"item.completed","item":{"id":"item_2","type":"reasoning","text":"Considering the plan format."}}
{"type":"item.completed","item":{"id":"item_3","type":"agent_message","text":"# Add the button\n\nRender a `<Button>` in the header."}}
{"type":"turn.completed","usage":{"input_tokens":10,"output_tokens":20,"reasoning_output_tokens":0}}
```

The fallback fixture must be replaced by a real capture (6a) before this
provider ships to users — record that as a follow-up in your final report. It
is sufficient for the unit tests in Step 7.

**Verify**: `Test-Path src/main/agent/fixtures/codex-stream.jsonl` → True. The
file must parse line-by-line as JSON (the tests will confirm).

### Step 7 — Add Codex mapper + runner tests

**7a.** Create `src/main/agent/map-codex.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { mapCodexEvent } from './map-codex'
import type { AgentEvent } from '../../shared/agent'

// `__dirname` works here because vitest transforms the test file the same way
// it does for the existing `src/main/agent/map.test.ts:6` (same fixture pattern).
const fixture = readFileSync(join(__dirname, 'fixtures/codex-stream.jsonl'), 'utf8')

describe('mapCodexEvent', () => {
  it('ignores non-object lines', () => {
    expect(mapCodexEvent(null)).toEqual([])
    expect(mapCodexEvent('string')).toEqual([])
  })

  it('maps an agent_message item to a text event', () => {
    const line = JSON.parse(
      '{"type":"item.completed","item":{"id":"i","type":"agent_message","text":"hi"}}'
    )
    expect(mapCodexEvent(line)).toEqual([{ type: 'text', text: 'hi' }])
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

  it('parses every line of the captured fixture without throwing', () => {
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

**Verify**: `npm test -- map-codex` → 5 tests pass.

**7b.** Add Codex runner tests to `src/main/agent/runner.test.ts` (append
inside the existing `describe('runAgent', …)` block). They reuse the `fakeChild`
helper already defined at the top of that file.

```ts
it('spawns codex with exec, --json, read-only sandbox, and skip-git-repo-check when provider=codex', () => {
  const child = fakeChild()
  const spawn = vi.fn().mockReturnValue(child)
  runAgent({ task: 'T', provider: 'codex', contextDirs: ['/repo'] }, () => {}, {
    spawn: spawn as never,
    contractContent: 'C'
  })
  const [cmd, args, opts] = spawn.mock.calls[0]
  expect(cmd).toBe('codex')
  expect(args).toEqual(
    expect.arrayContaining(['exec', '--json', '--sandbox', 'read-only', '--skip-git-repo-check'])
  )
  const prompt = args[args.indexOf('exec') + 5]
  expect(prompt).toContain('C')
  expect(prompt).toContain('T')
  expect(opts).toEqual({ cwd: '/repo' })
})

it('clamps codex effort to high when xhigh is requested', () => {
  const child = fakeChild()
  const spawn = vi.fn().mockReturnValue(child)
  runAgent({ task: 'T', provider: 'codex', effort: 'xhigh' }, () => {}, {
    spawn: spawn as never,
    contractContent: 'C'
  })
  const args = spawn.mock.calls[0][1] as string[]
  expect(args).toContain('reasoning_effort=high')
})

it('maps codex item.completed agent_message to a text event', () => {
  const child = fakeChild()
  const spawn = vi.fn().mockReturnValue(child)
  const events: AgentEvent[] = []
  runAgent({ task: 'T', provider: 'codex' }, (e) => events.push(e), {
    spawn: spawn as never,
    contractContent: 'C'
  })
  child.stdout.emit(
    'data',
    '{"type":"item.completed","item":{"id":"i","type":"agent_message","text":"# Plan"}}\n'
  )
  child.emit('close', 0)
  expect(events).toContainEqual({ type: 'text', text: '# Plan' })
  expect(events[events.length - 1]).toEqual({ type: 'done', ok: true })
})
```

**Verify**: `npm test -- runner` → 9 tests pass (6 existing Claude + 3 new
Codex). Critically, the existing Claude test at `runner.test.ts:50-66` still
asserts `cmd === 'claude'` and the exact 12-element arg vector — it must stay
green with zero edits.

### Step 8 — Full verification

Run, in order:

```
npm run typecheck
npm test
npm run build
```

All three must succeed. `npm test` must show the prior tests **plus** the new
`map-codex` (5) and Codex `runner` (3) tests — no existing test regresses.

## Test plan

- **`map-codex.test.ts`** (Step 7a): non-object guard, agent_message → text,
  command_execution → bash activity, turn.failed → error, fixture-parse-all.
  Pattern source: existing `src/main/agent/map.test.ts` if present, else
  mirror the style of `runner.test.ts`.
- **`runner.test.ts` additions** (Step 7b): Codex spawn args + cwd, effort
  clamping, end-to-end Codex event mapping through `runAgent`. Pattern source:
  the existing `fakeChild()` + `spawn.mock` pattern at `runner.test.ts:6-20`.
- **No regression**: the 6 existing Claude runner tests must pass unchanged —
  they are the proof that the refactor preserved Claude behavior.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `src/shared/providers.ts`, `src/main/agent/map-codex.ts`, and
      `src/main/agent/fixtures/codex-stream.jsonl` exist with the shapes
      specified.
- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` exits 0; the new `map-codex` (5) and Codex `runner` (3) tests
      exist and pass; the existing 6 Claude `runner` tests pass with **no edits
      to their assertions**.
- [ ] `npm run build` completes without errors.
- [ ] `GenerateRequest` has a `provider?: ProviderId` field; existing callers
      in `src/main/index.ts` and `src/preload/index.ts` compile unchanged.
- [ ] `grep -n "mapClaudeEvent" src/main/agent/runner.ts` returns matches only
      inside the `EVENT_MAPPERS` registry (no direct call in the stream loop).
- [ ] The Claude spawn plan produces the same first-12-arg vector as before
      (the `runner.test.ts:50-66` assertion is the guard).
- [ ] No files outside the in-scope list are modified (`git status`), except
      `docs/plans/README.md`.
- [ ] `docs/plans/README.md` status row for Plan 023 updated.
- [ ] Manual check (only if `codex` is installed): `npm run dev`, and from a
      devtools console trigger a generation with `provider:'codex'` — the
      streaming panel renders Codex output. If `codex` is not installed, skip
      and note it.

## STOP conditions

Stop and report back (do not improvise) if:

- The code at `runner.ts:34-77`, `runner.ts:97`, or `agent.ts:20-27` does not
  match the "Current state" excerpts (the files have drifted past `c7dd24c`).
- The existing Claude test `passes base flags and uses the first context dir as
cwd` (`runner.test.ts:50-66`) fails after Step 3 and cannot be fixed without
  changing its assertions — the whole point of the refactor is to keep it green.
- `codex exec --help` (Step 4) shows a flag the spawn-builder relies on does
  not exist OR uses a different form, AND there is no documented alternative —
  report the actual `--help` output so the plan can be amended.
- The captured Codex fixture (Step 6) shows an event shape fundamentally
  different from the documented one (e.g. agent text arrives as a nested
  streaming payload, not as `item.text`), such that `map-codex.ts` would need a
  stateful accumulator — report the fixture and pause.
- A step's verification fails twice after a reasonable fix attempt.
- The work appears to require touching any file outside the in-scope list.

## Maintenance notes

- **Adding a third provider** (e.g. Gemini CLI): add an entry to `ProviderId`,
  `PROVIDER_MODELS`, `PROVIDERS`, `PROVIDER_LIST`; add a `buildGeminiPlan` in
  the runner; register it in `SPAWN_BUILDERS` and `EVENT_MAPPERS`; add a mapper
  file. Nothing else in the runner changes — that is the point of the registry.
- **Mapper refinement**: if a future Codex version streams partial
  `agent_message` deltas (Claude-style), update `map-codex.ts` to emit on the
  delta event and drop the `item.completed` text emission. The fixture test
  (Step 7a, "parses every line… without throwing") is the safety net.
- **Effort semantics**: Claude accepts 5 levels; Codex accepts 3. The
  spawn-builder is the only place that translates. Do not push provider-specific
  effort validation into the renderer — keep the shared `Effort` type as-is.
- **Reviewer focus**: (1) Claude spawn arg vector is byte-identical to
  pre-refactor (the unchanged test is the proof); (2) no Node-only import in
  `src/shared/providers.ts`; (3) the Codex mapper never throws on malformed
  input; (4) the fixture is committed and parsed by the test.
