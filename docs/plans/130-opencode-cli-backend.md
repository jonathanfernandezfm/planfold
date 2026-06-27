# Plan 130: OpenCode CLI backend (`opencode-cli` AgentBackend)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat 4d6edbc..HEAD -- src/main/agent/ src/main/index.ts src/renderer/src/models.ts src/renderer/src/settings/useSettings.ts src/renderer/src/components/icons/ProviderIcon.tsx src/shared/agent.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> material mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: MED (spawns an external CLI; output shape verified against the
  opencode 1.17.x `run --format json` emitter in `packages/opencode/src/cli/cmd/run.ts`,
  not a live end-to-end capture)
- **Depends on**: none (Plan 080's `AgentBackend` registry already shipped —
  `getBackend`/`registerBackend` exist on `main`)
- **Category**: feature (agent backend)
- **Planned at**: commit `4d6edbc`, 2026-06-27

## Why this matters

Planfold can generate plans with four backends today — the local `claude` CLI
(`ClaudeCliBackend`), the Anthropic Messages API (`AnthropicApiBackend`), the
OpenAI Codex API (`CodexApiBackend`), and the local `codex` CLI
(`CodexCliBackend`) — all registered in `src/main/index.ts:73-76`. Users who run
the **OpenCode CLI** (`opencode`, installed via `npm i -g opencode-ai` or the
install script at opencode.ai) cannot use it from Planfold.

This plan adds a fifth backend, `OpenCodeCliBackend` (id `opencode-cli`), that
spawns `opencode run --format json` and normalizes its NDJSON event stream to the
shared `AgentEvent` vocabulary via a new `mapOpenCodeEvent` mapper — exactly the
shape `CodexCliBackend` already uses. After this plan a user with OpenCode
installed picks the "OpenCode" provider in the provider/model picker and
generates a plan with it. No API key is involved (OpenCode uses its own local
auth via `opencode auth login`), so this is a **CLI-only** provider — there is no
`opencode-api` transport.

## Current state

### The backend abstraction this plan implements — `src/main/agent/backend.ts:27`

```ts
export interface AgentBackend {
  /** Stable identifier, e.g. 'claude-cli' | 'anthropic-api' | 'codex-cli' */
  readonly id: string
  /** Human-readable label for Settings UI */
  readonly label: string
  start(req: GenerateRequest, onEvent: (event: AgentEvent) => void): AgentHandle
  status?(): Promise<BackendStatus> | BackendStatus
}
```

Invariants the doc-comment states and this backend MUST honour: exactly one
terminal event (`done | error`) per run; no events after `cancel()`; `cancel()`
idempotent.

### Where backends are registered — `src/main/index.ts:72-76`

```ts
export function registerIpc(): void {
  registerBackend(new ClaudeCliBackend({ log: createFileLogger(app.getPath('logs')) }))
  registerBackend(new AnthropicApiBackend())
  registerBackend(new CodexApiBackend())
  registerBackend(new CodexCliBackend({ log: createFileLogger(app.getPath('logs')) }))
  // ... ipc handlers; startGeneration dispatches via getBackend(req.backendId ?? DEFAULT_BACKEND_ID) ...
}
```

`req.backendId` already exists on `GenerateRequest` (`src/shared/agent.ts:31-32`).
**No change to `GenerateRequest` is needed** — an OpenCode request is just
`{ ..., backendId: 'opencode-cli' }`.

### The CLI backend pattern to mirror — `src/main/agent/codex-cli-backend.ts:51`

```ts
export class CodexCliBackend implements AgentBackend {
  readonly id = 'codex-cli'
  readonly label = 'Codex CLI'
  constructor(private readonly deps: CodexDeps = {}) {}
  start(req: GenerateRequest, onEvent: (event: AgentEvent) => void): AgentHandle { /* ... */ }
  status(): BackendStatus { /* isCliInstalled('codex') */ }
}
```

