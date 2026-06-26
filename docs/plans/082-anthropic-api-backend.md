# Plan 082: Anthropic API backend (in-process agent loop + tool execution)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving on. This
> is the largest plan in the batch — do NOT skip the test seam in step 2, it is
> what makes the agent loop testable without a network. If anything in "STOP
> conditions" occurs, stop and report — do not improvise. When done, update the
> status row for this plan in `docs/plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat c49af80..HEAD -- src/main/agent/ src/main/index.ts src/main/secrets.ts src/shared/agent.ts`
> Confirm Plans 080 and 081 have landed (see "Depends on"). Compare the
> "Current state" excerpts against the live code; on a mismatch, STOP.

## Status

- **Priority**: P2
- **Effort**: L
- **Risk**: MED (new network backend; security-sensitive tool execution)
- **Depends on**:
  - `docs/plans/080-backend-registry-and-dispatch.md` (the registry to register into; `backendId` field)
  - `docs/plans/081-api-key-keychain-storage.md` (`getSecret`/`ANTHROPIC_KEY_ID`)
- **Category**: direction / migration
- **Planned at**: commit `c49af80`, 2026-06-26

## Why this matters

Today Planfold can only generate plans by spawning the local `claude` CLI
(`src/main/agent/runner.ts`). Users without a `claude` subscription cannot use
the product at all — the spike's explicit persona
(`docs/specs/2026-06-25-multi-backend-agent-design.md` §1, §5 Q1). This plan
adds a second backend that talks to the **Anthropic Messages API** directly, so
an API key is sufficient. The spike chose Anthropic-API-first (§5 Q1) precisely
because it reuses the most: the existing `AgentEvent` vocabulary covers the API
stream **without new event types** (§4b, confirmed by the throwaway prototype),
and `mapClaudeEvent` + `activityKind`/`describeTool` from `map.ts` map the
stream with no changes (§4c, §4d). The hard part the spike flagged (§2f, §6) is
the **agent loop**: the CLI runs its own tool loop internally; an API backend
must run that loop in the main process — stream a turn, execute any tool calls
bounded to `contextDirs`, feed `tool_result` back, repeat until `end_turn`.

## Current state

- `src/main/agent/backend.ts` — `AgentBackend` interface + `AgentHandle`
  (`cancel()`). The new backend implements this.
- `src/main/agent/claude-cli-backend.ts` — the existing implementation to model
  the new one on (shape, deps-injection test seam).
