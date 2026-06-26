# Plan 085: Codex API backend (OpenAI Responses API, in-process agent loop)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving on. This
> plan ships a new network backend — do NOT skip the transport test seam in
> Step 4; it is what makes the agent loop testable without a network or a real
> key. If anything in "STOP conditions" occurs, stop and report — do not
> improvise. When done, update the status row for this plan in
> `docs/plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat d0a59c3..HEAD -- src/main/agent/ src/main/index.ts src/main/secrets.ts src/shared/ipc.ts src/renderer/src/models.ts src/renderer/src/components/settings/SettingsView.tsx`
> Compare the "Current state" excerpts against the live code; on a material
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: L
- **Risk**: MED (new network backend; security-sensitive tool execution; SDK surface verified at install time)
- **Depends on**: none hard — the pieces it builds on already shipped on `main`:
  - `AgentBackend` registry (`src/main/agent/backend.ts`, `registry.ts`) — Plan 080, DONE
  - encrypted secret storage (`src/main/secrets.ts` + `setApiKey`/`hasApiKey`/`deleteApiKey` IPC) — Plan 081, DONE
  - the Anthropic API backend it mirrors (`anthropic-api-backend.ts`) + the bounded tools (`anthropic-tools.ts`) — Plan 082, DONE
  - the Settings backend picker + API-key field it extends (`SettingsView.tsx`) — Plan 083, DONE
- **Category**: direction / migration (new backend)
- **Planned at**: commit `d0a59c3`, 2026-06-26

> **Companion plan**: 023 adds the **Codex CLI** backend (`codex exec --json`).
> This plan is the **API** path: an in-process agent loop against the OpenAI
> Responses API, so a user with only an OpenAI API key (no Codex CLI, no
> ChatGPT login) can generate plans. Both implement the same `AgentBackend`
> contract and can land in either order.

## Why this matters

Today the only keyed (API) backend is Anthropic (`AnthropicApiBackend`). A user
whose key is an **OpenAI** key has no API path — they would need the Codex CLI
installed and logged in (Plan 023). This plan adds `CodexApiBackend`
(id `codex-api`), an in-process agent loop against the **OpenAI Responses API**
(`/v1/responses` via the official `openai` SDK). It is the direct analogue of
`AnthropicApiBackend` (Plan 082): stream a turn → emit text/thinking deltas →
on a tool call, execute `Read`/`Grep`/`Glob` bounded to `contextDirs` → feed the
result back → repeat until the model stops. It **reuses** the bounded-tool
executor from Plan 082 (`executeTool`/`assertInsideDirs` in `anthropic-tools.ts`
— provider-agnostic: it takes a tool name + input and returns a string), so the
security boundary is identical and already tested. The new work is the OpenAI
Responses request/stream shape and one new stored key (`openai`).

## Current state

### The backend to mirror — `src/main/agent/anthropic-api-backend.ts`