`CodexCliBackend` owns its own spawn + stream loop (it does **not** reuse
`runAgent`, which is Claude-specific). `OpenCodeCliBackend` copies that loop
verbatim, substituting `opencode` + `mapOpenCodeEvent`. The relevant streaming
plumbing (`createLineBuffer`, the `settled` guard, stdout/stderr/close/error
handlers, `kill()` on cancel, prompt written to `stdin` with `shell: true`) is at
`src/main/agent/codex-cli-backend.ts:83-134` and `src/main/agent/runner.ts:152-213`.

`runner.ts` exports the three system-prompt contracts and the prompt builder this
backend reuses (`runner.ts:52-69`, `79-94`): `CREATE_CONTRACT`, `REVISE_CONTRACT`,
`EDIT_CONTRACT`, and `buildPrompt`. `codex-cli-backend.ts:47-49` shows the
contract+prompt combination this plan copies:

```ts
export function buildCodexInput(req, contract): string {
  return contract ? `${contract}\n\n--- TASK ---\n${buildPrompt(req)}` : buildPrompt(req)
}
```

### The renderer provider list — `src/renderer/src/models.ts:24-51`

```ts
export type ProviderId = 'claude' | 'codex'
export const PROVIDERS: ProviderDef[] = [
  { id: 'claude', ..., transports: [{ kind: 'cli', backendId: 'claude-cli', ... }, { kind: 'api', backendId: 'anthropic-api', ... }] },
  { id: 'codex',  ..., transports: [{ kind: 'cli', backendId: 'codex-cli', ... }, { kind: 'api', backendId: 'codex-api', ... }] }
]
```

`providerReady`/`pickBackendId` (`models.ts:78-102`) iterate `p.transports`, so a
provider with only a `cli` transport type-checks and behaves correctly (it simply
has no API fallback). `TransportEnable = Record<ProviderId, Record<TransportKind, boolean>>`
(`models.ts:54`) — adding `'opencode'` to `ProviderId` forces every
`TransportEnable` literal to grow an `opencode` key.

### The settings default-providers map — `src/renderer/src/settings/useSettings.ts:17-20, 55-58`

```ts
const DEFAULT_PROVIDERS: TransportEnable = {
  claude: { cli: true, api: true },
  codex: { cli: true, api: true }
}
// ... mergeSettings deep-merges each provider key with `?? true` defaults
```

### The provider icon — `src/renderer/src/components/icons/ProviderIcon.tsx:14-58`

Returns an inline SVG per provider, keyed on `provider`. Colors are **baked in**
so the marks keep their identity in both light and dark themes (no `dark:`
variants). The `codex` arm is the model for the new `opencode` arm.

### OpenCode CLI facts (verified against opencode 1.17.11 on PATH + the source)

Research path: `opencode --help`, `opencode run --help`, and the emitter in
`packages/opencode/src/cli/cmd/run.ts` (the `emit()` helper inside the `handler`).

- **Binary**: `opencode` (`npm i -g opencode-ai`; on Windows a `.ps1`/`.cmd`
  shim, so `shell: true` is required — same as `claude`/`codex`).
- **Non-interactive run**: `opencode run [message..]`.
- **`--format json`** emits a JSON-Lines (NDJSON) stream on stdout. The emitter
  (`run.ts` → `emit(type, data)`) writes one `JSON.stringify({ type, timestamp,
  sessionID, ...data }) + EOL` per event. Emitted `type` values are exactly:
  `text`, `reasoning`, `tool_use`, `step_start`, `step_finish`, `error`.
- **Prompt delivery via stdin**: when `process.stdin` is not a TTY, `opencode run`
  reads the whole prompt from stdin (`Bun.stdin.text()`) and uses it as the
  message when no positional is given. Planfold writes the prompt to the child's
  stdin and passes **no positional** — identical to the `codex` pattern, which
  avoids cmd.exe arg-splitting under `shell: true`.