- `src/main/agent/runner.ts` — holds the system-prompt contracts and prompt
  builder as **private** consts/functions today (`runner.ts:27-49`):

  ```ts
  const CREATE_CONTRACT = `You are Planfold's planning agent. ...`
  const REVISE_CONTRACT = `You are Planfold's plan editor. ...`
  function buildPrompt(req: GenerateRequest): string {
    if (req.mode === 'revise' && req.currentPlan) {
      return `${req.task}\n\n--- CURRENT PLAN (revise this; output the full updated plan) ---\n${req.currentPlan}`
    }
    return req.task
  }
  ```

  The new backend must use the **same** contracts and prompt shape, so step 1
  exports them from `runner.ts` (additive, behavior-preserving).

- `src/main/agent/map.ts` — exports `mapClaudeEvent`, `activityKind`,
  `describeTool`. Excerpt of the streaming path the API reuses (`map.ts:40-49`):

  ```ts
  if (obj.type === 'stream_event' && obj.event?.type === 'content_block_delta') {
    const delta = obj.event.delta
    if (delta?.type === 'text_delta' ...) return [{ type: 'text', text: delta.text }]
    if (delta?.type === 'thinking_delta' ...) return [{ type: 'thinking', text: delta.thinking }]
    return []
  }
  ```

  **Important:** `mapClaudeEvent` only handles `content_block_delta`
  (text/thinking) on the streaming path. It does **not** emit anything for
  `tool_use` streaming events. The new backend emits `activity` events itself,
  from the final message's `tool_use` blocks, using `activityKind`+`describeTool`
  (§4d of the spike). Do not expect `mapClaudeEvent` to produce activity here.

- `src/main/secrets.ts` (from Plan 081) — `getSecret(ANTHROPIC_KEY_ID)` returns
  the decrypted key or null. **Main-process only.**

- `src/main/vault.ts:44-50` — `assertInsideVault(vaultDir, filePath)` bounds a
  path to one dir. The API tool loop needs "inside **any** of `contextDirs`", so
  step 3 adds a small local `assertInsideDirs` helper (same resolve/`sep` logic).

- `src/main/index.ts` — after Plan 080, registers `ClaudeCliBackend` inside
  `registerIpc()`. This plan registers `AnthropicApiBackend` next to it.

**Conventions:** co-located Vitest tests; main-process modules use
`fs/promises`; deps-injection test seam (`deps.spawn`) is the established pattern
for making a backend testable without its real transport — copy it.

## Commands you will need

| Purpose       | Command                                            | Expected         |
| ------------- | -------------------------------------------------- | ---------------- |
| Add SDK + fg  | `npm install @anthropic-ai/sdk fast-glob`          | exit 0           |
| Typecheck     | `npm run typecheck`                                 | exit 0           |
| Tests         | `npm test`                                          | all pass         |
| One file      | `npx vitest run src/main/agent/anthropic-api-backend.test.ts` | new tests pass |
| Build         | `npm run build`                                     | exit 0           |

Repo root `E:\development\projects\planfold`; npm only. Installing dependencies
**is** expected for this plan (it ships a new backend).

## Scope

**In scope** (modify/create only these):

- `src/main/agent/runner.ts` (export `CREATE_CONTRACT`, `REVISE_CONTRACT`, `buildPrompt` — add `export` only, no logic change)
- `src/main/agent/anthropic-tools.ts` (create — bounded Read/Grep/Glob)
- `src/main/agent/anthropic-tools.test.ts` (create)
- `src/main/agent/anthropic-api-backend.ts` (create — the agent loop)
- `src/main/agent/anthropic-api-backend.test.ts` (create)
- `src/main/index.ts` (register the new backend)
- `package.json` / `package-lock.json` (the two new deps)

**Out of scope** (do NOT touch):

- `src/main/agent/map.ts` — reused unchanged. Do not modify the mapper.
- `src/main/agent/backend.ts` / `claude-cli-backend.ts` — unchanged.
- The renderer / Settings — selecting this backend + entering the key is Plan 083.
- Effort→thinking-budget parity, usage/cost telemetry — explicitly deferred
  (spike §5 Q5; see Maintenance notes).

## Git workflow

- Branch: `advisor/082-anthropic-api-backend`.
- Conventional commits, e.g. `feat(agent): Anthropic API backend with in-process tool loop`.
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Export the shared contracts + prompt builder from `runner.ts`

In `src/main/agent/runner.ts`, add `export` to the three existing declarations
(no other change):

```ts
export const CREATE_CONTRACT = `...`   // was: const CREATE_CONTRACT
export const REVISE_CONTRACT = `...`   // was: const REVISE_CONTRACT
export function buildPrompt(req: GenerateRequest): string { ... }  // was: function buildPrompt
```

**Verify**: `npm test` → all pass (behavior-preserving; existing
`runner.test.ts` unaffected). `npm run typecheck` → exit 0.

### Step 2: Install dependencies

```
npm install @anthropic-ai/sdk fast-glob
```

**Verify**: `npm run typecheck` → exit 0;
`node -e "require('@anthropic-ai/sdk'); require('fast-glob')"` → exit 0.

> If the installed `@anthropic-ai/sdk` does not expose
> `client.messages.stream(...)` returning an object with an async iterator and a
> `finalMessage()` method, STOP (see STOP conditions) — the loop in step 4
> depends on that surface.

### Step 3: Implement the bounded tools (`anthropic-tools.ts`)

The API backend runs `Read`/`Grep`/`Glob` itself. Every file access is bounded
to `contextDirs` (the spike's §2e API-row invariant). Create
`src/main/agent/anthropic-tools.ts`:

```ts
import { promises as fs } from 'fs'
import { resolve, sep } from 'path'
import fg from 'fast-glob'