The full Anthropic loop (read it before writing — this plan reproduces its
structure with OpenAI's request/stream shape). Key elements:

- A `transport` injection seam (`AnthropicTransport.stream(params, signal)`)
  returning an async-iterable turn with a `finalMessage()` method — the test
  passes a fake; production wraps the real SDK (`realTransport`).
- A `getKey` injection seam defaulting to `getSecret(ANTHROPIC_KEY_ID)`.
- `settle` with a `settled`/`cancelled` guard → exactly one terminal event,
  none after `cancel()`.
- The loop: build `messages`, stream a turn (map deltas via `mapClaudeEvent`),
  get `finalMessage()`, if `stop_reason === 'tool_use'` emit an `activity` per
  tool call + `executeTool(dirs, name, input)` + push `tool_result` back, else
  `settle({ type: 'done', ok: true })`. `MAX_ITERATIONS = 20`.

```ts
export class AnthropicApiBackend implements AgentBackend {
  readonly id = 'anthropic-api'
  readonly label = 'Anthropic API'
  constructor(private readonly deps: AnthropicBackendDeps = {}) {}
  start(req, onEvent): AgentHandle {
    const controller = new AbortController()
    let cancelled = false, settled = false
    const settle = (e: AgentEvent) => { if (cancelled || settled) return; settled = true; onEvent(e) }
    const dirs = (req.contextDirs ?? []).length ? req.contextDirs! : [process.cwd()]
    const contract = req.mode === 'revise' ? REVISE_CONTRACT : CREATE_CONTRACT
    const run = async () => { /* key check → transport → loop */ }
    run().catch((err) => { if (cancelled) return; settle({ type: 'error', message: ... }) })
    return { cancel: () => { cancelled = true; controller.abort() } }
  }
}
```

### The bounded tools this plan REUSES — `src/main/agent/anthropic-tools.ts`

```ts
export function assertInsideDirs(dirs: string[], filePath: string): string  // throws if outside dirs
export async function executeTool(dirs: string[], name: string, input: Record<string, unknown>): Promise<string>
// name ∈ {'Read','Grep','Glob'}; bounded to dirs; returns 'Error: …' string on failure (never throws)
export const ANTHROPIC_TOOLS = [ /* Anthropic tool-schema shape */ ]
```

`executeTool` is **provider-agnostic** — it dispatches by tool name and returns
a string. This plan imports `executeTool` and `assertInsideDirs` from it and
defines its own `OPENAI_TOOLS` schema array (Responses function-tool shape, which
differs from `ANTHROPIC_TOOLS`). Do NOT modify `anthropic-tools.ts`. (Its name
is Anthropic-historical; a future rename to a neutral `tools.ts` is out of scope
— see Maintenance notes.)

### The secret store — `src/main/secrets.ts`

```ts
export async function setSecret(id, value): Promise<void>     // safeStorage-encrypted
export async function hasSecret(id): Promise<boolean>
export async function deleteSecret(id): Promise<void>
export async function getSecret(id): Promise<string | null>   // MAIN PROCESS ONLY
export const ANTHROPIC_KEY_ID = 'anthropic'
```

The IPC handlers (`src/shared/ipc.ts:32-34,57-59` + `src/main/index.ts`) are
**generic by id**: `setApiKey(id, value)` / `hasApiKey(id)` / `deleteApiKey(id)`.
So storing/reading an `openai` key needs **no new IPC** — only a new id
constant. `getSecret` is the main-only read path the backend uses.

### Backend registration + dispatch — `src/main/index.ts:67-111`

```ts
export function registerIpc(): void {
  registerBackend(new ClaudeCliBackend({ log: createFileLogger(app.getPath('logs')) }))
  registerBackend(new AnthropicApiBackend())
  // ...
  ipcMain.handle(IPC.startGeneration, async (_event, req: GenerateRequest) => {
    const backend = getBackend(req.backendId ?? DEFAULT_BACKEND_ID)
    // ...
  })
}
```

### The renderer backend list — `src/renderer/src/models.ts:13-18`

```ts
export const BACKENDS = [
  { id: 'claude-cli', label: 'Claude CLI' },
  { id: 'anthropic-api', label: 'Anthropic API' }
] as const
```

The Settings "Backend" `SingleSelect` renders from `BACKENDS`
(`SettingsView.tsx:271-278`).

### The Developer API-key field — `src/renderer/src/components/settings/SettingsView.tsx:368-435`

`DeveloperSection` currently renders **one** key field, hardcoded to the
`'anthropic'` id:

```tsx
function DeveloperSection(): JSX.Element {
  const [hasKey, setHasKey] = useState(false)
  const [draft, setDraft] = useState('')
  // ...
  useEffect(() => { window.planfold.hasApiKey('anthropic').then(setHasKey) }, [])
  const save = async () => { /* setApiKey('anthropic', value) */ }
  const remove = async () => { /* deleteApiKey('anthropic') */ }
  return (
    <>
      <h2 …>Developer</h2>
      <div className="flex items-start gap-7 border-b border-line py-6 last:border-b-0">
        … <input aria-label="Anthropic API key" placeholder={hasKey ? 'Replace stored key…' : 'sk-ant-…'} … />
        <Button … onClick={save}>Save</Button>
        {hasKey && <Button … onClick={remove}>Remove</Button>}
      </div>
    </>
  )
}
```

This plan extracts the row into a reusable `ApiKeyRow` and renders two rows
(Anthropic + OpenAI). The existing developer test
(`SettingsView.developer.test.tsx`) asserts `setApiKey('anthropic', …)` and
clicks `getByText('Save')` — with two Save buttons that text query becomes
ambiguous, so Step 7 gives each button an `aria-label` and updates the test to
query by role+name.

### The existing developer test — `src/renderer/src/components/settings/SettingsView.developer.test.tsx`

```ts
it('saves a typed key via setApiKey', async () => {
  openDeveloper()
  const input = await screen.findByLabelText('Anthropic API key')
  fireEvent.change(input, { target: { value: 'test-key-123' } })
  fireEvent.click(screen.getByText('Save'))
  await waitFor(() => expect(planfold.setApiKey).toHaveBeenCalledWith('anthropic', 'test-key-123'))
})
it('shows configured state and removes the key', async () => { /* clicks getByText('Remove'); deleteApiKey('anthropic') */ })
```

### OpenAI Responses API facts (the loop relies on these — verified at install in Step 2)

- SDK: `openai` (`pnpm add openai`). Client: `new OpenAI({ apiKey })`.
- Streaming a turn: `client.responses.stream({ model, instructions, input, tools, reasoning })`
  returns an async-iterable of stream events with a `finalResponse()` method
  (analogous to Anthropic's `.stream(...).finalMessage()`).
- **Input** is an array of items: user turns `{ role: 'user', content: string }`;
  tool results `{ type: 'function_call_output', call_id, output }`. The model's
  own output items (including `function_call` items) are echoed back into `input`
  before their outputs.
- **Tools** (function tools, Responses shape — flat, not nested under `function`):
  `{ type: 'function', name, description, parameters: <JSON schema>, strict: false }`.
- **Reasoning effort**: `reasoning: { effort: 'low' | 'medium' | 'high' }`.
- **Stream event types** used here: `response.output_text.delta` (→ text),
  `response.reasoning_summary_text.delta` (→ thinking). Others are ignored.
- **`finalResponse().output`**: an array of items. `function_call` items carry
  `{ type: 'function_call', name, arguments (JSON string), call_id }`. When the
  output contains no `function_call` items the turn is final → `done`.
- Default model: there is no Codex/OpenAI id in the app's `MODELS` dropdown
  (Claude-only), so this backend defaults to `gpt-5-codex` and honours
  `req.model` only when it is a Codex/OpenAI id (`codexModel`, same gating as
  Plan 023).

### Repo conventions to match

- Main-process **relative** imports; **no source comments**; co-located Vitest
  tests; **deps-injection test seam** (the `transport`/`getKey` overrides);
  `fs/promises` for fs. The renderer uses `@shared`/`@ui` aliases and Tailwind
  utility classes (see `SettingsView.tsx`).
- **Security invariant (Plan 082 §2e)**: every tool file access is bounded by
  `assertInsideDirs`. This plan inherits it by reusing `executeTool` — do not
  add a tool that bypasses it.
- **No key or secret is logged or sent to the renderer.** `getSecret` is
  main-only; the renderer only sets/clears the key by id and selects the backend.

## Commands you will need

This project uses **pnpm** (`pnpm-lock.yaml`; `packageManager: pnpm@10.15.0`).
Run from the repo root `E:\development\projects\planfold`.

| Purpose       | Command                                              | Expected         |
| ------------- | ---------------------------------------------------- | ---------------- |
| Add SDK       | `pnpm add openai`                                    | exit 0           |
| Typecheck     | `pnpm typecheck`                                     | exit 0           |
| Tests         | `pnpm test`                                          | all pass         |
| One file      | `pnpm test -- codex-api-backend`                     | new tests pass   |
| Build         | `pnpm build`                                          | exit 0           |

Installing `openai` **is** expected (this ships a new backend).

## Scope

**In scope** (create/modify only these):

- `package.json` / `pnpm-lock.yaml` (the new `openai` dep)
- `src/main/secrets.ts` (add `export const OPENAI_KEY_ID = 'openai'` — one line)
- `src/main/agent/openai-tools.ts` (create — `OPENAI_TOOLS` schema; re-exports `executeTool`)
- `src/main/agent/codex-api-backend.ts` (create — the agent loop)
- `src/main/agent/codex-api-backend.test.ts` (create)
- `src/main/index.ts` (register the new backend — import + one line)
- `src/renderer/src/models.ts` (add the `BACKENDS` entry — one line)
- `src/renderer/src/components/settings/SettingsView.tsx` (extract `ApiKeyRow`, add the OpenAI row)
- `src/renderer/src/components/settings/SettingsView.developer.test.tsx` (update queries; add OpenAI-row tests)
- `docs/plans/README.md` (status row)

**Out of scope** (do NOT touch):

- `src/main/agent/anthropic-tools.ts` — reused unchanged (do not rename here).
- `src/main/agent/anthropic-api-backend.ts`, `claude-cli-backend.ts`,
  `codex-cli-backend.ts`, `map*.ts`, `runner.ts` — unchanged.
- `src/shared/ipc.ts` — the key IPC is already generic by id; **no new IPC**.
- `src/shared/agent.ts` — `backendId` already exists.
- The Settings `MODELS` dropdown — staying Claude-only is intentional (the
  backend defaults its own model). Do not add OpenAI model ids to the picker.
- `src/shared/providers.ts` — does not exist; do NOT create it.

## Git workflow

- Branch: `advisor/085-codex-api-backend`.
- Conventional commits, e.g. `feat(agent): Codex API backend (OpenAI Responses loop)`.
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1 — Add the OpenAI key id to `src/main/secrets.ts`

Append next to `ANTHROPIC_KEY_ID` (`secrets.ts:69`):

```ts
/** Convenience alias used by the Codex API backend (Plan 085). */
export const OPENAI_KEY_ID = 'openai'
```

**Verify**: `pnpm typecheck` → exit 0.

### Step 2 — Install the OpenAI SDK

```
pnpm add openai
```

**Verify**: `pnpm typecheck` → exit 0;
`node -e "require('openai')"` → exit 0.

> If the installed `openai` SDK does not expose
> `client.responses.stream(params, { signal })` returning an async-iterable with
> a `finalResponse()` method, STOP (see STOP conditions) — the loop in Step 4
> depends on that surface. Report the actual SDK shape (e.g. it may be
> `client.responses.create({ stream: true })` returning an async-iterator with a
> different completion accessor).

### Step 3 — Create the OpenAI tool schema `src/main/agent/openai-tools.ts`

The execution is reused from `anthropic-tools.ts`; only the advertised schema
shape differs (Responses function-tool format).

```ts
import { executeTool, assertInsideDirs } from './anthropic-tools'

export { executeTool, assertInsideDirs }

/** Responses-API function tools (flat shape). Same three read-only tools as the CLI/Anthropic backends. */
export const OPENAI_TOOLS = [
  {
    type: 'function' as const,
    name: 'Read',
    description: 'Read a file from disk',
    parameters: {
      type: 'object',
      properties: { file_path: { type: 'string' } },
      required: ['file_path'],
      additionalProperties: false
    },
    strict: false
  },
  {
    type: 'function' as const,
    name: 'Grep',
    description: 'Search file contents by regular-expression pattern',
    parameters: {
      type: 'object',
      properties: { pattern: { type: 'string' }, path: { type: 'string' } },
      required: ['pattern'],
      additionalProperties: false
    },
    strict: false
  },
  {
    type: 'function' as const,
    name: 'Glob',
    description: 'Find files matching a glob pattern',
    parameters: {
      type: 'object',
      properties: { pattern: { type: 'string' } },
      required: ['pattern'],
      additionalProperties: false
    },
    strict: false
  }
]
```

**Verify**: `pnpm typecheck` → exit 0.

### Step 4 — Implement the agent loop `src/main/agent/codex-api-backend.ts`

The transport is injected (test seam — same idea as `AnthropicApiBackend`).

```ts
import OpenAI from 'openai'
import type { AgentBackend, AgentHandle } from './backend'
import type { ActivityKind, AgentEvent, GenerateRequest } from '../../shared/agent'
import { CREATE_CONTRACT, REVISE_CONTRACT, buildPrompt } from './runner'
import { OPENAI_TOOLS, executeTool } from './openai-tools'
import { getSecret, OPENAI_KEY_ID } from '../secrets'

const MAX_ITERATIONS = 20
const CODEX_DEFAULT_MODEL = 'gpt-5-codex'

function codexModel(model?: string): string {
  if (model && /^(gpt|o\d|codex)/i.test(model)) return model
  return CODEX_DEFAULT_MODEL
}

function clampEffort(effort?: string): 'low' | 'medium' | 'high' | undefined {
  if (effort === 'low' || effort === 'medium' || effort === 'high') return effort
  if (effort === 'xhigh' || effort === 'max') return 'high'
  return undefined
}

/** Map a Responses stream event to text/thinking AgentEvents (never throws). */
export function mapResponsesEvent(raw: unknown): AgentEvent[] {
  if (typeof raw !== 'object' || raw === null) return []
  const e = raw as Record<string, any>
  if (e.type === 'response.output_text.delta' && typeof e.delta === 'string') {
    return [{ type: 'text', text: e.delta }]
  }
  if (e.type === 'response.reasoning_summary_text.delta' && typeof e.delta === 'string') {
    return [{ type: 'thinking', text: e.delta }]
  }
  return []
}

interface ResponsesTurn {
  [Symbol.asyncIterator](): AsyncIterator<unknown>
  finalResponse(): Promise<{ output: Array<Record<string, any>> }>
}

export interface CodexTransport {
  stream(params: unknown, signal: AbortSignal): ResponsesTurn
}

export interface CodexBackendDeps {
  transport?: CodexTransport
  getKey?: () => Promise<string | null>
}

function realTransport(apiKey: string): CodexTransport {
  const client = new OpenAI({ apiKey })
  return {
    stream: (params, signal) =>
      client.responses.stream(params as never, { signal }) as unknown as ResponsesTurn
  }
}

const ACTIVITY_KIND: Record<string, ActivityKind> = { Read: 'read', Grep: 'grep', Glob: 'glob' }

export class CodexApiBackend implements AgentBackend {
  readonly id = 'codex-api'
  readonly label = 'Codex API'

  constructor(private readonly deps: CodexBackendDeps = {}) {}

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
      const getKey = this.deps.getKey ?? (() => getSecret(OPENAI_KEY_ID))
      const key = await getKey()
      if (!key && !this.deps.transport) {
        settle({ type: 'error', message: 'No OpenAI API key configured. Add one in Settings.' })
        return
      }
      const transport = this.deps.transport ?? realTransport(key as string)

      const input: Array<Record<string, unknown>> = [{ role: 'user', content: buildPrompt(req) }]
      const reasoning = clampEffort(req.effort)

      for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
        if (cancelled) return
        const turn = transport.stream(
          {
            model: codexModel(req.model),
            instructions: contract,
            input,
            tools: OPENAI_TOOLS,
            ...(reasoning ? { reasoning: { effort: reasoning } } : {})
          },
          controller.signal
        )

        for await (const rawEvent of turn) {
          if (cancelled) return
          for (const e of mapResponsesEvent(rawEvent)) onEvent(e)
        }
        if (cancelled) return

        const final = await turn.finalResponse()
        const output = final.output ?? []
        const calls = output.filter((o) => o.type === 'function_call')

        // Echo the model's output items back into the conversation.
        for (const item of output) input.push(item)

        if (calls.length === 0) {
          settle({ type: 'done', ok: true })
          return
        }

        for (const call of calls) {
          const name = String(call.name ?? '')
          let parsed: Record<string, unknown> = {}
          try {
            parsed = JSON.parse(String(call.arguments ?? '{}')) as Record<string, unknown>
          } catch {
            parsed = {}
          }
          onEvent({
            type: 'activity',
            activity: {
              tool: name,
              kind: ACTIVITY_KIND[name] ?? 'tool',
              detail: String(parsed.file_path ?? parsed.pattern ?? '')
            }
          })
          const result = await executeTool(dirs, name, parsed)
          input.push({ type: 'function_call_output', call_id: String(call.call_id ?? ''), output: result })
        }
        if (cancelled) return
      }
      settle({ type: 'done', ok: true })
    }

    run().catch((err) => {
      if (cancelled) return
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

- **Exactly one terminal event** (`done | error`) and **none after `cancel()`** —
  the `settled`/`cancelled` guards + the `cancelled` re-check at every `await`
  boundary (mirror `AnthropicApiBackend`).
- The model id is **forced to a Codex id** (`codexModel`) — the Claude-only UI
  model dropdown never reaches OpenAI as a model name.
- Every tool access goes through `executeTool`, which is bounded by
  `assertInsideDirs` — do not add an unbounded file path.
- If the real Responses output echoes function-call items in a shape that the
  API rejects on the next turn (e.g. it needs `previous_response_id` instead of
  re-sent items), that surfaces as an API error → STOP and report (see STOP
  conditions); do not silently switch strategies.

**Verify**: `pnpm typecheck` → exit 0.

### Step 5 — Register the backend in `src/main/index.ts`

**5a.** Add the import next to the other backend imports (`index.ts:20-22`):

```ts
import { CodexApiBackend } from './agent/codex-api-backend'
```

**5b.** Register it inside `registerIpc()` (`index.ts:68-69`):

```ts
  registerBackend(new AnthropicApiBackend())
  registerBackend(new CodexApiBackend())
```

The key lookup runs at `start()` time, so registering with no key configured is
safe — a run without a key fails cleanly with the "No OpenAI API key" error.

**Verify**: `pnpm typecheck` → exit 0; `pnpm build` → exit 0; `pnpm test` → all
pass (existing suites unaffected).

### Step 6 — Add the backend to the renderer picker — `src/renderer/src/models.ts`

```ts
export const BACKENDS = [
  { id: 'claude-cli', label: 'Claude CLI' },
  { id: 'anthropic-api', label: 'Anthropic API' },
  { id: 'codex-api', label: 'Codex API' }
] as const
```

(If Plan 023 has already landed, `codex-cli` is also present — keep both; append
`codex-api`.)

**Verify**: `pnpm typecheck` → exit 0.

### Step 7 — Add the OpenAI key field to `SettingsView.tsx`

Refactor `DeveloperSection` (`SettingsView.tsx:368-435`) to render a reusable
row twice. Replace the whole `DeveloperSection` function with:

```tsx
function ApiKeyRow({
  keyId,
  label,
  placeholder,
  usedBy
}: {
  keyId: string
  label: string
  placeholder: string
  usedBy: string
}): JSX.Element {
  const [hasKey, setHasKey] = useState(false)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    window.planfold.hasApiKey(keyId).then(setHasKey)
  }, [keyId])

  const save = async (): Promise<void> => {
    const value = draft.trim()
    if (!value) return
    setBusy(true)
    setError(null)
    try {
      await window.planfold.setApiKey(keyId, value)
      setHasKey(true)
      setDraft('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not store the key')
    } finally {
      setBusy(false)
    }
  }

  const remove = async (): Promise<void> => {
    setBusy(true)
    await window.planfold.deleteApiKey(keyId)
    setHasKey(false)
    setBusy(false)
  }

  return (
    <div className="flex items-start gap-7 border-b border-line py-6 last:border-b-0">
      <div className="min-w-0 flex-1">
        <div className="text-[14.5px] font-medium text-ink">{label}</div>
        <div className="mt-1.5 text-[12.5px] leading-[1.55] text-ink-soft">
          Used by the "{usedBy}" backend. Stored encrypted by your OS; it is never saved in app
          settings or sent back to this window.
          {hasKey && <strong> A key is configured.</strong>}
          {error && (
            <span role="alert"> {error}</span>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <input
          type="password"
          aria-label={label}
          placeholder={hasKey ? 'Replace stored key…' : placeholder}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="rounded-[9px] border border-line bg-[var(--code-bg)] px-[11px] py-2 font-mono text-[12.5px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Save ${label}`}
          onClick={save}
          disabled={busy || !draft.trim()}
        >
          Save
        </Button>
        {hasKey && (
          <Button variant="ghost" size="sm" aria-label={`Remove ${label}`} onClick={remove} disabled={busy}>
            Remove
          </Button>
        )}
      </div>
    </div>
  )
}

function DeveloperSection(): JSX.Element {
  return (
    <>
      <h2 className="mb-2.5 font-read text-[26px] font-semibold leading-[1.15]">Developer</h2>
      <p className="mb-10 text-[13.5px] leading-[1.5] text-ink-soft">Advanced agent configuration.</p>
      <ApiKeyRow keyId="anthropic" label="Anthropic API key" placeholder="sk-ant-…" usedBy="Anthropic API" />
      <ApiKeyRow keyId="openai" label="OpenAI API key" placeholder="sk-…" usedBy="Codex API" />
    </>
  )
}
```

This keeps the Anthropic row byte-for-byte equivalent in behavior (same id,
`aria-label="Anthropic API key"`, same Save/Remove), and adds the OpenAI row.
The Save/Remove buttons now carry `aria-label`s so the tests can disambiguate.

**Verify**: `pnpm typecheck` → exit 0. (The developer test will fail until
Step 8 — its `getByText('Save')` is now ambiguous. That is expected.)

### Step 8 — Update + extend the developer test

In `src/renderer/src/components/settings/SettingsView.developer.test.tsx`,
replace the two existing tests' button queries with role+name queries, and add
two tests for the OpenAI row:

```ts
it('saves a typed Anthropic key via setApiKey', async () => {
  openDeveloper()
  const input = await screen.findByLabelText('Anthropic API key')
  fireEvent.change(input, { target: { value: 'test-key-123' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save Anthropic API key' }))
  await waitFor(() => expect(planfold.setApiKey).toHaveBeenCalledWith('anthropic', 'test-key-123'))
})

it('saves a typed OpenAI key via setApiKey', async () => {
  openDeveloper()
  const input = await screen.findByLabelText('OpenAI API key')
  fireEvent.change(input, { target: { value: 'sk-openai-xyz' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save OpenAI API key' }))
  await waitFor(() => expect(planfold.setApiKey).toHaveBeenCalledWith('openai', 'sk-openai-xyz'))
})

it('shows configured state and removes the Anthropic key', async () => {
  planfold.hasApiKey.mockResolvedValue(true)
  openDeveloper()
  await screen.findAllByText(/A key is configured/)
  fireEvent.click(screen.getByRole('button', { name: 'Remove Anthropic API key' }))
  await waitFor(() => expect(planfold.deleteApiKey).toHaveBeenCalledWith('anthropic'))
})
```

> `hasApiKey` is mocked once for all ids; with `mockResolvedValue(true)` both
> rows show "A key is configured." — hence `findAllByText`. The placeholder
> string `sk-openai-xyz` is a clearly-fake test value; never put a real key in a
> test.

**Verify**: `pnpm test -- SettingsView.developer` → all tests pass (2 updated +
1 new OpenAI-save = the file's tests green).

### Step 9 — Test the agent loop `src/main/agent/codex-api-backend.test.ts`

Fake transport replaying one tool-using turn then a final turn — no network, no
real key.

```ts
import { describe, it, expect } from 'vitest'
import { CodexApiBackend, type CodexTransport, mapResponsesEvent } from './codex-api-backend'
import type { AgentEvent } from '../../shared/agent'

const TURN_1_EVENTS = [
  { type: 'response.reasoning_summary_text.delta', delta: 'considering…' },
  { type: 'response.output_text.delta', delta: '# Plan\n' },
  { type: 'response.output_text.delta', delta: '## Approach\n' }
]

function fakeTransport(): CodexTransport {
  let turn = 0
  return {
    stream() {
      const current = turn++
      const events = current === 0 ? TURN_1_EVENTS : []
      return {
        async *[Symbol.asyncIterator]() {
          for (const e of events) yield e
        },
        async finalResponse() {
          if (current === 0) {
            return {
              output: [
                { type: 'message', content: '# Plan\n## Approach\n' },
                {
                  type: 'function_call',
                  name: 'Read',
                  arguments: JSON.stringify({ file_path: 'src/auth.ts' }),
                  call_id: 'call_01'
                }
              ]
            }
          }
          return { output: [{ type: 'message', content: 'done' }] }
        }
      }
    }
  }
}

describe('mapResponsesEvent', () => {
  it('maps output_text delta to text and reasoning delta to thinking', () => {
    expect(mapResponsesEvent({ type: 'response.output_text.delta', delta: 'hi' })).toEqual([
      { type: 'text', text: 'hi' }
    ])
    expect(
      mapResponsesEvent({ type: 'response.reasoning_summary_text.delta', delta: 'mm' })
    ).toEqual([{ type: 'thinking', text: 'mm' }])
    expect(mapResponsesEvent(null)).toEqual([])
  })
})

describe('CodexApiBackend', () => {
  it('produces the AgentEvent sequence from a streamed tool-using run', async () => {
    const events: AgentEvent[] = []
    const backend = new CodexApiBackend({
      transport: fakeTransport(),
      getKey: async () => 'unused-with-fake-transport'
    })
    await new Promise<void>((done) => {
      backend.start({ task: 'plan it', contextDirs: [process.cwd()], backendId: 'codex-api' }, (e) => {
        events.push(e)
        if (e.type === 'done' || e.type === 'error') done()
      })
    })
    expect(events).toEqual([
      { type: 'thinking', text: 'considering…' },
      { type: 'text', text: '# Plan\n' },
      { type: 'text', text: '## Approach\n' },
      { type: 'activity', activity: { tool: 'Read', kind: 'read', detail: 'src/auth.ts' } },
      { type: 'done', ok: true }
    ])
  })

  it('emits an error when no key is configured and no transport is injected', async () => {
    const events: AgentEvent[] = []
    const backend = new CodexApiBackend({ getKey: async () => null })
    await new Promise<void>((done) => {
      backend.start({ task: 'x', backendId: 'codex-api' }, (e) => {
        events.push(e)
        if (e.type === 'error') done()
      })
    })
    expect(events[0]).toEqual({ type: 'error', message: expect.stringContaining('No OpenAI API key') })
  })

  it('does not emit a terminal event after cancel()', async () => {
    const events: AgentEvent[] = []
    const backend = new CodexApiBackend({ transport: fakeTransport(), getKey: async () => 'x' })
    const handle = backend.start({ task: 'x', contextDirs: [process.cwd()], backendId: 'codex-api' }, (e) =>
      events.push(e)
    )
    handle.cancel()
    await new Promise((r) => setTimeout(r, 20))
    expect(events.some((e) => e.type === 'done' || e.type === 'error')).toBe(false)
  })
})
```

> The fake's `Read` call runs `executeTool` against `process.cwd()` (in bounds),
> so it executes for real and returns a string; the second turn has no
> function_call → `done`. If `src/auth.ts` does not exist, `executeTool` returns
> an `Error: …` string and the loop still ends on turn 2 — the asserted event
> sequence is unaffected.

**Verify**: `pnpm test -- codex-api-backend` → all 4 tests pass.

### Step 10 — Full verification

```
pnpm typecheck
pnpm test
pnpm build
```

All three must succeed. `pnpm test` must show the prior suite **plus** the new
`codex-api-backend` (4) and the updated/added `SettingsView.developer` tests,
with no existing test regressing.

## Test plan

- **`codex-api-backend.test.ts`**: `mapResponsesEvent` text/thinking/none; the
  full streamed tool-using sequence; no-key → error; cancel → no terminal event.
  Fake transport mirrors the OpenAI Responses stream — no network, no real key.
  Pattern source: `src/main/agent/anthropic-api-backend.test.ts`.
- **`SettingsView.developer.test.tsx`**: Anthropic save (updated query), OpenAI
  save (new), Anthropic remove (updated query). Pattern source: the file's own
  existing tests + the role+name disambiguation.
- The bounded-tool security tests already exist (`anthropic-tools.test.ts`, Plan
  082) and cover `executeTool`'s out-of-bounds rejection — reused, not
  duplicated.
- Verification: `pnpm test` → all pass including the new tests; existing
  `anthropic-api-backend.test.ts`, `registry.test.ts`, `secrets.test.ts` stay
  green.

## Done criteria

ALL must hold:

- [ ] `pnpm typecheck` exits 0.
- [ ] `pnpm test` exits 0; `codex-api-backend.test.ts` (4) passes; the
      `SettingsView.developer` tests pass; the full prior suite stays green.
- [ ] `pnpm build` exits 0.
- [ ] `getBackend('codex-api')` resolves — `grep -n "CodexApiBackend"
      src/main/index.ts` shows the import + the `registerBackend` call.
- [ ] `OPENAI_KEY_ID === 'openai'` exists in `src/main/secrets.ts`.
- [ ] `BACKENDS` in `src/renderer/src/models.ts` includes
      `{ id: 'codex-api', label: 'Codex API' }`.
- [ ] Settings → Developer shows both an "Anthropic API key" and an "OpenAI API
      key" field (the new developer tests are the guard).
- [ ] `grep -rn "OPENAI_KEY_ID\|openai-tools\|codex-api" src/preload src/renderer/src/App.tsx`
      shows the key/backend stay main-side; the renderer only selects the
      backend by id and sets the key by id (no key-read path to the renderer).
- [ ] `src/main/agent/anthropic-tools.ts` is unmodified (`git diff --stat`).
- [ ] `src/shared/ipc.ts` is unmodified (no new IPC needed).
- [ ] No files outside the in-scope list are modified (`git status`), except
      `docs/plans/README.md`.
- [ ] `docs/plans/README.md` status row for Plan 085 updated.

## STOP conditions

Stop and report back (do not improvise) if:

- The `AgentBackend`/registry/secrets/`BACKENDS` excerpts in "Current state" do
  not match the live code (the architecture drifted since this plan).
- The installed `openai` SDK does not provide
  `client.responses.stream(params, { signal })` returning an async-iterable with
  a `finalResponse()` method — report the actual SDK surface so the loop can be
  re-fitted (e.g. `responses.create({ stream: true })`).
- A real run returns an OpenAI "model not found" error for `gpt-5-codex` — report
  the rejected id so the default model can be corrected (the id is the one
  externally-verified input, like Plan 023's CLI flags).
- A real run rejects the re-sent `function_call` output items (the API wants
  `previous_response_id` state instead of echoed items) — report the API error;
  the conversation-threading strategy needs adjustment.
- `runner.ts` no longer exports `CREATE_CONTRACT`/`REVISE_CONTRACT`/`buildPrompt`,
  or `anthropic-tools.ts` no longer exports `executeTool`/`assertInsideDirs`.
- A step's verification fails twice after a reasonable fix attempt.
- The work appears to require touching an out-of-scope file (e.g. you find
  yourself adding IPC to `ipc.ts`, editing `anthropic-tools.ts`, or creating
  `src/shared/providers.ts` — none should be necessary).

## Maintenance notes

- **Reviewer focus**: (1) the `settled`/`cancelled` guards — exactly one
  terminal event, none after cancel; (2) every `executeTool` path is bounded by
  `assertInsideDirs` (reused from Plan 082); (3) no key or secret is logged or
  sent to the renderer; (4) the model id forced to a Codex id (a Claude id can
  never reach OpenAI).
- **`anthropic-tools.ts` is now shared by three backends** (Anthropic API +
  Codex API via `openai-tools.ts`'s re-export). A future cleanup could rename it
  to a neutral `tools.ts` and update the two importers — deliberately deferred
  here to keep this plan's diff focused.
- **Deferred (do not scope-creep):**
  - Codex/OpenAI model ids in the Settings model dropdown (the backend defaults
    its own model today). The successor to the superseded Plan 025: make the
    `MODELS` dropdown backend-aware on `BACKENDS`/`backendId`, not a `Provider`
    registry.
  - Usage/cost telemetry (`response.completed` carries usage) — same deferral as
    Plan 082.
  - Effort→reasoning parity across CLI and API is already aligned (both clamp to
    low/medium/high); revisit only if OpenAI adds finer levels.
- **Companion plan**: 023 is the Codex **CLI** backend; this is the **API** one.
  They share only the `AgentBackend` contract and the bounded-tool executor.