- **Permissions in run mode**: non-interactive `opencode run` auto-rejects any
  permission request unless `--dangerously-skip-permissions` is passed. Read-only
  tools (`read`/`grep`/`glob`/`list`) need no permission, so the contract's "You
  may use Read, Grep, and Glob" works out of the box. This backend does NOT pass
  `--dangerously-skip-permissions` (Planfold only plans, never edits).
- **Model**: `--model provider/model` (e.g. `anthropic/claude-…`). OpenCode
  requires the `provider/` prefix; bare ids are invalid. The OpenCode provider's
  only model id is `'opencode'` (no slash), so the backend passes `--model` ONLY
  when the request model contains `/` (see Step 1, `opencodeModel`); otherwise it
  omits the flag and lets OpenCode use its configured default.
- **Variant / effort**: `--variant` is a provider-specific reasoning-effort hint
  (e.g. `high`, `max`, `minimal`). The app's `Effort` has 5 levels; this backend
  forwards only `high`/`max` (the unambiguously valid ones) and drops the rest
  (see Step 1, `opencodeVariant`).
- **Working directory**: spawn `cwd` (`dirs[0]`) is sufficient; OpenCode has a
  `--dir` flag but v1 forwards only `dirs[0]` as `cwd` to match `codex-cli`.

**The `--format json` event shapes** (from the emitter + the part schemas in
`packages/schema/src/session-event.ts` and the tool-frame builder in
`packages/opencode/src/cli/cmd/run/tool.ts`):

```
{"type":"text","timestamp":...,"sessionID":"...","part":{"type":"text","text":"# Plan\n...","time":{"start":...,"end":...}}}
{"type":"reasoning","timestamp":...,"sessionID":"...","part":{"type":"reasoning","text":"Considering the format.","time":{"start":...,"end":...}}}
{"type":"tool_use","timestamp":...,"sessionID":"...","part":{"type":"tool","tool":"bash","state":{"status":"completed","title":"ls -la","input":{"command":"ls -la"},"metadata":{...}},"id":"...","callID":"..."}}
{"type":"tool_use","timestamp":...,"sessionID":"...","part":{"type":"tool","tool":"read","state":{"status":"completed","input":{"filePath":"src/main.ts"}},"id":"..."}}
{"type":"error","timestamp":...,"sessionID":"...","error":{"name":"ProviderError","data":{"message":"No provider configured"}}}
{"type":"step_start", ...}   // step boundary; not mapped
{"type":"step_finish", ...}  // step boundary; not mapped
```

The `part.tool` field is one of OpenCode's tool names: `read`, `grep`, `glob`,
`list`, `bash`, `edit`, `write`, `apply_patch`, `task`, `todowrite`, `question`,
`lsp`, `webfetch`, `websearch`, `skill`, `plan_exit`, `batch`, `invalid`.

> **STOP-condition check**: OpenCode **does** have a machine-readable JSON stream
> (`--format json`), so the "no JSON mode" fallback in the task brief is NOT
> needed. This plan maps the JSON events directly.

### Repo conventions to match

- **Main-process imports are relative** (`../../shared/agent`), not aliased — see
  `codex-cli-backend.ts:3`.
- **Deps-injection test seam**: `CodexDeps` (`codex-cli-backend.ts:10-15`)
  exposes `spawn` and `isInstalled` so tests pass a fake child / fake detector.
  `OpenCodeDeps` mirrors it.
- **Co-located Vitest tests** (`*.test.ts` next to source).
- **Styling**: Tailwind utilities in JSX only; **never** `dark:` variants; do not
  edit `global.css`. (This plan's only renderer touch with styling is the baked
  inline SVG icon.)
- **Errors never throw out of the backend** — non-zero exit / `error` event /
  spawn failure all become `{ type: 'error', message }`.

## Commands you will need

This project uses **pnpm**. Run from the repo root (or the worktree root).