/** The fixed tool set advertised to the model (matches the CLI tool names — spike §4d). */
export const ANTHROPIC_TOOLS = [
  {
    name: 'Read',
    description: 'Read a file from disk',
    input_schema: {
      type: 'object' as const,
      properties: { file_path: { type: 'string' } },
      required: ['file_path']
    }
  },
  {
    name: 'Grep',
    description: 'Search file contents by regular-expression pattern',
    input_schema: {
      type: 'object' as const,
      properties: { pattern: { type: 'string' }, path: { type: 'string' } },
      required: ['pattern']
    }
  },
  {
    name: 'Glob',
    description: 'Find files matching a glob pattern',
    input_schema: {
      type: 'object' as const,
      properties: { pattern: { type: 'string' } },
      required: ['pattern']
    }
  }
]

const MAX_FILE_CHARS = 100_000
const MAX_RESULTS = 200
const IGNORE = ['**/node_modules/**', '**/.git/**']

/** Resolve `filePath` and confirm it is inside one of `dirs`; throw otherwise. */
export function assertInsideDirs(dirs: string[], filePath: string): string {
  const resolved = resolve(filePath)
  for (const d of dirs) {
    const base = resolve(d)
    if (resolved === base || resolved.startsWith(base + sep)) return resolved
  }
  throw new Error(`Path "${filePath}" is outside the allowed context directories`)
}

async function toolRead(dirs: string[], input: Record<string, unknown>): Promise<string> {
  const p = assertInsideDirs(dirs, String(input.file_path ?? ''))
  const text = await fs.readFile(p, 'utf8')
  return text.length > MAX_FILE_CHARS ? text.slice(0, MAX_FILE_CHARS) + '\n…[truncated]' : text
}

async function toolGlob(dirs: string[], input: Record<string, unknown>): Promise<string> {
  const pattern = String(input.pattern ?? '')
  const matches = await fg(pattern, { cwd: dirs[0], absolute: true, onlyFiles: true, ignore: IGNORE })
  const bounded = matches.filter((m) => {
    try { assertInsideDirs(dirs, m); return true } catch { return false }
  })
  return bounded.slice(0, MAX_RESULTS).join('\n') || '(no matches)'
}

async function toolGrep(dirs: string[], input: Record<string, unknown>): Promise<string> {
  let re: RegExp
  try { re = new RegExp(String(input.pattern ?? '')) } catch { return '(invalid regex)' }
  const root = input.path ? assertInsideDirs(dirs, String(input.path)) : dirs[0]
  const files = await fg('**/*', { cwd: root, absolute: true, onlyFiles: true, ignore: IGNORE })
  const out: string[] = []
  for (const f of files) {
    try { assertInsideDirs(dirs, f) } catch { continue }
    let text: string
    try { text = await fs.readFile(f, 'utf8') } catch { continue }
    const lines = text.split('\n')
    for (let i = 0; i < lines.length; i++) {
      if (re.test(lines[i])) {
        out.push(`${f}:${i + 1}:${lines[i]}`)
        if (out.length >= MAX_RESULTS) return out.join('\n')
      }
    }
  }
  return out.join('\n') || '(no matches)'
}

/** Execute a tool call by name. Unknown tools return an error string (not a throw). */
export async function executeTool(
  dirs: string[],
  name: string,
  input: Record<string, unknown>
): Promise<string> {
  try {
    if (name === 'Read') return await toolRead(dirs, input)
    if (name === 'Grep') return await toolGrep(dirs, input)
    if (name === 'Glob') return await toolGlob(dirs, input)
    return `Unknown tool: ${name}`
  } catch (err) {
    return `Error: ${err instanceof Error ? err.message : String(err)}`
  }
}
```

**Verify**: `npm run typecheck` → exit 0.

### Step 4: Implement the agent loop (`anthropic-api-backend.ts`)

Create `src/main/agent/anthropic-api-backend.ts`. The transport is injected
(test seam — same idea as `runner.ts`'s `deps.spawn`) so the loop is testable
without a network or a real key.

```ts
import Anthropic from '@anthropic-ai/sdk'
import type { AgentBackend, AgentHandle } from './backend'
import type { AgentEvent, GenerateRequest } from '../../shared/agent'
import { CREATE_CONTRACT, REVISE_CONTRACT, buildPrompt } from './runner'
import { mapClaudeEvent, activityKind, describeTool } from './map'
import { ANTHROPIC_TOOLS, executeTool } from './anthropic-tools'
import { getSecret, ANTHROPIC_KEY_ID } from '../secrets'

const MAX_ITERATIONS = 20
const MAX_TOKENS = 16_000

