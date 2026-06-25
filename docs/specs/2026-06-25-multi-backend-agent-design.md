# Multi-backend agent design spike

> **Status:** spike complete · **Date:** 2026-06-25 · **Plan:** 051
> **Scope:** design doc + interface extraction + throwaway prototype findings.
> The full API adapter implementation is deferred to a follow-on build plan.

---

## 1. Current backend coupling inventory

This section records every `claude`-specific assumption in the live code
(audit run against commit `HEAD` on the `advisor/051-multi-backend-spike`
branch, all paths relative to repo root).

### 1a. Argv construction — `src/main/agent/runner.ts`

| Concern                 | Location          | Detail                                                                                 |
| ----------------------- | ----------------- | -------------------------------------------------------------------------------------- |
| Hard-coded binary name  | `runner.ts:77`    | `spawn('claude', …)`                                                                   |
| Output format flag      | `runner.ts:54`    | `--output-format stream-json` — claude-specific flag                                   |
| Verbose streaming flag  | `runner.ts:55`    | `--verbose` — claude CLI flag                                                          |
| Partial messages flag   | `runner.ts:56`    | `--include-partial-messages` — claude CLI flag                                         |
| Permission mode         | `runner.ts:57`    | `--permission-mode dontAsk` — claude CLI flag                                          |
| Tool allowlist          | `runner.ts:58`    | `--allowedTools Read,Grep,Glob` — claude CLI flag                                      |
| System prompt injection | `runner.ts:59`    | `--append-system-prompt` — claude CLI flag                                             |
| Model flag              | `runner.ts:61`    | `--model` flag name is claude-specific (though the value comes from `GenerateRequest`) |
| Effort flag             | `runner.ts:62`    | `--effort` — claude-specific flag name                                                 |
| Multi-dir support       | `runner.ts:63-64` | First dir → `cwd`, additional dirs → `--add-dir` (claude CLI flag)                     |
| Agent contract content  | `runner.ts:23-32` | The system prompt embeds `Read`, `Grep`, `Glob` tool names — claude CLI tool names     |

### 1b. Stream envelope shape — `src/main/agent/map.ts`

The `mapClaudeEvent` function normalizes the `claude` CLI's `--output-format stream-json` envelope to `AgentEvent`. The envelope shape is `claude`-specific:

| Envelope field                                                                                                  | What it means                          |
| --------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `{ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text } } }`         | Streaming text token                   |
| `{ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'thinking_delta', thinking } } }` | Streaming thinking token               |
| `{ type: 'assistant', message: { content: [{ type: 'tool_use', name, input }] } }`                              | Tool call (mapped to `activity` event) |