| Purpose   | Command          | Expected on success  |
| --------- | ---------------- | -------------------- |
| Typecheck | `pnpm typecheck` | exit 0, no errors    |
| Tests     | `pnpm test`      | all pass             |
| One file  | `pnpm test -- opencode` | the new opencode tests pass |
| Lint      | `pnpm lint`      | exit 0               |
| Build     | `pnpm build`     | completes, no errors |

No new npm dependencies — this backend only spawns a CLI.

## Scope

**In scope** (the only files you may create or modify):

- `src/main/agent/map-opencode.ts` (create — `mapOpenCodeEvent`)
- `src/main/agent/map-opencode.test.ts` (create)
- `src/main/agent/opencode-cli-backend.ts` (create — the backend class)
- `src/main/agent/opencode-cli-backend.test.ts` (create)
- `src/main/index.ts` (register the new backend — one import + one line)
- `src/renderer/src/models.ts` (extend `ProviderId`; add the `opencode` provider)
- `src/renderer/src/settings/useSettings.ts` (`DEFAULT_PROVIDERS` + `mergeSettings`)
- `src/renderer/src/settings/useSettings.test.tsx` (update the asserted provider key set)
- `src/renderer/src/components/icons/ProviderIcon.tsx` (add the `opencode` arm)
- `docs/plans/README.md` (update this plan's status row + dependency note)

**Out of scope** (do NOT touch, even though they look related):

- `src/main/agent/runner.ts`, `claude-cli-backend.ts`, `codex-cli-backend.ts`,
  `map-codex.ts`, `map.ts`, the API backends — unchanged. Do not refactor
  `runAgent`/`CodexCliBackend` to be "generic"; copy the loop into the OpenCode
  backend instead.
- `src/shared/agent.ts` — `backendId` already exists; no change.
- `src/main/secrets.ts` and any API-key code — OpenCode CLI uses local auth, not
  a stored key. There is deliberately **no** `opencode-api` transport.
- `src/shared/providers.ts` — does not exist; do NOT create it.
- `package.json` / `pnpm-lock.yaml` / `.gitignore` — no dependency or config changes.

## Git workflow

- Branch: `advisor/130-opencode-cli-backend`.
- Conventional commits, e.g. `feat(agent): add opencode-cli backend`.

## Steps

### Step 1 — Create the OpenCode backend `src/main/agent/opencode-cli-backend.ts`

Model it on `codex-cli-backend.ts`. The `start()` body is the codex streaming
loop with `opencode` + `mapOpenCodeEvent` substituted. Key differences from
codex: (a) prompt is delivered via stdin (no positional); (b) any `error`/`done`
event returned by the mapper is routed through `settle()` (not raw `onEvent`) so
the "exactly one terminal event" invariant holds when OpenCode emits an `error`
JSON line *and* exits non-zero.

```ts
import { spawn as nodeSpawn } from 'child_process'
import type { AgentBackend, AgentHandle } from './backend'
import type { AgentEvent, GenerateRequest, BackendStatus } from '../../shared/agent'
import { createLineBuffer } from './line-buffer'
import { mapOpenCodeEvent } from './map-opencode'
import { CREATE_CONTRACT, REVISE_CONTRACT, EDIT_CONTRACT, buildPrompt } from './runner'
import { noopLogger, type AgentLogger } from './log'
import { isCliInstalled } from './cli-detect'

export interface OpenCodeDeps {
  spawn?: typeof nodeSpawn
  contractContent?: string
  log?: AgentLogger
  isInstalled?: (bin: string) => boolean
}

/** OpenCode wants `provider/model`; bare ids are invalid, so only forward slashed ids. */
export function opencodeModel(model?: string): string | undefined {
  if (!model) return undefined
  return model.includes('/') ? model : undefined
}

/** OpenCode `--variant` is provider-specific; only forward the unambiguous ones. */
export function opencodeVariant(effort?: string): string | undefined {
  if (effort === 'high') return 'high'
  if (effort === 'xhigh' || effort === 'max') return 'max'
  return undefined
}

export function buildOpenCodeArgs(req: GenerateRequest): string[] {
  const args = ['run', '--format', 'json']
  const model = opencodeModel(req.model)
  if (model) args.push('--model', model)
  const variant = opencodeVariant(req.effort)
  if (variant) args.push('--variant', variant)
  return args
}

export function buildOpenCodeInput(req: GenerateRequest, contract: string): string {
  return contract ? `${contract}\n\n--- TASK ---\n${buildPrompt(req)}` : buildPrompt(req)
}

export class OpenCodeCliBackend implements AgentBackend {
  readonly id = 'opencode-cli'
  readonly label = 'OpenCode CLI'

  constructor(private readonly deps: OpenCodeDeps = {}) {}

  start(req: GenerateRequest, onEvent: (event: AgentEvent) => void): AgentHandle {
    // ... spawn('opencode', buildOpenCodeArgs(req), { cwd: dirs[0], shell: true }) ...
    // ... stdin.end(buildOpenCodeInput(req, contract)) ...
    // ... createLineBuffer -> JSON.parse -> mapOpenCodeEvent ...
    // ... terminal events (error/done) routed through settle(); non-terminal via onEvent ...
    // ... close: code===0 -> settle(done); else settle(error) ...
  }

  status(): BackendStatus {
    const installed = this.deps.isInstalled?.('opencode') ?? isCliInstalled('opencode')
    return { id: this.id, ready: installed, detail: installed ? 'Installed' : '`opencode` not found on PATH' }
  }
}
```

Notes:
- The contract is **prepended** to the prompt and the whole thing is written to
  stdin (OpenCode has no `--append-system-prompt` flag). This mirrors `codex`'s
  stdin delivery (`codex-cli-backend.ts:70-73`).
- Extra context dirs beyond `dirs[0]` are **not** forwarded in v1 — matches
  `codex-cli`. Multi-dir context is a deferred follow-up (see Maintenance notes).

**Verify**: `pnpm typecheck` → exit 0 (will fail until Step 2 creates
`map-opencode.ts`; run it after Step 2 if it errors only on the missing import).

### Step 2 — Create the event mapper `src/main/agent/map-opencode.ts`

Translates `opencode run --format json` NDJSON lines to `AgentEvent[]`. Never
throws — unknown lines return `[]` (mirrors `mapClaudeEvent`/`mapCodexEvent`).

Maps: `text` → `text`; `reasoning` → `thinking`; `tool_use` → `activity`;
`error` → `error`; everything else (`step_start`, `step_finish`, unknown) → `[]`.
The activity `kind` is derived from `part.tool` (`read`/`grep`/`glob`/`bash`/`edit`
…, default `tool`); the `detail` prefers `part.state.title`, else a useful field
from `part.state.input` (`command`/`filePath`/`pattern`/…), else the tool name.
The error message prefers `error.data.message`, else `error.message`, else
`error.name`, else a generic string.

**Verify**: `pnpm typecheck` → exit 0.

### Step 3 — Add the tests

**3a.** `src/main/agent/map-opencode.test.ts` — inject fake parsed objects
directly (the codex test pattern). Must cover: a `text` event → `text`; a
`reasoning` event → `thinking`; a `tool_use` event → `activity`; an `error` event
→ `error`; an unknown/`step_*` line → `[]`; plus the non-object guard.

**3b.** `src/main/agent/opencode-cli-backend.test.ts` — model on
`codex-cli-backend.test.ts` (`fakeChild` + `spawn.mock`). Cover: id/label; spawn
args (`run`/`--format`/`json`) + `cwd=dirs[0]` + `shell:true` + prompt via stdin
and **no** positional; model gating (bare `'opencode'` omits `--model`); variant
clamp (`xhigh` → `--variant max`); an end-to-end `text` line → `text` event +
`done` on clean close; `status()` via injected `isInstalled` (and the not-found
case).

**Verify**: `pnpm test -- opencode` → all new tests pass.

### Step 4 — Register the backend in `src/main/index.ts`

Add the import near the existing backend imports (`index.ts:21-24`):

```ts
import { OpenCodeCliBackend } from './agent/opencode-cli-backend'
```

Register it inside `registerIpc()` right after the other CLI backends
(`index.ts:73-76`), passing the file logger like the other CLI backends:

```ts
  registerBackend(new OpenCodeCliBackend({ log: createFileLogger(app.getPath('logs')) }))
```

**Verify**: `pnpm typecheck` → exit 0; `pnpm build` → exit 0.

### Step 5 — Surface OpenCode in the renderer

**5a. `src/renderer/src/models.ts`** — extend the provider type and list:

```ts
export type ProviderId = 'claude' | 'codex' | 'opencode'
// ...in PROVIDERS, after the codex entry:
{
  id: 'opencode',
  label: 'OpenCode',
  models: [{ id: 'opencode', label: 'OpenCode' }],
  transports: [{ kind: 'cli', backendId: 'opencode-cli', label: 'OpenCode CLI' }]
}
```

Only a `cli` transport — OpenCode has no API transport. `providerReady`/
`pickBackendId` iterate `p.transports`, so a single-transport provider works.

**5b. `src/renderer/src/settings/useSettings.ts`** — `DEFAULT_PROVIDERS` adds
`opencode: { cli: true, api: false }`, and `mergeSettings` adds
`opencode: { cli: sp?.opencode?.cli ?? true, api: sp?.opencode?.api ?? false }`.
The `api: false` flag is ignored at runtime (no api transport) but is required
for `Record<ProviderId, Record<TransportKind, boolean>>` completeness.

**5c. `src/renderer/src/settings/useSettings.test.tsx`** — update any assertion
that pins the exact provider key set (the "upgrades old payload" and "legacy
migration" tests assert the full `providers` object) to include the `opencode`
key.

**5d. `src/renderer/src/components/icons/ProviderIcon.tsx`** — add an `opencode`
arm returning a simple theme-agnostic inline SVG mark (a neutral geometric
stand-in; baked color so it reads in light + dark). Add a code comment that it is
a stand-in to be swapped for the official OpenCode brand mark before release.

**Verify**: `pnpm typecheck` → exit 0; `pnpm test` → all pass (the updated
`useSettings` assertions and any `models`/`SettingsView` tests stay green).

### Step 6 — Full verification

Run, in order:

```
pnpm typecheck
pnpm test
pnpm lint
pnpm build
```

All four must succeed. `pnpm test` must show the prior suite **plus** the new
`map-opencode` and `opencode-cli-backend` tests, with no existing test
regressing.

## Test plan

- **`map-opencode.test.ts`**: non-object guard; `text` → text; `reasoning` →
  thinking; `tool_use` → activity (with kind derived from `part.tool`); `error`
  → error (preferring `data.message`); `step_*`/unknown → `[]`. Pattern source:
  `src/main/agent/map-codex.test.ts`, injecting parsed objects directly.
- **`opencode-cli-backend.test.ts`**: id/label; spawn args + cwd + shell + stdin
  (no positional); model gating; variant clamp; end-to-end text → text + done;
  `status()` via injected `isInstalled`. Pattern source: `codex-cli-backend.test.ts`.
- **No real-CLI integration test** — by design; the fake spawn + injected
  objects is the contract, so the suite runs on any machine without `opencode`.
- Verification: `pnpm test` → all pass including the new tests; existing
  `codex-cli-backend`, `map-codex`, `registry`, `runner`, `useSettings`,
  `models`, `SettingsView` tests stay green.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `src/main/agent/opencode-cli-backend.ts` and `map-opencode.ts` exist with
      the shapes specified.
- [ ] `pnpm typecheck` exits 0.
- [ ] `pnpm test` exits 0; the new `map-opencode` and `opencode-cli-backend`
      tests exist and pass; the full prior suite stays green.
- [ ] `pnpm lint` exits 0.
- [ ] `pnpm build` completes without errors.
- [ ] `getBackend('opencode-cli')` resolves — proven by `pnpm build` plus a grep:
      `grep -n "OpenCodeCliBackend" src/main/index.ts` returns the import + the
      `registerBackend` call.
- [ ] `PROVIDERS` in `src/renderer/src/models.ts` includes the `opencode`
      provider with only a `cli` transport; `ProviderId` includes `'opencode'`.
- [ ] `useSettings` `DEFAULT_PROVIDERS` + `mergeSettings` include the `opencode`
      key; the updated `useSettings` tests pass.
- [ ] `ProviderIcon` renders an `opencode` arm (baked color, no `dark:` variant).
- [ ] No files outside the in-scope list are modified (`git status`), except
      `docs/plans/README.md`.
- [ ] `docs/plans/README.md` status row for Plan 130 added + dependency note.
- [ ] Manual check (only if `opencode` is installed + authed): `pnpm dev`,
      Settings/providers → "OpenCode", generate a plan — the streaming panel
      renders OpenCode output. If not installed, skip and note it.

## STOP conditions

Stop and report back (do not improvise) if:

- The `AgentBackend`/`registry` excerpts in "Current state" do not match the live
  code at `src/main/agent/backend.ts:27` / `src/main/index.ts:72-76` (the
  architecture drifted since this plan was written).
- `runner.ts` no longer exports `CREATE_CONTRACT`, `REVISE_CONTRACT`,
  `EDIT_CONTRACT`, or `buildPrompt` (Step 1 imports them).
- `opencode run --help` shows `--format json` does not exist or no longer emits a
  parseable NDJSON stream, AND there is no parseable alternative. (Verified at
  plan time: it exists on 1.17.11.) If `--format json` is removed, the documented
  fallback is to map each non-empty stdout line as a `text` delta and emit `done`
  on clean close — but only if no JSON mode exists; report before using it.
- A step's verification fails twice after a reasonable fix attempt.
- The work appears to require touching any file outside the in-scope list (e.g.
  you find yourself editing `GenerateRequest`, `runner.ts`, `codex-cli-backend.ts`,
  or creating `src/shared/providers.ts` — none should be necessary).

## Maintenance notes

- **Adding a sixth backend**: implement `AgentBackend`, register it in
  `index.ts`, add a `PROVIDERS` entry (+ `ProviderId`, `DEFAULT_PROVIDERS`,
  `mergeSettings`, `ProviderIcon`). The registry does the rest.
- **Multi-dir context (deferred)**: this backend forwards only `dirs[0]` as
  `cwd`. OpenCode's `run` has a `--dir` flag but it sets a single working dir; a
  future plan can add it to `buildOpenCodeArgs` if multi-dir context is needed.
- **OpenCode models in the picker (deferred)**: the OpenCode provider ships a
  single placeholder model id `'opencode'` so OpenCode uses its own configured
  default. A future plan can populate real `provider/model` ids (which would then
  be forwarded via `--model` since they contain `/`).
- **Terminal-event routing**: unlike `codex-cli` (which emits mapped `error`
  events via raw `onEvent`), this backend routes mapped `error`/`done` through
  `settle()`. If a future OpenCode version emits a `done`/`idle` JSON event, it
  will dedupe correctly against the close handler.
- **Mapper refinement**: if a future OpenCode version streams `text` as
  incremental deltas instead of whole-text on `part.time.end`, update
  `map-opencode.ts` to accumulate; the unit tests are the safety net.
- **Brand icon**: the `opencode` `ProviderIcon` is a geometric stand-in; swap it
  for the official OpenCode brand mark before release.
- **Reviewer focus**: (1) exactly one terminal event and none after `cancel()`
  (the `settled` guard + settle-routing of mapped terminals); (2)
  `mapOpenCodeEvent` never throws on malformed input; (3) no positional prompt is
  ever passed to `opencode` (stdin only — the arg-splitting guard test); (4) the
  OpenCode provider has only a `cli` transport and `useSettings` carries the
  `opencode` key.