/** One streaming turn — async-iterable of raw API events + the assembled final message. */
export interface AnthropicTurn {
  [Symbol.asyncIterator](): AsyncIterator<unknown>
  finalMessage(): Promise<{
    content: { type: string; id?: string; name?: string; input?: unknown }[]
    stop_reason: string | null
  }>
}

export interface AnthropicTransport {
  stream(params: unknown, signal: AbortSignal): AnthropicTurn
}

export interface AnthropicBackendDeps {
  /** Override the transport (tests). Default: the real Anthropic SDK using the keychain key. */
  transport?: AnthropicTransport
  /** Override key lookup (tests). Default: getSecret(ANTHROPIC_KEY_ID). */
  getKey?: () => Promise<string | null>
}

function realTransport(apiKey: string): AnthropicTransport {
  const client = new Anthropic({ apiKey })
  return {
    stream: (params, signal) => client.messages.stream(params as never, { signal }) as unknown as AnthropicTurn
  }
}

export class AnthropicApiBackend implements AgentBackend {
  readonly id = 'anthropic-api'
  readonly label = 'Anthropic API'

  constructor(private readonly deps: AnthropicBackendDeps = {}) {}

  start(req: GenerateRequest, onEvent: (event: AgentEvent) => void): AgentHandle {
    const controller = new AbortController()
    let cancelled = false
    let settled = false
    const settle = (e: AgentEvent): void => {
      if (cancelled || settled) return
      settled = true
      onEvent(e)
    }

    const dirs = (req.contextDirs ?? []).length ? req.contextDirs! : [process.cwd()]
    const contract = req.mode === 'revise' ? REVISE_CONTRACT : CREATE_CONTRACT

    const run = async (): Promise<void> => {
      const getKey = this.deps.getKey ?? (() => getSecret(ANTHROPIC_KEY_ID))
      const key = await getKey()
      if (!key && !this.deps.transport) {
        settle({ type: 'error', message: 'No Anthropic API key configured. Add one in Settings.' })
        return
      }
      const transport = this.deps.transport ?? realTransport(key as string)

      // Anthropic.MessageParam[]: start with the user prompt.
      const messages: { role: 'user' | 'assistant'; content: unknown }[] = [
        { role: 'user', content: buildPrompt(req) }
      ]

      for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
        if (cancelled) return
        const turn = transport.stream(
          { model: req.model ?? 'claude-opus-4-8', max_tokens: MAX_TOKENS, system: contract, tools: ANTHROPIC_TOOLS, messages },
          controller.signal
        )

        // Stream text/thinking deltas via the existing mapper (spike §4c Option A).
        for await (const rawEvent of turn) {
          if (cancelled) return
          for (const e of mapClaudeEvent({ type: 'stream_event', event: rawEvent })) onEvent(e)
        }
        if (cancelled) return

        const final = await turn.finalMessage()
        messages.push({ role: 'assistant', content: final.content })
        const toolUses = final.content.filter((b) => b.type === 'tool_use')

        if (final.stop_reason !== 'tool_use' || toolUses.length === 0) {
          settle({ type: 'done', ok: true })
          return
        }

        // Emit one activity per tool call, execute it, collect tool_result blocks.
        const results: { type: 'tool_result'; tool_use_id: string; content: string }[] = []
        for (const tu of toolUses) {
          const name = String(tu.name ?? '')
          const input = (tu.input ?? {}) as Record<string, unknown>
          onEvent({
            type: 'activity',
            activity: { tool: name, kind: activityKind(name), detail: describeTool(name, input) }
          })
          const content = await executeTool(dirs, name, input)
          results.push({ type: 'tool_result', tool_use_id: String(tu.id), content })
        }
        if (cancelled) return
        messages.push({ role: 'user', content: results })
      }
      // Hit the iteration cap without a natural end_turn.
      settle({ type: 'done', ok: true })
    }

    run().catch((err) => {
      if (cancelled) return // aborts after cancel() are expected and silent
      settle({ type: 'error', message: err instanceof Error ? err.message : String(err) })
    })