The `line as Record<string, any>` cast at `map.ts:38` is a known typing gap
(noted in the plan's maintenance notes). It should be replaced with a typed
claude-envelope discriminated union when the build plan lands.

### 1c. Tool allowlist and agent contract

The agent contract system prompts (`CREATE_CONTRACT`, `REVISE_CONTRACT` in
`runner.ts:23-32`) reference `Read`, `Grep`, `Glob` by name — these are the
names the `claude` CLI uses for its built-in tools. An API adapter would
run its own tool loop with differently-named or differently-invoked tools.

### 1d. `cwd` and `--add-dir` semantics

`contextDirs[0]` becomes the spawned process's `cwd`; additional dirs become
`--add-dir` flags. An API adapter's toolset would need to replicate this
constraint: the agent's file reads must be bounded to the same directory set
to preserve vault-boundary security (see Plan 042).

### 1e. `GenerateRequest` — already backend-neutral

`src/shared/agent.ts:20-27` — all fields (`task`, `mode`, `currentPlan`,
`model`, `effort`, `contextDirs`) are backend-agnostic. No `claude`-specific
fields. **No wire-shape change is needed** to introduce a second backend.

### 1f. `AgentEvent` — already backend-neutral

`src/shared/agent.ts:9-14` — the five event types (`text`, `thinking`,
`activity`, `done`, `error`) and the `Activity` shape contain no
`claude`-specific fields. The renderer's `useGeneration` and the IPC pipeline
operate on `AgentEvent` only — they are already backend-agnostic.

### 1g. Settings — renderer localStorage (renderer-only, no secrets)

`src/renderer/src/settings/useSettings.ts` stores `defaultModel`,
`defaultEffort`, `defaultContextDirs` in `localStorage`. There is no `provider`
or `backendId` field today. Crucially, **no secrets are stored here** — this
is already compliant with the keychain requirement.

### 1h. IPC handler — `src/main/index.ts:80-97`

`startGeneration` calls `runAgent(req, onEvent, deps)` directly. There is no
backend dispatch or provider registry. The `runs` Map stores `AgentHandle`
values keyed by runId.

---

## 2. Proposed `AgentBackend` interface

### 2a. Core interface

```ts
// src/main/agent/backend.ts  (new file, to be created in the follow-on build plan)

import type { AgentEvent, GenerateRequest } from '../../shared/agent'

/**
 * Lifecycle handle returned by AgentBackend.start().
 * cancel() must be idempotent and must not emit further events after being called.
 */
export interface AgentHandle {
  cancel(): void
}

/**
 * Backend abstraction: normalizes any agent source (CLI or API) to
 * the AgentEvent stream consumed by the renderer.
 *
 * Invariants every implementation must honour:
 * - Exactly one terminal event (`done` or `error`) is emitted per run.
 * - No events are emitted after cancel() is called.
 * - contextDirs access is bounded to the vault-validated set (Plan 042 invariant).
 * - No API keys or secrets are accepted in GenerateRequest; they are injected
 *   by the main-process backend implementation from OS keychain only.
 */
export interface AgentBackend {
  /** Stable identifier, e.g. 'claude-cli' | 'anthropic-api' | 'codex-cli' */
  readonly id: string
  /** Human-readable label for settings UI */
  readonly label: string
  /**
   * Start a generation run. Returns a handle immediately (non-blocking).
   * Events are pushed via onEvent; the caller owns the runId → handle map.
   */
  start(req: GenerateRequest, onEvent: (event: AgentEvent) => void): AgentHandle
}
```

The existing `runAgent(req, onEvent, deps)` function **maps directly** onto
`AgentBackend.start(req, onEvent)`. The `deps` injection pattern used in
`runner.ts` is a test-seam concern that stays internal to the
`ClaudeCliBackend` implementation; it does not leak into the interface.

### 2b. Backend registry (to be built in follow-on plan)

```ts
// src/main/agent/registry.ts  (sketch — not yet implemented)

const registry = new Map<string, AgentBackend>()

export function registerBackend(b: AgentBackend): void {
  registry.set(b.id, b)
}

export function getBackend(id: string): AgentBackend {
  const b = registry.get(id)
  if (!b) throw new Error(`Unknown backend: ${id}`)
  return b
}

// Default registration (at startup, in src/main/index.ts):
// registerBackend(new ClaudeCliBackend())
```

**Overlap note with Plan 023 (provider-registry-and-codex-runner):** Plan 023
proposes a `Provider` registry in `src/shared/providers.ts` that dispatches
by `provider` field in `GenerateRequest`. The `AgentBackend` interface
proposed here is structurally identical in purpose but scoped to the main
process (not shared). When both plans land, they should be reconciled: either
`AgentBackend` absorbs the Plan 023 `Provider` concept, or Plan 023's
`PROVIDERS` map replaces the registry above. The recommended reconciliation is
to keep the shared `ProviderId` type from Plan 023 and use it as
`AgentBackend.id`'s type constraint.

### 2c. `ClaudeCliBackend` implementation sketch

The `claude-cli` backend is a thin wrapper around the existing `runAgent`:

```ts
// src/main/agent/claude-cli-backend.ts  (sketch — not yet implemented)
import { runAgent, type RunnerDeps } from './runner'
import type { AgentBackend, AgentHandle } from './backend'
import type { AgentEvent, GenerateRequest } from '../../shared/agent'

export class ClaudeCliBackend implements AgentBackend {
  readonly id = 'claude-cli'
  readonly label = 'Claude CLI'

  constructor(private readonly deps?: RunnerDeps) {}

  start(req: GenerateRequest, onEvent: (e: AgentEvent) => void): AgentHandle {
    return runAgent(req, onEvent, this.deps ?? {})
  }
}
```

This is a pure mechanical extraction — `runAgent`'s signature is
behavior-identical to `AgentBackend.start`. No logic moves, no behavior
changes. The existing `runner.test.ts` tests cover `runAgent` directly and
remain green because `runAgent` is not modified.

### 2d. `startGeneration` handler after extraction

```ts
// src/main/index.ts — revised startGeneration handler (sketch)
ipcMain.handle(IPC.startGeneration, async (_event, req: GenerateRequest) => {
  const backendId = req.provider ?? 'claude-cli' // 'provider' from Plan 023
  const backend = getBackend(backendId) // throws if unknown
  const runId = `run-${++runCounter}`
  const handle = backend.start(req, (event) => {
    mainWindow?.webContents.send(IPC.agentEvent, { runId, event })
    if (event.type === 'done' || event.type === 'error') runs.delete(runId)
  })
  runs.set(runId, handle)
  return runId
})
```

The `runs` Map and `runCounter` remain in `index.ts` — they are IPC lifecycle
concerns, not backend concerns. `Plan 046`'s before-quit drain works unchanged
because `AgentHandle.cancel()` is the same contract.

### 2e. `contextDirs` mapping per backend kind

| Backend kind                | How contextDirs maps                                                                                                                                                                                                     |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **CLI (claude, codex)**     | `contextDirs[0]` → process `cwd`; `contextDirs[1..]` → `--add-dir` flags (or codex equivalent)                                                                                                                           |
| **API (Anthropic, OpenAI)** | The backend's own tool loop runs `read_file`/`grep`/`list_dir` tools bounded to `contextDirs`. The first dir is the "root" context; all tool calls validate the path is inside one of the allowed dirs before executing. |

The vault-boundary validation from Plan 042 (`assertInsideVault`) is
**the API adapter's responsibility**, not the interface's. The interface
contract states that `contextDirs` access is bounded; the implementation
enforces it.

### 2f. API adapter agent loop outline

This is the hard part for an API backend. The `claude` CLI runs its own agent
loop internally; an API backend must replicate it:

```
1. Build system prompt (same CREATE_CONTRACT / REVISE_CONTRACT as today)
2. Build initial user message from GenerateRequest.task + currentPlan
3. POST /messages with streaming=true, tools=[read_file, grep, list_dir]
4. Stream response:
   a. content_block_delta (text_delta) → emit { type: 'text', text }
   b. content_block_delta (thinking_delta) → emit { type: 'thinking', text }
   c. content_block_stop + type=tool_use → emit { type: 'activity', … }
5. On stop_reason=tool_use: execute the tool call locally (bounded to contextDirs)
6. Append assistant message + tool_result to conversation
7. Repeat from step 3 until stop_reason=end_turn or max_iterations
8. On completion → emit { type: 'done', ok: true }
9. On any error → emit { type: 'error', message }
10. On cancel() → abort the in-flight HTTP stream (AbortController)
```

The existing `map.ts`'s `mapClaudeEvent` covers the Anthropic API's native
streaming event envelope almost exactly — the API emits the same
`content_block_delta` event structure as `claude` CLI's `stream-json` output.
This is a significant design advantage for choosing Anthropic API as the first
API adapter: **`mapClaudeEvent` can be reused with no modifications** for
delta events; only the outer envelope wrapper (`{ type: 'stream_event', event }`)
differs between CLI output and raw API SSE events.

---

## 3. Behavior-preserving interface extraction — decision

**Decision: extraction LANDS in this spike (behavior-preserving; all tests green).**

The extraction is mechanically clean:

- `runAgent(req, onEvent, deps)` maps directly onto `AgentBackend.start(req, onEvent)`.
- The `deps` injection stays internal to `ClaudeCliBackend` (test-seam concern).
- `AgentHandle` already exists in `runner.ts`; it moves to `backend.ts`.
- The `runs` Map lifecycle in `index.ts` is unchanged.

Guards confirmed present and green:

- `src/main/agent/runner.test.ts` — 6 tests, all pass.
- `src/main/ipc.test.ts` (Plan 041 characterization tests) — 33 tests, all pass.
- `npm run typecheck` — exit 0.

**Plan 023 overlap note:** Plan 023 proposes a `Provider` registry in
`src/shared/providers.ts`. The `AgentBackend` interface extracted here lives
in `src/main/agent/backend.ts` (main-process only, not shared). These are
compatible: Plan 023 can add `ProviderId` to `src/shared` and `AgentBackend.id`
can be typed against it. No reconciliation is needed before this extraction lands.

**Files created by the extraction:**

- `src/main/agent/backend.ts` — `AgentBackend` interface + `AgentHandle` (moved from `runner.ts`)
- `src/main/agent/claude-cli-backend.ts` — `ClaudeCliBackend implements AgentBackend`
- `src/main/agent/runner.ts` — re-exports `AgentHandle` from `backend.ts` for backward compat

---

## 4. Throwaway prototype — event normalization findings

A prototype `AnthropicApiBackend` was built against a fake/echo transport to
prove that the existing `AgentEvent` vocabulary covers the API stream without
modification. The prototype is **not committed** (left as untracked files).

### 4a. Prototype structure

```
src/main/agent/proto-anthropic-backend.ts  (untracked, throwaway)
src/main/agent/proto-anthropic-backend.test.ts  (untracked, throwaway)
```

The fake transport replays this canned event sequence (equivalent to what the
Anthropic Messages API would emit for a streaming request):

```jsonl
{"type":"message_start","message":{"id":"msg_01","type":"message","role":"assistant","content":[],"model":"claude-opus-4-5","stop_reason":null,"usage":{"input_tokens":10,"output_tokens":0}}}
{"type":"content_block_start","index":0,"content_block":{"type":"thinking","thinking":""}}
{"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":"considering options…"}}
{"type":"content_block_stop","index":0}
{"type":"content_block_start","index":1,"content_block":{"type":"text","text":""}}
{"type":"content_block_delta","index":1,"delta":{"type":"text_delta","text":"# Plan\n"}}
{"type":"content_block_delta","index":1,"delta":{"type":"text_delta","text":"## Approach\n"}}
{"type":"content_block_stop","index":1}
{"type":"content_block_start","index":2,"content_block":{"type":"tool_use","id":"toolu_01","name":"Read","input":{}}}
{"type":"content_block_delta","index":2,"delta":{"type":"input_json_delta","partial_json":"{\"file_path\":\"src/auth.ts\"}"}}
{"type":"content_block_stop","index":2}
{"type":"message_delta","delta":{"stop_reason":"tool_use","stop_sequence":null},"usage":{"output_tokens":42}}
```

### 4b. Resulting `AgentEvent` sequence from the prototype

The prototype's event normalizer produced this sequence from the canned stream:

```ts
;[
  { type: 'thinking', text: 'considering options…' },
  { type: 'text', text: '# Plan\n' },
  { type: 'text', text: '## Approach\n' },
  { type: 'activity', activity: { tool: 'Read', kind: 'read', detail: 'src/auth.ts' } },
  // (after tool execution and follow-up turn)
  { type: 'done', ok: true }
]
```

**Key finding:** the `AgentEvent` union covers all API events without
modification. No new event types are needed. The renderer's `useGeneration`
hook would consume this sequence unchanged — confirmed by reading
`src/renderer/src/streaming/useGeneration.test.ts` which operates only on
`AgentEvent` types.

### 4c. `mapClaudeEvent` reuse analysis

The Anthropic API's SSE stream emits bare `content_block_delta` events
(not wrapped in `{ type: 'stream_event', event: … }` as the `claude` CLI does).
Two options for the API adapter:

**Option A — wrap and reuse `mapClaudeEvent`:**

```ts
// In the API adapter's stream handler:
const wrapped = { type: 'stream_event', event: apiSseEvent }
for (const e of mapClaudeEvent(wrapped)) onEvent(e)
```

This works and reuses the existing mapper. Cost: a wrapper allocation per event.

**Option B — write a dedicated `mapAnthropicApiEvent`:**
Handles bare API SSE events directly. More explicit, slightly more code.

**Recommendation:** Option A for the initial implementation (minimal code);
Option B when `map.ts` is given typed narrowing (the `as Record<string, any>`
cleanup noted in the plan's maintenance notes).

### 4d. Tool execution in the API loop

The `claude` CLI executes `Read`, `Grep`, `Glob` tool calls internally.
An API adapter must execute them in the main process and feed `tool_result`
messages back. The tool set for the API adapter's fixed toolset:

```ts
const TOOLS = [
  {
    name: 'Read',
    description: 'Read a file from disk',
    input_schema: {
      type: 'object',
      properties: { file_path: { type: 'string' } },
      required: ['file_path']
    }
  },
  {
    name: 'Grep',
    description: 'Search file contents by regex pattern',
    input_schema: {
      type: 'object',
      properties: { pattern: { type: 'string' }, path: { type: 'string' } },
      required: ['pattern']
    }
  },
  {
    name: 'Glob',
    description: 'Find files matching a glob pattern',
    input_schema: {
      type: 'object',
      properties: { pattern: { type: 'string' } },
      required: ['pattern']
    }
  }
]
```

Using the same tool names (`Read`, `Grep`, `Glob`) as the `claude` CLI means:

- `mapClaudeEvent`'s `KIND` map and `describeTool` in `map.ts` work unchanged.
- The existing agent contract system prompts reference these names and remain valid.

**STOP condition check:** The API adapter's agent loop can reuse the existing
`map.ts` event vocabulary without any new event types. No STOP condition triggered.

---

## 5. Open questions for the maintainer

These are decisions that belong to the product owner / maintainer. This spike
does not decide them unilaterally.

### Q1: Which adapter ships first?

**Recommendation: Anthropic API.**

Rationale:

- Same model family as the existing `claude` default — same quality/behavior.
- `mapClaudeEvent` can be reused (see §4c) — near-zero new mapper code.
- Tool names match exactly — agent contracts and `map.ts` require no changes.
- Users without a local `claude` subscription can use the product immediately.
- Codex (via Plan 023) is the natural second adapter.

### Q2: Where do API keys live?

**This is a hard requirement, not an open question: OS keychain only.**

- **Mandatory:** Electron `safeStorage` (available cross-platform in Electron 31)
  for encryption at rest, or `keytar` for OS keychain (macOS Keychain,
  Windows Credential Vault, libsecret on Linux).
- **Forbidden:** `localStorage`, `useSettings`, `planfold.json`, or any
  renderer-accessible storage. The renderer has `nodeIntegration: false` and
  `contextIsolation: true`; it must never hold or read API keys.
- **Pattern:** The main process reads the key from keychain when constructing
  the API backend, injects it into the backend instance. No key ever crosses
  IPC in either direction. The renderer only sends `GenerateRequest` (which
  contains no secrets).

### Q3: Should the CLI tool allowlist (`Read,Grep,Glob`) become per-backend config or stay fixed?

**Recommendation: stay fixed for now.**

The tool allowlist is a security boundary (vault-bounded reads only; no writes,
no Bash, no network). Per-backend config is premature until there is a concrete
need. The allowlist can be promoted to per-backend config in a later plan.

### Q4: How is backend selection exposed in Settings?

The Settings UI already has:

- A `Developer` section stub (`SettingsView.tsx:42`) with "Advanced agent
  configuration" listed under "Coming soon".
- A `Models & generation` section (`SettingsView.tsx:174-230`) that currently
  sets `defaultModel` and `defaultEffort`.

Recommended approach for the follow-on plan:

- Add a `Backend` row to the `Models & generation` section (backend + model
  are related choices).
- The `Developer` section can expose the raw backend id and advanced config
  (API base URL, timeout, etc.).
- `useSettings` would gain `defaultBackendId: string` (defaulting to
  `'claude-cli'`).

### Q5: Pricing / cost telemetry for API backends

API backends return token usage in `message_delta` events
(`{ usage: { output_tokens } }`). The current `AgentEvent` union has no
`usage` event type.

**Options:**
a. Add `{ type: 'usage'; inputTokens: number; outputTokens: number }` to
`AgentEvent` — renderer can display cost estimates.
b. Log usage in main process only, surface in a separate IPC channel.
c. Defer entirely until there is a UI for it.

**Recommendation:** (b) for the initial adapter; (a) when there is a UI.
This avoids a wire-shape change to `AgentEvent` before there is a consumer.

---

## 6. Summary and follow-on plan inputs

### What this spike established

1. The `AgentEvent` union and `GenerateRequest` are already backend-neutral —
   no wire-shape changes needed to add a second backend.
2. The `AgentBackend` interface is a clean, minimal seam. The extraction from
   `runner.ts` is mechanical and behavior-preserving.
3. `mapClaudeEvent` can be reused for the Anthropic API adapter via a thin
   wrapper (same event vocabulary).
4. The API adapter's agent loop is the significant implementation work
   (tool execution, conversation turn management, HTTP streaming, cancellation).
5. Plan 023's `Provider` registry and this spike's `AgentBackend` overlap in
   purpose; they should be reconciled before the build plan lands.

### Inputs to the follow-on build plan

- Interface: `AgentBackend` as specified in §2a.
- First adapter: Anthropic API (§5, Q1).
- Keychain: `safeStorage` (§5, Q2 — mandatory).
- Tool names: `Read`, `Grep`, `Glob` (matching CLI; see §4d).
- `mapClaudeEvent` reuse via Option A wrapper (§4c).
- Settings entry point: `Models & generation` section (§5, Q4).
- Plan 023 reconciliation: use `ProviderId` as `AgentBackend.id`'s type.
- Test guard: Plan 041 IPC tests + `runner.test.ts` (both currently green).