    return {
      cancel: () => {
        cancelled = true
        controller.abort()
      }
    }
  }
}
```

Notes the executor must respect:

- **Exactly one terminal event** (`done` | `error`) — enforced by `settle`'s
  `settled` guard (mirrors `runner.ts:96-100`).
- **No events after `cancel()`** — every `await` boundary re-checks `cancelled`,
  and `settle` short-circuits when `cancelled`. `cancel()` is idempotent.
- The model id passes through unchanged: the UI ids in
  `src/renderer/src/models.ts` (`claude-opus-4-8`, `claude-sonnet-4-6`,
  `claude-haiku-4-5-20251001`) are valid Anthropic API model ids.

**Verify**: `npm run typecheck` → exit 0.

### Step 5: Register the backend at startup

In `src/main/index.ts`, alongside the `registerBackend(new ClaudeCliBackend(...))`
call added by Plan 080 (inside `registerIpc()`), add:

```ts
import { AnthropicApiBackend } from './agent/anthropic-api-backend'
// ...inside registerIpc():
registerBackend(new AnthropicApiBackend())
```

The default-key lookup (`getSecret(ANTHROPIC_KEY_ID)`) runs at `start()` time,
not registration time, so registering it with no key configured is safe — a run
without a key fails cleanly with the "No Anthropic API key configured" error.

**Verify**: `npm run typecheck` → exit 0; `npm run build` → exit 0; `npm test` →
all pass (existing suites unaffected).

### Step 6: Test the tools and the agent loop

Create `src/main/agent/anthropic-tools.test.ts` — bound checks + behavior, using
a real temp dir:

- `Read` returns file contents for an in-bounds path.
- `Read` an out-of-bounds path → `executeTool` returns a string starting
  `Error:` (the throw is caught) and **does not** read the file.
- `Glob` returns only in-bounds matches.
- `Grep` returns `path:line:text` rows for matches and `(no matches)` otherwise.

Create `src/main/agent/anthropic-api-backend.test.ts` — the agent loop with a
**fake transport** replaying the spike's canned stream (§4a). Model the event
assertions on §4b. Structure:

```ts
import { describe, it, expect } from 'vitest'
import { AnthropicApiBackend, type AnthropicTransport } from './anthropic-api-backend'
import type { AgentEvent } from '../../shared/agent'

// Raw API stream events for one turn that ends in a tool_use (spike §4a).
const TURN_1 = [
  { type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'considering options…' } },
  { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: '# Plan\n' } },
  { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: '## Approach\n' } }
]

function fakeTransport(): AnthropicTransport {
  let turn = 0
  return {
    stream() {
      const current = turn++
      const events = current === 0 ? TURN_1 : []
      return {
        async *[Symbol.asyncIterator]() { for (const e of events) yield e },
        async finalMessage() {
          if (current === 0) {
            return {
              content: [
                { type: 'thinking', thinking: 'considering options…' },
                { type: 'text', text: '# Plan\n## Approach\n' },
                { type: 'tool_use', id: 'toolu_01', name: 'Read', input: { file_path: 'src/auth.ts' } }
              ],
              stop_reason: 'tool_use'
            }
          }
          // Second turn: model is satisfied → end_turn, no tools.
          return { content: [{ type: 'text', text: 'done' }], stop_reason: 'end_turn' }
        }
      }
    }
  }
}

describe('AnthropicApiBackend', () => {
  it('produces the AgentEvent sequence from a streamed tool-using run', async () => {
    const events: AgentEvent[] = []
    const backend = new AnthropicApiBackend({
      transport: fakeTransport(),
      getKey: async () => 'unused-with-fake-transport'
    })
    await new Promise<void>((done) => {
      backend.start({ task: 'plan it', contextDirs: [process.cwd()] }, (e) => {
        events.push(e)
        if (e.type === 'done' || e.type === 'error') done()
      })
    })
    expect(events).toEqual([
      { type: 'thinking', text: 'considering options…' },
      { type: 'text', text: '# Plan\n' },
      { type: 'text', text: '## Approach\n' },
      { type: 'activity', activity: { tool: 'Read', kind: 'read', detail: 'src/auth.ts' } },
      { type: 'done', ok: true }
    ])
  })

  it('emits an error when no key is configured and no transport is injected', async () => {
    const events: AgentEvent[] = []
    const backend = new AnthropicApiBackend({ getKey: async () => null })
    await new Promise<void>((done) => {
      backend.start({ task: 'x' }, (e) => { events.push(e); if (e.type === 'error') done() })
    })
    expect(events[0]).toEqual({ type: 'error', message: expect.stringContaining('No Anthropic API key') })
  })

  it('does not emit a terminal event after cancel()', async () => {
    const events: AgentEvent[] = []
    const backend = new AnthropicApiBackend({ transport: fakeTransport(), getKey: async () => 'x' })
    const handle = backend.start({ task: 'x', contextDirs: [process.cwd()] }, (e) => events.push(e))
    handle.cancel()
    await new Promise((r) => setTimeout(r, 20))
    expect(events.some((e) => e.type === 'done' || e.type === 'error')).toBe(false)
  })
})
```

> The fake's `Read` `tool_use` is executed against `process.cwd()` (in bounds),
> so `executeTool` runs for real; that is fine — the test asserts the event
> sequence, and the second turn ends with `end_turn`. If reading `src/auth.ts`
> (which may not exist) returns an `Error:` string, the loop still proceeds and
> ends on turn 2 — the asserted sequence is unaffected.

**Verify**:
- `npx vitest run src/main/agent/anthropic-tools.test.ts` → all pass.
- `npx vitest run src/main/agent/anthropic-api-backend.test.ts` → 3 pass.

## Test plan

- `anthropic-tools.test.ts`: in-bounds Read; out-of-bounds Read → caught `Error:`
  string (the **security** assertion); Glob in-bounds filtering; Grep match
  formatting + `(no matches)`.
- `anthropic-api-backend.test.ts`: full streamed sequence equals the spike's
  §4b output; no-key → error; cancel → no terminal event. Fake transport mirrors
  the spike prototype (§4a) — no network, no real key.
- Verification: `npm test` → all pass including the new files; existing
  `runner.test.ts`, `map.test.ts`, `registry.test.ts`, `secrets.test.ts` stay
  green.

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0
- [ ] `npm test` exits 0; both new test files pass; the full suite stays green
- [ ] `npm run build` exits 0
- [ ] `getBackend('anthropic-api')` resolves (the backend is registered in `index.ts`)
- [ ] `grep -rn "anthropic-api-backend\|secrets" src/preload src/renderer` returns **no matches** (the key/backend stay main-side; renderer only selects by id, added in Plan 083)
- [ ] `src/main/agent/map.ts` is unmodified (`git diff --stat` shows it untouched)
- [ ] No files outside the in-scope list are modified
- [ ] `docs/plans/README.md` status row for 082 updated

## STOP conditions

Stop and report back if:

- Plans 080 or 081 have not landed (no `getBackend`/`registerBackend`, no
  `getSecret`/`ANTHROPIC_KEY_ID`) — this plan depends on both.
- The installed `@anthropic-ai/sdk` does not provide
  `client.messages.stream(params, { signal })` returning an async-iterable with
  a `finalMessage()` method — the loop in step 4 must be re-fitted to the actual
  SDK surface; report the actual API shape.
- A real run returns an Anthropic "model not found" / invalid-model error for
  `claude-opus-4-8` — the UI model ids are not accepted by the API as-is and a
  model-id mapping is needed; report the rejected id.
- You find you must modify `map.ts` to make text/thinking deltas map — they
  already map; a need to change the mapper means the event shapes drifted, STOP.

## Maintenance notes

- **Reviewer focus**: (1) the `settled`/`cancelled` guards — exactly one
  terminal event, none after cancel; (2) every `executeTool` path is bounded by
  `assertInsideDirs` (the vault-boundary invariant, spike §2e); (3) no key or
  secret is logged or sent to the renderer.
- **Deferred (do not scope-creep here):**
  - Effort→thinking-budget parity (spike §5 Q3/Q5): the API path ignores
    `req.effort` today. Add `thinking: { type: 'enabled', budget_tokens }` keyed
    off effort in a follow-up once the CLI/API effort mapping is decided.
  - Usage/cost telemetry (spike §5 Q5): `message_delta` carries
    `usage.output_tokens`; surface it via a separate main-process channel
    (option b) before adding a `usage` `AgentEvent` type (option a).
  - `mapAnthropicApiEvent` (spike §4c Option B): replace the per-event
    `{ type: 'stream_event', event }` wrapper allocation with a dedicated mapper
    when `map.ts` gets typed narrowing (the `as Record<string, any>` cleanup).
- When Plan 023's provider registry lands, reconcile `anthropic-api` into the
  single registry the maintainer keeps (see Plan 080's reconciliation note).
