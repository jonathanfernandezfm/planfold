# Plan 105: Provider-grouped model picker + transport status panel (remove the Backend dropdown)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat 1b22dc2..HEAD -- src/shared/agent.ts src/shared/ipc.ts src/preload/index.ts src/main/index.ts src/main/agent/backend.ts src/main/agent/registry.ts src/main/agent/claude-cli-backend.ts src/main/agent/anthropic-api-backend.ts src/main/agent/codex-api-backend.ts src/main/agent/codex-cli-backend.ts src/main/secrets.ts src/renderer/src/models.ts src/renderer/src/settings/useSettings.ts src/renderer/src/components/Composer.tsx src/renderer/src/components/settings/SettingsView.tsx src/renderer/src/App.tsx src/renderer/src/ui/SingleSelect.tsx`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> material mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: L
- **Risk**: MED
- **Depends on**: none (builds on the shipped `AgentBackend`/`backendId` arch — plans 080–085, all DONE)
- **Category**: feature (renderer UI + a small main-process status IPC)
- **Planned at**: commit `1b22dc2`, 2026-06-26

## Why this matters

Today Planfold ships **four** agent backends (`claude-cli`, `anthropic-api`,
`codex-api`, `codex-cli`) but the user only ever sees a flat list of three
**Claude** models and a single global "Backend" dropdown. Picking a Codex model
is impossible from the UI, and the Backend dropdown is the wrong abstraction:
users think in **providers** (Claude, Codex) and **models**, not in CLI-vs-API
transports, and they don't want a global transport lock — they want to change
model on the fly and have the app use whatever transport is configured.

This plan replaces the Backend dropdown with a **provider status panel**
(one card per provider, each showing its CLI + API transports with a live
ready/not-configured state and per-transport enable toggles), makes both the
Composer and the Settings default-model picker **group models by provider**
with a **brand icon** on every row (`[icon] [model]`), and resolves the run
backend automatically — among the provider's user-enabled transports it picks
the first **ready** one, preferring CLI and falling back to API.

After this plan: a user installs Codex (or drops in an OpenAI key), sees the
Codex card go green in Settings, and immediately picks a `gpt-*` model from the
Composer — no Backend dropdown in sight.

## Current state

### Architecture in force (do NOT contradict this)

The shipped abstraction is `AgentBackend` keyed by **`backendId`**
(`src/main/agent/backend.ts` + `registry.ts`). There is **no**
`src/shared/providers.ts` and **must not be one** — see the README's "Codex
backends batch" note. This plan introduces a **renderer-only** notion of
"provider" (a grouping of backends + their models) and a **status IPC**; it
does **not** add a `provider` field to `GenerateRequest`. Dispatch keeps using
`backendId`, now **derived** by the renderer instead of user-chosen.

### File roles (current)

| File | Role |
| --- | --- |
| `src/renderer/src/models.ts` | Flat `MODELS` (3 Claude models), `BACKENDS` (4), `DEFAULT_BACKEND_ID`, `modelLabel`. **Rewrite.** |
| `src/renderer/src/settings/useSettings.ts` | `Settings { defaultModel, defaultEffort, defaultContextDirs, defaultBackendId }` in `localStorage['planfold.settings']`. **Edit** (drop `defaultBackendId`, add transport-enable map). |
| `src/renderer/src/components/Composer.tsx` | Model `<SingleSelect>` over flat `MODELS` (`Composer.tsx:85-90`). **Edit** (grouped picker). |
| `src/renderer/src/components/settings/SettingsView.tsx` | `ModelsSection` has a **Backend** `<SingleSelect>` (`:281-287`) + Default-model + effort. **Edit** (remove Backend row; grouped default-model picker; add Providers section). |
| `src/renderer/src/App.tsx` | 3 `gen.start` sites pass `backendId: settings.defaultBackendId` (`:272`, `:289`, `:317`); `pendingEditRef` stores `backendId` (`:91`, `:272`). **Edit** (derive backendId). |
| `src/main/agent/backend.ts` | `AgentBackend { id, label, start() }`. **Edit** (add optional `status()`). |
| `src/main/agent/registry.ts` | `listBackends()` → `{id,label}[]`; `DEFAULT_BACKEND_ID='claude-cli'`. **Unchanged** (main-side default stays as the IPC safety fallback). |
| `src/main/agent/{claude-cli,codex-cli,anthropic-api,codex-api}-backend.ts` | The 4 backends. **Edit** (implement `status()`). |
| `src/main/secrets.ts` | `hasSecret(id)` + `ANTHROPIC_KEY_ID`/`OPENAI_KEY_ID`. **Unchanged** (consumed by API-backend `status()`). |
| `src/main/index.ts` | `registerIpc()` registers backends + IPC handlers; dispatch at `:117-136`. **Edit** (add `backendStatus` handler). |
| `src/shared/agent.ts` | `GenerateRequest` incl. `backendId?: string` (`:31-32`). **Edit** (add `BackendStatus` type; `backendId` field unchanged). |
| `src/shared/ipc.ts` | `PlanfoldApi` + `IPC` channel map. **Edit** (add `backendStatus`). |
| `src/preload/index.ts` | contextBridge api. **Edit** (wire `backendStatus`). |
| `src/renderer/src/ui/SingleSelect.tsx` | Flat-option dropdown, optional per-option `icon`. **Unchanged** — build a separate `ModelSelect` to avoid disturbing its other callers (theme/effort/status). |

### Key excerpts (verified at `1b22dc2`)

`models.ts:3-20` — the symbols being removed/grouped:
```ts
export const MODELS = [
  { id: 'claude-opus-4-8', label: 'Opus 4.8' },
  { id: 'claude-sonnet-4-6', label: 'Sonnet 4.6' },
  { id: 'claude-haiku-4-5-20251001', label: 'Haiku 4.5' }
] as const
export const BACKENDS = [
  { id: 'claude-cli', label: 'Claude CLI' },
  { id: 'anthropic-api', label: 'Anthropic API' },
  { id: 'codex-api', label: 'Codex API' },
  { id: 'codex-cli', label: 'Codex CLI' }
] as const
export const DEFAULT_BACKEND_ID = 'claude-cli'
```

`SettingsView.tsx:273-288` — the **Backend row to delete** (the "Default model" row at `:289-303` stays, switched to a grouped picker):
```tsx
<div className="flex items-start gap-7 border-b border-line py-6 last:border-b-0">
  <div className="min-w-0 flex-1">
    <div className="text-[14.5px] font-medium text-ink">Backend</div>
    ...
  </div>
  <div className="shrink-0">
    <SingleSelect
      ariaLabel="Backend"
      value={settings.defaultBackendId}
      onValueChange={(v) => update({ defaultBackendId: v })}
      options={BACKENDS.map((b) => ({ value: b.id, label: b.label }))}
    />
  </div>
</div>
```

`backend.ts:27-37` — the interface to extend:
```ts
export interface AgentBackend {
  readonly id: string
  readonly label: string
  start(req: GenerateRequest, onEvent: (event: AgentEvent) => void): AgentHandle
}
```

`registry.ts:18-20` — `listBackends()` (the status handler iterates these):
```ts
export function listBackends(): { id: string; label: string }[] {
  return [...registry.values()].map((b) => ({ id: b.id, label: b.label }))
}
```

`codex-api-backend.ts:9-14` and `codex-cli-backend.ts:16-19` — the codex model-id guards (unchanged; the new Codex model ids in `models.ts` must satisfy `/^(gpt|o\d|codex)/i`):
```ts
function codexModel(model?: string): string { if (model && /^(gpt|o\d|codex)/i.test(model)) return model; return CODEX_DEFAULT_MODEL }
```

`App.tsx:312-318` — the create `gen.start` (the 3 backendId sites are identical in shape):
```ts
await gen.start({
  task: config.task,
  model: config.model,
  effort: config.effort,
  contextDirs,
  backendId: settings.defaultBackendId
})
```

`useSettings.test.tsx:33-38` — the migration assertion that **will break** and must be updated (Step 9):
```ts
expect(result.current.settings).toEqual({
  defaultModel: 'claude-haiku-4-5-20251001',
  defaultEffort: 'high',
  defaultContextDirs: ['/r'],
  defaultBackendId: 'claude-cli'
})
```

### Conventions to honor

- **Styling = Tailwind utilities in JSX only.** No new `global.css` selectors, no
  `dark:` variants (dark mode cascades through token vars). Tokens live in
  `src/renderer/src/theme/tailwind.css` (mapped from `global.css` vars). Use
  **existing** tokens: ready = `text-done` (green `#4ca06a`); not-configured =
  `text-danger` / `bg-danger-bg` / `border-danger-border`; neutral =
  `text-ink-soft` / `bg-subtle`; surfaces `bg-card`, `bg-rail`, `border-line`,
  `text-ink`. **Do not add new tokens** — none are needed. See
  `docs/conventions/styling.md`.
- **Icons = `iconoir-react` only** (named imports, explicit `width`/`height`,
  `aria-hidden` when decorative) — except the two new **brand** marks which are
  inline SVG (see Step 7). Verified-available: `Server`, `CheckCircle`,
  `WarningCircle`, `Refresh`, `Terminal`, `Key`. (`XCircle`, `Plug`, `Lan` are
  NOT exports — do not use them.)
- **Path aliases**: `@shared` → `src/shared`, `@ui` → `src/renderer/src/ui`
  (`src/renderer/src/ui/index.ts`). Shared types via `@shared/*`; local renderer
  modules via relative imports. See `useGeneration.ts` (`@shared/agent`) and
  `Composer.tsx:3` (`@ui`) for the pattern.
- **Tests** are co-located `*.test.ts(x)`; `.tsx` uses jsdom. Pure logic tests
  (`.ts`) run in node. Pattern source: `src/main/agent/registry.test.ts`
  (fake-backend factory), `src/renderer/src/components/Composer.test.tsx` (RTL +
  userEvent + mocked `window.planfold`).
- The `claude` and `codex` CLIs are assumed on PATH (per `CLAUDE.md`); this plan
  also **detects** whether they actually are, for the status panel.

## Commands you will need

| Purpose   | Command          | Expected on success                |
| --------- | ---------------- | ---------------------------------- |
| Typecheck | `pnpm typecheck` | exit 0, no errors                  |
| Tests     | `pnpm test`      | all pass                           |
| Lint      | `pnpm lint`      | exit 0                             |
| Build     | `pnpm build`     | completes, no errors               |
| Dev       | `pnpm dev`       | app opens; Settings → Providers shows live cards |

## Scope

**In scope** (the only files you should create or modify):

- `src/shared/agent.ts` — add `BackendStatus`.
- `src/shared/ipc.ts` — add `backendStatus` to `PlanfoldApi` + `IPC`.
- `src/preload/index.ts` — wire `backendStatus`.
- `src/main/agent/backend.ts` — add optional `status()`.
- `src/main/agent/cli-detect.ts` (create) + `src/main/agent/cli-detect.test.ts` (create).
- `src/main/agent/claude-cli-backend.ts`, `codex-cli-backend.ts`, `anthropic-api-backend.ts`, `codex-api-backend.ts` — implement `status()`.
- `src/main/agent/backend-status.test.ts` (create) — covers the 4 `status()` impls with injected deps.
- `src/main/index.ts` — add the `backendStatus` IPC handler.
- `src/renderer/src/models.ts` — rewrite (providers, transports, resolution).
- `src/renderer/src/models.test.ts` (create) — `pickBackendId`, `providerReady`, `providerOfModel`.
- `src/renderer/src/status/useBackendStatus.ts` (create) + `.test.ts` (create).
- `src/renderer/src/settings/useSettings.ts` — drop `defaultBackendId`, add `providers` enable map.
- `src/renderer/src/settings/useSettings.test.tsx` — update migration test; add toggle test.
- `src/renderer/src/components/icons/ProviderIcon.tsx` (create) — Claude + Codex brand SVG.
- `src/renderer/src/components/ModelSelect.tsx` (create) + `.test.tsx` (create).
- `src/renderer/src/components/Composer.tsx` — use `ModelSelect`.
- `src/renderer/src/components/Composer.test.tsx` — grouped/icon test; keep existing green.
- `src/renderer/src/components/settings/SettingsView.tsx` — remove Backend row; grouped default-model; add Providers section + nav item.
- `src/renderer/src/components/settings/SettingsView.test.tsx` — replace backend test with provider/transport tests.
- `src/renderer/src/App.tsx` — derive `backendId`; drop the 3 `settings.defaultBackendId` reads.
- `docs/plans/README.md` — status row + batch note.

**Out of scope** (do NOT touch, even though they look related):

- `src/main/agent/registry.ts` and the main-side `DEFAULT_BACKEND_ID` — keep as the
  IPC dispatch fallback (`index.ts:126`). They are not user-facing.
- `GenerateRequest.backendId` — keep the field (the renderer now sets it). Do
  **not** add a `provider` field to `GenerateRequest` (the README forbids it).
- API-key **entry** stays in Settings → Developer (`ApiKeyRow`); do not move it.
  The provider card only links/hints to it.
- The run-status bar, streaming surface, plan blocks, the `ui/` primitives
  (`SingleSelect`, `DropdownMenu`, `Button`), `useTheme`, `useGeneration`.
- CLI **login** detection (auth-state probing). "Ready" for a CLI transport
  means **installed on PATH** only; a missing login surfaces as the CLI's own
  runtime error. (Decided with the maintainer; see Maintenance notes.)
- `src/renderer/src/components/VaultTree.tsx` has an uncommitted local edit at
  plan-writing time — unrelated; do not touch.

## Git workflow

- Branch: `feat/provider-model-picker-and-status` (from `main`).
- Commit style: conventional prefixes (`feat:`, `test:`, `refactor:`), one
  logical unit per commit — see `git log --oneline` (e.g.
  `feat(settings): replace backend dropdown with provider status panel`).
- Do NOT push or open a PR unless the operator instructed it. If instructed,
  use the `gh` CLI per `CLAUDE.md`.

## Steps

### Step 1 — Shared types: `BackendStatus` + IPC surface

**1a.** In `src/shared/agent.ts`, add the wire type next to `GenerateRequest`:

```ts
/** Readiness of one agent backend, surfaced to the renderer for the provider panel. */
export interface BackendStatus {
  /** Stable backend id this describes, e.g. 'claude-cli'. */
  id: string
  /** True if the backend is usable right now (CLI on PATH, or API key present). */
  ready: boolean
  /** Short human-readable reason, e.g. "Installed", "`claude` not found on PATH", "API key set". */
  detail: string
}
```

Leave `GenerateRequest.backendId` (`:31-32`) untouched.

**1b.** In `src/shared/ipc.ts`, import `BackendStatus` and extend both surfaces:

```ts
import type { GenerateRequest, AgentEventMessage, BackendStatus } from './agent'
// in PlanfoldApi:
backendStatus(): Promise<BackendStatus[]>
// in the IPC map:
backendStatus: 'backends:status',
```

**1c.** In `src/preload/index.ts`, add to `api`:

```ts
backendStatus: () => ipcRenderer.invoke(IPC.backendStatus),
```

**Verify**: `pnpm typecheck` → exit 0 (preload + shared compile; `PlanfoldApi`
now requires `backendStatus`, but the only implementer is `preload/index.ts`,
just edited).

### Step 2 — `AgentBackend.status()` + a CLI-detection helper

**2a.** In `src/main/agent/backend.ts`, import `BackendStatus` and add the
optional method (optional so existing test fakes like `registry.test.ts`'s
`fakeBackend` still satisfy the interface):

```ts
import type { AgentEvent, GenerateRequest, BackendStatus } from '../../shared/agent'
// inside AgentBackend:
  /**
   * Whether this backend is usable right now. Optional — backends/tests that
   * don't report readiness are treated as "unknown" by the status aggregator.
   */
  status?(): Promise<BackendStatus> | BackendStatus
```

**2b.** Create `src/main/agent/cli-detect.ts`:

```ts
import { spawnSync } from 'child_process'

/**
 * True if `bin` responds to `--version` on PATH. `shell: true` so Windows
 * `.cmd` shims (claude.cmd / codex.cmd) resolve. The bin name is a hardcoded
 * constant, never user input, so shell invocation is safe here.
 */
export function isCliInstalled(bin: string, impl: typeof spawnSync = spawnSync): boolean {
  try {
    const res = impl(bin, ['--version'], { shell: true })
    return res.status === 0
  } catch {
    return false
  }
}
```

Note: when the binary is missing, `spawnSync` sets `res.error` (ENOENT) and
`res.status === null`, so the `=== 0` check returns false without throwing.

**2c.** Create `src/main/agent/cli-detect.test.ts`:

```ts
import { describe, it, expect, vi } from 'vitest'
import { isCliInstalled } from './cli-detect'

const fakeSpawn = (status: number | null) =>
  vi.fn(() => ({ status })) as unknown as Parameters<typeof isCliInstalled>[1]

describe('isCliInstalled', () => {
  it('is true when --version exits 0', () => {
    expect(isCliInstalled('claude', fakeSpawn(0))).toBe(true)
  })
  it('is false on non-zero exit (binary present but failing)', () => {
    expect(isCliInstalled('claude', fakeSpawn(1))).toBe(false)
  })
  it('is false on null status (ENOENT — not on PATH)', () => {
    expect(isCliInstalled('codex', fakeSpawn(null))).toBe(false)
  })
})
```

**Verify**: `pnpm typecheck` → exit 0. `pnpm test -- cli-detect` → 3 pass.

### Step 3 — Implement `status()` in the four backends

Each backend reports its own readiness. CLI backends use `isCliInstalled`; API
backends use `hasSecret(<KEY_ID>)`. Add an injectable dep to each so the
backend-status test (Step 4) can stub the check.

**3a.** `claude-cli-backend.ts` — extend `RunnerDeps` is invasive, so add a
local optional dep on the class. Edit the class:

```ts
import { isCliInstalled } from './cli-detect'
import type { BackendStatus } from '../../shared/agent'
// add to the constructor deps type (keep it permissive):
export interface ClaudeCliDeps extends RunnerDeps {
  isInstalled?: (bin: string) => boolean
}
export class ClaudeCliBackend implements AgentBackend {
  constructor(private readonly deps: ClaudeCliDeps = {}) {}
  // ...start unchanged...
  status(): BackendStatus {
    const installed = this.deps.isInstalled?.('claude') ?? isCliInstalled('claude')
    return { id: this.id, ready: installed, detail: installed ? 'Installed' : '`claude` not found on PATH' }
  }
}
```
(`RunnerDeps` is re-exported from `runner.ts`; if `ClaudeCliDeps extends
RunnerDeps` conflicts with the current `deps: RunnerDeps = {}` annotation,
change the field type to `ClaudeCliDeps` — the constructor call sites in
`index.ts:70` pass `{ log: ... }`, which still satisfies it.)

**3b.** `codex-cli-backend.ts` — same shape. Add `isInstalled?: (bin: string) => boolean` to `CodexDeps`:

```ts
import { isCliInstalled } from './cli-detect'
import type { BackendStatus } from '../../shared/agent'
// in CodexDeps:  isInstalled?: (bin: string) => boolean
// in the class:
  status(): BackendStatus {
    const installed = this.deps.isInstalled?.('codex') ?? isCliInstalled('codex')
    return { id: this.id, ready: installed, detail: installed ? 'Installed' : '`codex` not found on PATH' }
  }
```

**3c.** `anthropic-api-backend.ts` — add `hasKey?: () => Promise<boolean>` to `AnthropicBackendDeps`:

```ts
import { getSecret, hasSecret, ANTHROPIC_KEY_ID } from '../secrets'
import type { BackendStatus } from '../../shared/agent'
// in AnthropicBackendDeps:  hasKey?: () => Promise<boolean>
// in the class:
  async status(): Promise<BackendStatus> {
    const has = this.deps.hasKey ? await this.deps.hasKey() : await hasSecret(ANTHROPIC_KEY_ID)
    return { id: this.id, ready: has, detail: has ? 'API key set' : 'No API key — add one in Settings → Developer' }
  }
```

**3d.** `codex-api-backend.ts` — add `hasKey?: () => Promise<boolean>` to `CodexBackendDeps`:

```ts
import { getSecret, hasSecret, OPENAI_KEY_ID } from '../secrets'
import type { BackendStatus } from '../../shared/agent'
// in CodexBackendDeps:  hasKey?: () => Promise<boolean>
// in the class:
  async status(): Promise<BackendStatus> {
    const has = this.deps.hasKey ? await this.deps.hasKey() : await hasSecret(OPENAI_KEY_ID)
    return { id: this.id, ready: has, detail: has ? 'API key set' : 'No API key — add one in Settings → Developer' }
  }
```

**3e.** Create `src/main/agent/backend-status.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { ClaudeCliBackend } from './claude-cli-backend'
import { CodexCliBackend } from './codex-cli-backend'
import { AnthropicApiBackend } from './anthropic-api-backend'
import { CodexApiBackend } from './codex-api-backend'

describe('backend status()', () => {
  it('CLI backends report ready when the bin is installed', () => {
    const yes = () => true
    expect(new ClaudeCliBackend({ isInstalled: yes }).status()).toMatchObject({ id: 'claude-cli', ready: true })
    expect(new CodexCliBackend({ isInstalled: yes }).status()).toMatchObject({ id: 'codex-cli', ready: true })
  })
  it('CLI backends report not ready when the bin is missing', () => {
    const no = () => false
    expect(new ClaudeCliBackend({ isInstalled: no }).status()).toMatchObject({ id: 'claude-cli', ready: false })
  })
  it('API backends report ready when a key is present', async () => {
    const yes = async () => true
    await expect(new AnthropicApiBackend({ hasKey: yes }).status()).resolves.toMatchObject({ id: 'anthropic-api', ready: true })
    await expect(new CodexApiBackend({ hasKey: yes }).status()).resolves.toMatchObject({ id: 'codex-api', ready: true })
  })
  it('API backends report not ready when no key', async () => {
    const no = async () => false
    await expect(new AnthropicApiBackend({ hasKey: no }).status()).resolves.toMatchObject({ ready: false })
  })
})
```

**Verify**: `pnpm typecheck` → exit 0. `pnpm test -- "cli-detect|backend-status"` → 7 pass.

### Step 4 — Main IPC handler aggregating statuses

In `src/main/index.ts`, inside `registerIpc()` (anywhere after the backend
registrations at `:70-73`), add:

```ts
ipcMain.handle(IPC.backendStatus, async () => {
  const entries = listBackends()
  return Promise.all(
    entries.map(async (b) => {
      try {
        const s = getBackend(b.id).status
        if (!s) return { id: b.id, ready: false, detail: 'Status unavailable' }
        return await Promise.resolve(s())
      } catch {
        return { id: b.id, ready: false, detail: 'Status unavailable' }
      }
    })
  )
})
```

`listBackends` + `getBackend` are already imported (`index.ts:24`). The handler
defends against backends without `status()` and against throws, so a failing
detection never breaks the panel.

**Verify**: `pnpm typecheck` → exit 0. `pnpm build` → completes (the handler
is reachable). Optionally add an `ipc.test.ts` case invoking the handler with a
fake backend that has `status` — optional, the aggregation is covered by the
handler being a 6-line defensive map; the renderer store test (Step 8) covers
the end-to-end shape.

### Step 5 — Rewrite `src/renderer/src/models.ts` (providers + resolution)

Replace the whole file. This is the renderer's single source of truth for
providers, their models, their transports, and backend resolution. Remove
`BACKENDS` and `DEFAULT_BACKEND_ID` entirely (grep in Step 16 confirms no
surviving importers).

```ts
import type { Effort, BackendStatus } from '@shared/agent'

export type ProviderId = 'claude' | 'codex'
export type TransportKind = 'cli' | 'api'

export interface ProviderModel {
  id: string
  label: string
}
export interface TransportDef {
  kind: TransportKind
  /** The AgentBackend id this transport dispatches to. */
  backendId: string
  label: string
}
export interface ProviderDef {
  id: ProviderId
  label: string
  models: ProviderModel[]
  /** Resolution tries these in order — declare CLI before API. */
  transports: TransportDef[]
}

export const PROVIDERS: ProviderDef[] = [
  {
    id: 'claude',
    label: 'Claude',
    models: [
      { id: 'claude-opus-4-8', label: 'Opus 4.8' },
      { id: 'claude-sonnet-4-6', label: 'Sonnet 4.6' },
      { id: 'claude-haiku-4-5-20251001', label: 'Haiku 4.5' }
    ],
    transports: [
      { kind: 'cli', backendId: 'claude-cli', label: 'Claude CLI' },
      { kind: 'api', backendId: 'anthropic-api', label: 'Anthropic API' }
    ]
  },
  {
    id: 'codex',
    label: 'Codex',
    models: [
      { id: 'gpt-5-codex', label: 'GPT-5 Codex' },
      { id: 'gpt-5', label: 'GPT-5' }
    ],
    transports: [
      { kind: 'cli', backendId: 'codex-cli', label: 'Codex CLI' },
      { kind: 'api', backendId: 'codex-api', label: 'Codex API' }
    ]
  }
]

/** Per-provider, per-transport user enable map. Persisted in Settings. */
export type TransportEnable = Record<ProviderId, Record<TransportKind, boolean>>
export type StatusMap = Record<string, BackendStatus>

export const MODELS = PROVIDERS.flatMap((p) =>
  p.models.map((m) => ({ id: m.id, label: m.label, provider: p.id }))
)
export const DEFAULT_MODEL = 'claude-opus-4-8'
export const DEFAULT_EFFORT: Effort = 'medium'
export const EFFORTS: Effort[] = ['low', 'medium', 'high', 'xhigh', 'max']

export function providerOf(id: ProviderId): ProviderDef {
  return PROVIDERS.find((p) => p.id === id)!
}
export function providerOfModel(modelId: string): ProviderDef | undefined {
  return PROVIDERS.find((p) => p.models.some((m) => m.id === modelId))
}
export function modelLabel(id: string): string {
  return MODELS.find((m) => m.id === id)?.label ?? id
}

/**
 * True if the provider has at least one user-enabled AND system-ready transport
 * (drives the green/red state of the provider card and the picker hint).
 */
export function providerReady(
  provider: ProviderId,
  enabled: TransportEnable,
  statuses: StatusMap
): boolean {
  return providerOf(provider).transports.some(
    (t) => enabled[provider]?.[t.kind] && statuses[t.backendId]?.ready
  )
}

/**
 * Resolve the backend id to run for a model. Among the provider's user-enabled
 * transports, picks the first that is system-ready (CLI before API, because CLI
 * is declared first). If none is ready, falls back to the first enabled
 * transport (so a not-yet-configured provider still dispatches and surfaces its
 * own native error, e.g. "No API key configured"). Always returns a
 * provider-appropriate backend id.
 */
export function pickBackendId(modelId: string, enabled: TransportEnable, statuses: StatusMap): string {
  const p = providerOfModel(modelId) ?? PROVIDERS[0]
  const e = enabled[p.id] ?? { cli: true, api: true }
  const ready = p.transports.find((t) => e[t.kind] && statuses[t.backendId]?.ready)
  if (ready) return ready.backendId
  const anyEnabled = p.transports.find((t) => e[t.kind])
  return (anyEnabled ?? p.transports[0]).backendId
}
```

Why this shape: `MODELS` still has `{id,label}` so `modelLabel(id)` works
unchanged; the existing Composer submit payload (`{ task, model, effort,
contextDirs }`) gains **no** new field (the provider is derived). Codex ids
`gpt-5-codex`/`gpt-5` satisfy both codex backends' `/^(gpt|o\d|codex)/i` guard.

**Verify**: `pnpm typecheck` → it will report the removed `BACKENDS` /
`DEFAULT_BACKEND_ID` importers (`useSettings.ts`, `SettingsView.tsx`); those are
fixed in Steps 6 and 10. Do not "fix" them by re-adding the exports.

### Step 6 — `useSettings`: drop `defaultBackendId`, add the transport-enable map

In `src/renderer/src/settings/useSettings.ts`:

**6a.** Imports — replace `DEFAULT_BACKEND_ID` with the enable-map type:

```ts
import { DEFAULT_MODEL, DEFAULT_EFFORT, type TransportEnable } from '../models'
```

**6b.** Shape + defaults:

```ts
export interface Settings {
  defaultModel: string
  defaultEffort: Effort
  defaultContextDirs: string[]
  providers: TransportEnable
}

const DEFAULT_PROVIDERS: TransportEnable = {
  claude: { cli: true, api: true },
  codex: { cli: true, api: true }
}

export const DEFAULT_SETTINGS: Settings = {
  defaultModel: DEFAULT_MODEL,
  defaultEffort: DEFAULT_EFFORT,
  defaultContextDirs: [],
  providers: DEFAULT_PROVIDERS
}
```

**6c.** Sanitize on load so a pre-105 payload (which has `defaultBackendId` and
no `providers`) upgrades cleanly and the stale `defaultBackendId` key is
dropped. Replace the body of `loadSettings` with an explicit-field merge:

```ts
function loadSettings(): Settings {
  const fromStore = (): Partial<Settings> | null => {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY)
      return raw ? (JSON.parse(raw) as Partial<Settings>) : null
    } catch {
      return null
    }
  }
  const stored = fromStore()
  if (stored) return mergeSettings(stored)
  return { ...DEFAULT_SETTINGS, ...readLegacy() }
}

/** Deep-merge providers so a stored payload missing some transports upgrades. */
function mergeSettings(stored: Partial<Settings>): Settings {
  const sp = stored.providers
  return {
    defaultModel: stored.defaultModel ?? DEFAULT_MODEL,
    defaultEffort: stored.defaultEffort ?? DEFAULT_EFFORT,
    defaultContextDirs: stored.defaultContextDirs ?? [],
    providers: {
      claude: { cli: sp?.claude?.cli ?? true, api: sp?.claude?.api ?? true },
      codex: { cli: sp?.codex?.cli ?? true, api: sp?.codex?.api ?? true }
    }
  }
}
```

`readLegacy()` already returns `Partial<Settings>` without `providers`; merge it
last so the `?? true` defaults fill `providers`. The stale runtime-only
`defaultBackendId` key is simply never copied into the new object (and is
flushed on the next `setSettings` write).

**Verify**: `pnpm typecheck` → `useSettings.ts` clean. (`useSettings.test.tsx`
will now fail on the migration `toEqual` — fixed in Step 9.)

### Step 7 — `ProviderIcon` (inline brand SVG)

Create `src/renderer/src/components/icons/ProviderIcon.tsx`. It renders the
Claude sunburst for `'claude'` and the OpenAI mark for `'codex'` (Codex is
OpenAI's), both as `currentColor` inline SVG so they adapt to light/dark
automatically (no `dark:` variant).

```tsx
import type { ProviderId } from '../../models'

export interface ProviderIconProps {
  provider: ProviderId
  size?: number
  className?: string
}

/**
 * Brand mark per provider. Uses `currentColor` so it follows text color in both
 * themes. If a path renders incorrectly, replace only the `<path d="...">` with
 * the official simple-path SVG from the provider's brand kit.
 */
export function ProviderIcon({ provider, size = 14, className }: ProviderIconProps): JSX.Element {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'currentColor',
    'aria-hidden': true as const,
    className
  }
  if (provider === 'claude') {
    return (
      <svg {...common}>
        {/* Claude/Anthropic sunburst placeholder — swap for the official path if needed */}
        <path d="M12 2l1.6 6.4L20 12l-6.4 1.6L12 20l-1.6-6.4L4 12l6.4-1.6z" />
      </svg>
    )
  }
  return (
    <svg {...common}>
      {/* OpenAI mark placeholder — swap for the official path if needed */}
      <path d="M12 2l8.5 4.9v10.2L12 22 3.5 17.1V6.9z" />
    </svg>
  )
}
```

The two `<path d="…">` values above are **simplified geometric stand-ins** (a
4-point sparkle for Claude, a hexagon for Codex) so the component compiles and
renders something distinct while the exact brand asset is finalized.

**Action required (do not skip)**: before marking this plan done, obtain the
official monochrome single-path SVG for each brand and paste it over the
placeholder `d` — see Done criteria + STOP conditions.

**Verify**: `pnpm typecheck` → exit 0.

### Step 8 — Backend-status store (`useBackendStatus`)

Create `src/renderer/src/status/useBackendStatus.ts`, mirroring the
`useSettings.ts` external-store pattern:

```ts
import { useCallback, useSyncExternalStore } from 'react'
import type { BackendStatus } from '@shared/agent'
import type { StatusMap } from '../models'

let statusesState: StatusMap = {}
let loadingState = false
const listeners = new Set<() => void>()
const emit = (): void => listeners.forEach((l) => l())

let inFlight: Promise<StatusMap> | null = null

export function refreshBackendStatuses(): Promise<StatusMap> {
  if (inFlight) return inFlight
  loadingState = true
  emit()
  inFlight = window.planfold
    .backendStatus()
    .then((list: BackendStatus[]) => {
      statusesState = Object.fromEntries(list.map((s) => [s.id, s]))
      return statusesState
    })
    .catch(() => {
      statusesState = {}
      return statusesState
    })
    .finally(() => {
      loadingState = false
      inFlight = null
      emit()
    })
  return inFlight
}

export function useBackendStatus(): {
  statuses: StatusMap
  loading: boolean
  refresh: () => Promise<StatusMap>
} {
  const statuses = useSyncExternalStore(subscribe, () => statusesState, () => statusesState)
  const loading = useSyncExternalStore(subscribe, () => loadingState, () => loadingState)
  const refresh = useCallback(() => refreshBackendStatuses(), [])
  return { statuses, loading, refresh }
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

/** @internal — test helper. */
export function _resetBackendStatus(): void {
  statusesState = {}
  loadingState = false
  inFlight = null
  emit()
}
```

Create `src/renderer/src/status/useBackendStatus.test.ts`:

```ts
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { useBackendStatus, _resetBackendStatus, refreshBackendStatuses } from './useBackendStatus'
import type { PlanfoldApi, BackendStatus } from '@shared/ipc' // BackendStatus re-exported via agent; adjust import to '@shared/agent' if not re-exported

const STATUSES: BackendStatus[] = [
  { id: 'claude-cli', ready: true, detail: 'Installed' },
  { id: 'anthropic-api', ready: false, detail: 'No API key' }
]

beforeEach(() => {
  _resetBackendStatus()
  ;(window as unknown as { planfold: Partial<PlanfoldApi> }).planfold = {
    backendStatus: vi.fn().mockResolvedValue(STATUSES)
  }
})

describe('useBackendStatus', () => {
  it('refresh() loads statuses keyed by backend id', async () => {
    const { result } = renderHook(() => useBackendStatus())
    await result.current.refresh()
    await waitFor(() => expect(result.current.statuses['claude-cli']?.ready).toBe(true))
    expect(result.current.statuses['anthropic-api']?.ready).toBe(false)
  })
  it('exposes loading while a refresh is in flight', async () => {
    const { result } = renderHook(() => useBackendStatus())
    const p = refreshBackendStatuses()
    expect(result.current.loading).toBe(true)
    await p
    await waitFor(() => expect(result.current.loading).toBe(false))
  })
})
```

(If `BackendStatus` isn't re-exported from `@shared/ipc`, import it from
`@shared/agent` instead — both resolve under the same alias.)

**Verify**: `pnpm typecheck` → exit 0. `pnpm test -- useBackendStatus` → 2 pass.

### Step 9 — Update `useSettings.test.tsx`

**9a.** The migration `toEqual` (currently `:33-38`) must drop `defaultBackendId`
and add the default `providers` map:

```ts
expect(result.current.settings).toEqual({
  defaultModel: 'claude-haiku-4-5-20251001',
  defaultEffort: 'high',
  defaultContextDirs: ['/r'],
  providers: { claude: { cli: true, api: true }, codex: { cli: true, api: true } }
})
```

**9b.** Add a transport-toggle test and an upgrade test:

```ts
it('persists a provider transport toggle', () => {
  const { result } = renderHook(() => useSettings())
  act(() =>
    result.current.update({
      providers: { claude: { cli: false, api: true }, codex: { cli: true, api: true } }
    })
  )
  expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}')).toMatchObject({
    providers: { claude: { cli: false } }
  })
})

it('upgrades an old payload (with defaultBackendId, no providers) to default transports', () => {
  localStorage.setItem(
    SETTINGS_KEY,
    JSON.stringify({ defaultModel: 'claude-sonnet-4-6', defaultBackendId: 'anthropic-api' })
  )
  _resetSettingsStore()
  const { result } = renderHook(() => useSettings())
  expect(result.current.settings.providers).toEqual({
    claude: { cli: true, api: true },
    codex: { cli: true, api: true }
  })
  expect((result.current.settings as unknown as Record<string, unknown>).defaultBackendId).toBeUndefined()
})
```

**Verify**: `pnpm test -- useSettings` → all pass (the original 7 with the
updated `toEqual`, plus 2 new).

### Step 10 — `ModelSelect` component (grouped + icons)

Create `src/renderer/src/components/ModelSelect.tsx`. It renders the same
trigger styling as `SingleSelect` but groups models under a provider header
(`[ProviderIcon] Provider`) and prefixes each option with its provider icon. It
also exposes an `unusableProvider` set so the UI can flag (but not hard-disable)
providers with no ready transport.

```tsx
import { Button, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@ui'
import { NavArrowDown } from 'iconoir-react'
import { PROVIDERS, modelLabel, providerOfModel, type ProviderId } from '../models'
import { ProviderIcon } from './icons/ProviderIcon'

export interface ModelSelectProps {
  value: string
  onValueChange: (id: string) => void
  ariaLabel: string
  /** Providers to visually flag as not-configured (no ready transport). */
  unusableProviders?: Set<ProviderId>
}

export function ModelSelect({
  value,
  onValueChange,
  ariaLabel,
  unusableProviders
}: ModelSelectProps): JSX.Element {
  const valueProvider = providerOfModel(value)?.id
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="sm" aria-label={ariaLabel}>
          {valueProvider && <ProviderIcon provider={valueProvider} size={13} />}
          {modelLabel(value)}
          <NavArrowDown width={11} height={11} aria-hidden className="opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {PROVIDERS.map((p) => {
          const unusable = unusableProviders?.has(p.id) ?? false
          return (
            <div key={p.id}>
              <div
                role="presentation"
                className="flex items-center gap-1.5 px-2.5 pb-0.5 pt-2 text-[10px] uppercase tracking-[0.07em] text-ink-soft"
              >
                <ProviderIcon provider={p.id} size={11} />
                {p.label}
                {unusable && <span className="text-danger">· not configured</span>}
              </div>
              {p.models.map((m) => (
                <DropdownMenuItem
                  key={m.id}
                  active={m.id === value}
                  onSelect={() => onValueChange(m.id)}
                >
                  <span className="inline-flex items-center gap-2">
                    <ProviderIcon provider={p.id} size={13} />
                    {m.label}
                  </span>
                </DropdownMenuItem>
              ))}
            </div>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
```

Radix `DropdownMenuContent` accepts non-item children for grouping; each
provider block is wrapped in a `<div>` so the header `<div role="presentation">`
isn't mistaken for a menuitem. (If Radix logs a focus-warnings console error
during tests, that is acceptable and non-fatal — see STOP conditions only if it
*throws*.)

Create `src/renderer/src/components/ModelSelect.test.tsx`:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ModelSelect } from './ModelSelect'

beforeEach(() => localStorage.clear())

describe('ModelSelect', () => {
  it('groups models under provider headers with icons', async () => {
    const user = userEvent.setup()
    render(<ModelSelect value="claude-opus-4-8" onValueChange={vi.fn()} ariaLabel="Model" />)
    await user.click(screen.getByRole('button', { name: /Opus 4\.8/ }))
    expect(await screen.findByText('Claude')).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Sonnet 4.6' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'GPT-5 Codex' })).toBeInTheDocument()
  })
  it('flags an unusable provider in its header', async () => {
    const user = userEvent.setup()
    render(
      <ModelSelect
        value="claude-opus-4-8"
        onValueChange={vi.fn()}
        ariaLabel="Model"
        unusableProviders={new Set(['codex'])}
      />
    )
    await user.click(screen.getByRole('button', { name: /Opus 4\.8/ }))
    expect(await screen.findByText(/not configured/)).toBeInTheDocument()
  })
  it('reports the selected model on change', async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(<ModelSelect value="claude-opus-4-8" onValueChange={onValueChange} ariaLabel="Model" />)
    await user.click(screen.getByRole('button', { name: /Opus 4\.8/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'GPT-5 Codex' }))
    expect(onValueChange).toHaveBeenCalledWith('gpt-5-codex')
  })
})
```

**Verify**: `pnpm typecheck` → exit 0. `pnpm test -- ModelSelect` → 3 pass.

### Step 11 — Composer: use `ModelSelect`

In `src/renderer/src/components/Composer.tsx`:

- The import `import { MODELS, EFFORTS, DEFAULT_MODEL } from '../models'` (`:5`)
  drops `MODELS` (now unused here) — keep `EFFORTS, DEFAULT_MODEL`.
- Add `import { ModelSelect } from './ModelSelect'`.
- Replace the model `<SingleSelect>` (`:85-90`) with `<ModelSelect>`. Keep the
  effort `<SingleSelect>` (`:91-96`) unchanged.

```tsx
<ModelSelect value={model} onValueChange={setModel} ariaLabel="Model" />
```

(The Composer intentionally does **not** pass `unusableProviders` — keep the
picker fully selectable here; the Providers panel is where readiness is shown.
App.tsx's resolution handles a not-ready provider by dispatching the provider's
first enabled transport, which then surfaces a native error.)

**Verify**: `pnpm typecheck` → exit 0. `pnpm test -- Composer` → the existing
tests must stay green. **Note**: the existing "changes the model via the
dropdown" test (`Composer.test.tsx:36-45`) clicks a trigger by name
`/Opus 4\.8/` then a `menuitem {name:'Sonnet 4.6'}` — both still resolve with
`ModelSelect`. Update Step 12 if any query needs the provider icon.

### Step 12 — `Composer.test.tsx`: keep green + add a cross-provider test

The existing tests should pass as-is. Add one test proving a Codex model is
reachable and selectable:

```ts
it('selects a Codex model from the grouped dropdown', async () => {
  const user = userEvent.setup()
  const onSubmit = vi.fn()
  render(<Composer mode="create" onSubmit={onSubmit} />)
  await user.click(screen.getByRole('button', { name: /Opus 4\.8/ }))
  await user.click(await screen.findByRole('menuitem', { name: 'GPT-5 Codex' }))
  fireEvent.change(screen.getByPlaceholderText(/Describe the task/), { target: { value: 'x' } })
  fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
  expect(onSubmit.mock.calls[0][0].model).toBe('gpt-5-codex')
})
```

**Verify**: `pnpm test -- Composer` → 7 pass (6 existing + 1 new).

### Step 13 — SettingsView: remove the Backend row; grouped default model; add the Providers section

**13a. Imports + nav.** In `src/renderer/src/components/settings/SettingsView.tsx`:

- Change `import { MODELS, EFFORTS, BACKENDS } from '../../models'` (`:17`) to
  `import { EFFORTS } from '../../models'` (drop `MODELS`, drop `BACKENDS`).
- Add `import { ModelSelect } from '../ModelSelect'`.
- Add `import { useBackendStatus } from '../../status/useBackendStatus'`.
- Add `import { PROVIDERS, providerReady, providerOf, type ProviderId, type TransportKind } from '../../models'`.
- Add `import type { BackendStatus } from '@shared/agent'`.
- Add iconoir `Server, CheckCircle, WarningCircle, Refresh, Terminal, Key` to the
  existing iconoir import (`:3-14`).
- Add `'providers'` to the `SectionId` union (`:21-29`) and a nav item in the
  Preferences group **before** Models:

```tsx
{ id: 'providers', label: 'Providers', icon: <Server width={16} height={16} aria-hidden /> },
{ id: 'models', label: 'Models & generation', icon: <Cpu width={16} height={16} aria-hidden /> },
```

- Render it: `{section === 'providers' && <ProvidersSection />}` (next to the
  `:170` models render).

**13b. ModelsSection** — delete the Backend row (`:273-288`) entirely. Switch the
default-model control (`:296-303`) from `<SingleSelect>` to `<ModelSelect>`:

```tsx
<ModelSelect
  ariaLabel="Default model"
  value={settings.defaultModel}
  onValueChange={(v) => update({ defaultModel: v })}
/>
```

Keep the Default-effort `<SingleSelect>` (`:305-320`) unchanged.

**13c. ProvidersSection** — add this component (co-located, below
`ModelsSection`). For each provider it renders a card with the aggregate badge
(green `text-done` / red `text-danger`) and one row per transport (CLI, API)
with an enable toggle (an `aria-pressed` button writing to
`settings.providers[provider][kind]`) and a ready/not-ready pill driven by
`useBackendStatus`.

```tsx
function ProvidersSection(): JSX.Element {
  const { settings, update } = useSettings()
  const { statuses, loading, refresh } = useBackendStatus()

  useEffect(() => {
    void refresh()
  }, [refresh])

  const setTransport = (p: ProviderId, k: TransportKind, on: boolean): void => {
    const cur = settings.providers[p]
    update({ providers: { ...settings.providers, [p]: { ...cur, [k]: on } } })
  }

  return (
    <>
      <h2 className="mb-2.5 font-read text-[26px] font-semibold leading-[1.15]">Providers</h2>
      <p className="mb-8 text-[13.5px] leading-[1.5] text-ink-soft">
        AI providers used to generate plans. Enable a transport per provider; when several are
        ready, the CLI is preferred and the API is the fallback.
      </p>
      <div className="mb-6 flex justify-end">
        <Button variant="ghost" size="sm" onClick={() => void refresh()} disabled={loading}>
          <Refresh width={14} height={14} aria-hidden /> Refresh
        </Button>
      </div>
      {PROVIDERS.map((p) => {
        const ready = providerReady(p.id, settings.providers, statuses)
        return (
          <div
            key={p.id}
            className="mb-4 rounded-2xl border border-line bg-card p-4"
            aria-label={`${p.label} provider`}
          >
            <div className="flex items-center gap-2">
              <ProviderIconInline provider={p.id} />
              <span className="font-ui text-[14px] font-medium text-ink">{p.label}</span>
              <span
                className={
                  'ml-auto inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ' +
                  (ready
                    ? 'border-line bg-subtle text-done'
                    : 'border-danger-border bg-danger-bg text-danger')
                }
              >
                {ready ? (
                  <CheckCircle width={12} height={12} aria-hidden />
                ) : (
                  <WarningCircle width={12} height={12} aria-hidden />
                )}
                {ready ? 'Ready' : 'Not configured'}
              </span>
            </div>
            {!ready && (
              <div className="mt-2 text-[12px] text-danger">
                No enabled transport is ready. Install the CLI, or add an API key in Developer.
              </div>
            )}
            <div className="mt-3 flex flex-col gap-2">
              {p.transports.map((t) => {
                const st: BackendStatus | undefined = statuses[t.backendId]
                const on = settings.providers[p.id]?.[t.kind] ?? true
                const ok = st?.ready ?? false
                return (
                  <div
                    key={t.backendId}
                    className="flex items-center gap-2 rounded-lg border border-line bg-subtle px-3 py-2"
                  >
                    <span className="text-ink-soft">
                      {t.kind === 'cli' ? (
                        <Terminal width={14} height={14} aria-hidden />
                      ) : (
                        <Key width={14} height={14} aria-hidden />
                      )}
                    </span>
                    <span className="font-ui text-[12.5px] text-ink">{t.label}</span>
                    <span
                      className={
                        'ml-1 text-[11.5px] ' + (ok ? 'text-done' : 'text-danger')
                      }
                    >
                      {st ? st.detail : loading ? 'Checking…' : 'Unknown'}
                    </span>
                    <button
                      type="button"
                      aria-pressed={on}
                      aria-label={`${on ? 'Disable' : 'Enable'} ${p.label} ${t.label}`}
                      onClick={() => setTransport(p.id, t.kind, !on)}
                      className={
                        'ml-auto rounded-md border px-2 py-0.5 text-[11px] ' +
                        (on
                          ? 'border-accent bg-accent-soft text-accent'
                          : 'border-line bg-transparent text-ink-soft')
                      }
                    >
                      {on ? 'On' : 'Off'}
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
    </>
  )
}

// tiny inline wrapper so the section file doesn't need a separate import dance;
// reuse the brand icon from Step 7.
function ProviderIconInline({ provider }: { provider: ProviderId }): JSX.Element {
  return (
    <span className="text-ink-soft">
      <ProviderIconFor provider={provider} />
    </span>
  )
}
```

In the above, replace `ProviderIconFor`/`ProviderIconInline` with a direct
import of `ProviderIcon` from `../icons/ProviderIcon` (the wrapper is only
sketched to keep the snippet self-contained — in code, `import { ProviderIcon }
from '../icons/ProviderIcon'` and render `<ProviderIcon provider={p.id} size={16} />`).
Do **not** keep a duplicate icon component.

**Verify**: `pnpm typecheck` → exit 0.

### Step 14 — `SettingsView.test.tsx`: replace backend test with provider tests

**14a.** Extend the `beforeEach` mock (`:9-11`) to include `backendStatus`:

```ts
;(window as unknown as { planfold: Partial<PlanfoldApi> }).planfold = {
  pickDirectory: vi.fn().mockResolvedValue('/repo/y'),
  backendStatus: vi.fn().mockResolvedValue([
    { id: 'claude-cli', ready: true, detail: 'Installed' },
    { id: 'anthropic-api', ready: false, detail: 'No API key — add one in Settings → Developer' },
    { id: 'codex-cli', ready: false, detail: '`codex` not found on PATH' },
    { id: 'codex-api', ready: true, detail: 'API key set' }
  ])
}
```

**14b.** Add tests (the existing 5 stay; the Models-effort one at `:37-46`
remains valid since the effort control is unchanged):

```ts
it('shows ready/not-configured provider states and per-transport status', async () => {
  render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: /Providers/ }))
  // Claude: claude-cli ready → provider Ready
  expect(await screen.findByLabelText(/Claude provider/)).toBeInTheDocument()
  expect(screen.getAllByText('Ready')[0]).toBeInTheDocument()
  expect(screen.getByText('Installed')).toBeInTheDocument()
  // Codex: codex-api ready (codex-cli not) → still Ready overall
  expect(screen.getByText('API key set')).toBeInTheDocument()
})

it('toggling a transport off persists to settings', async () => {
  const user = userEvent.setup()
  render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: /Providers/ }))
  await screen.findByLabelText(/Claude provider/)
  await user.click(screen.getByRole('button', { name: /Disable Claude Anthropic API/ }))
  expect(JSON.parse(localStorage.getItem('planfold.settings') ?? '{}')).toMatchObject({
    providers: { claude: { api: false } }
  })
})

it('Refresh re-calls backendStatus', async () => {
  render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: /Providers/ }))
  await screen.findByLabelText(/Claude provider/)
  const { backendStatus } = (window as unknown as { planfold: Partial<PlanfoldApi> }).planfold
  const calls = backendStatus!.mock.calls.length
  fireEvent.click(screen.getByRole('button', { name: /Refresh/ }))
  await screen.findByLabelText(/Claude provider/)
  expect(backendStatus!.mock.calls.length).toBeGreaterThan(calls)
})
```

**14c.** If the existing "switches to Models and persists an effort change"
test (`:37-46`) now fails because the Backend row is gone, it should still pass
unchanged (it never touched the Backend row) — confirm and leave it.

**Verify**: `pnpm test -- SettingsView` → 8 pass (5 existing + 3 new).

### Step 15 — `App.tsx`: derive `backendId` at the 3 gen.start sites

**15a.** Imports — add the resolver + status store:

```tsx
import { pickBackendId } from './models'
import { useBackendStatus } from './status/useBackendStatus'
```

Inside `App`, read the store and refresh on mount so resolution isn't stale:

```tsx
const { statuses, refresh: refreshStatuses } = useBackendStatus()
useEffect(() => {
  void refreshStatuses()
}, [refreshStatuses])
```

**15b.** Add a small resolver helper near the other handlers:

```tsx
const backendFor = (model: string): string =>
  pickBackendId(model, settings.providers, statuses)
```

**15c.** Replace the three `backendId: settings.defaultBackendId` reads:
- `App.tsx:272` (stored on `pendingEditRef`): `backendId: backendFor(model)`.
- `App.tsx:289` (the edit `gen.start`): `backendId: backendFor(model)`.
- `App.tsx:317` (the create `gen.start`): `backendId: backendFor(config.model)`.

The edit-fallback revise at `:189` reads `backendId: pe.backendId` — keep it
(it reuses the value stored on `pendingEditRef` at `:272`, now resolved).
`pendingEditRef.current.backendId`'s type (`:91`) stays `string | undefined`.

`pickBackendId` always returns a provider-appropriate id, so a not-ready
provider dispatches its first enabled transport and surfaces the backend's
native error (e.g. "No OpenAI API key configured. Add one in Settings.") via the
existing run-error UI — no new error surface needed.

**Verify**: `pnpm typecheck` → exit 0. `grep -n "defaultBackendId" src/renderer`
returns no matches.

### Step 16 — Full verification + drift sweep

Run, in order:

```
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

Then confirm the removal is total:

```
git grep -n "defaultBackendId\|DEFAULT_BACKEND_ID\|BACKENDS" -- src/renderer
```

Expected: **no matches** in `src/renderer`. (Matches under `src/main/` are the
main-side IPC fallback at `registry.ts:27` + `index.ts:24,126` — those stay.)

**Verify**: all four commands exit 0; the renderer grep is empty; `pnpm test`
shows the new suites (`cli-detect`, `backend-status`, `models`, `useBackendStatus`,
`ModelSelect`) plus the updated `useSettings` / `SettingsView` / `Composer` — no
pre-existing test regresses.

## Test plan

- **`cli-detect.test.ts`** (Step 2c): `isCliInstalled` true/false/null-status.
- **`backend-status.test.ts`** (Step 3e): each of the 4 backends' `status()`
  with injected `isInstalled`/`hasKey` deps. Pattern source: `registry.test.ts`
  fake-backend factory.
- **`models.test.ts`** (create, not yet written above — add it): `pickBackendId`
  prefers ready CLI; falls back to ready API when CLI not ready; falls back to
  first enabled when none ready; `providerReady` aggregates; `providerOfModel`
  resolves. This is the meatiest pure logic — cover it explicitly:
  ```ts
  // cases: claude cli-ready+api-ready -> 'claude-cli';
  //        claude cli-not-ready+api-ready -> 'anthropic-api';
  //        codex none-ready+both-enabled -> 'codex-cli' (first enabled);
  //        codex both-disabled -> 'codex-cli' (ultimate fallback);
  //        providerReady true iff >=1 enabled+ready.
  ```
- **`useBackendStatus.test.ts`** (Step 8): loads + keys statuses; loading flag.
- **`useSettings.test.tsx`** (Step 9): updated migration `toEqual`; toggle
  persists; old-payload upgrade.
- **`ModelSelect.test.tsx`** (Step 10): grouping, header icon, unusable flag,
  change event.
- **`Composer.test.tsx`** (Step 12): Codex model selectable (existing stay green).
- **`SettingsView.test.tsx`** (Step 14): provider states, transport toggle,
  Refresh. Pattern source: existing `SettingsView.test.tsx`.
- **No new test for `App.tsx`**: resolution is covered by `models.test.ts`;
  `App.tsx` just calls `pickBackendId`.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `pnpm typecheck` exits 0.
- [ ] `pnpm lint` exits 0.
- [ ] `pnpm test` exits 0; new suites exist and pass (`cli-detect`,
      `backend-status`, `models`, `useBackendStatus`, `ModelSelect`); updated
      suites pass (`useSettings`, `SettingsView`, `Composer`). No regression.
- [ ] `pnpm build` completes without errors.
- [ ] `git grep -n "defaultBackendId\|DEFAULT_BACKEND_ID\|BACKENDS" -- src/renderer`
      returns no matches.
- [ ] `src/renderer/src/models.ts` exports `PROVIDERS`, `MODELS`, `pickBackendId`,
      `providerReady`, `providerOfModel`, `modelLabel`, `DEFAULT_MODEL`,
      `DEFAULT_EFFORT`, `EFFORTS`, `TransportEnable`, `StatusMap`; it does NOT
      export `BACKENDS` or `DEFAULT_BACKEND_ID`.
- [ ] `Settings` has `providers: TransportEnable` and **no** `defaultBackendId`;
      `DEFAULT_SETTINGS.providers` enables all four transports; a stored payload
      with the old `defaultBackendId` and no `providers` upgrades (the
      upgrade-defaults test is the guard).
- [ ] Settings → Providers renders one card per provider with a Ready/Not
      configured badge (green `text-done` / red `text-danger`) and a row per
      transport (CLI/API) each with an On/Off toggle (persists) and a
      ready/detail pill; a Refresh button re-calls `backendStatus`.
- [ ] Settings → "Models & generation" has **no Backend row**; its Default-model
      control is a grouped `ModelSelect`.
- [ ] The Composer model control is a grouped `ModelSelect` showing
      `[ProviderIcon] modelLabel ▾`; both Claude and Codex models are selectable.
- [ ] `App.tsx`'s three `gen.start` calls pass `backendId: pickBackendId(...)`;
      none read `settings.defaultBackendId`.
- [ ] `AgentBackend` has an optional `status()`; the `backends:status` IPC
      returns a `BackendStatus[]` for all 4 backends; CLI readiness =
      `claude`/`codex` respond to `--version`; API readiness = key present.
- [ ] **Brand icons**: `pnpm dev` → Settings → Providers shows recognizable
      Claude and Codex brand marks (not blank/broken). If either is malformed,
      its `<path d="…">` in `ProviderIcon.tsx` was replaced with the official
      simple-path SVG. (Manual check; documented in Maintenance notes.)
- [ ] No files outside the in-scope list are modified (`git status`), except
      `docs/plans/README.md`.
- [ ] `docs/plans/README.md` status row updated.

## STOP conditions

Stop and report back (do not improvise) if:

- The code at the "Current state" excerpts doesn't match (drift past `1b22dc2`).
- `git grep` in `src/renderer` for `BACKENDS`/`defaultBackendId` finds an
  importer not listed in this plan (a hidden caller the plan didn't account for).
- Extending `ClaudeCliDeps`/`CodexDeps`/`AnthropicBackendDeps`/`CodexBackendDeps`
  with the new optional dep breaks an existing backend test (e.g.
  `anthropic-api-backend.test.ts`) — report rather than weakening those tests.
- Radix `DropdownMenuContent` **throws** (not just warns) on the grouped
  non-item `<div>` children in `ModelSelect` — fallback: render provider name as
  a prefix on each item label and update the tests' queries accordingly. Try the
  grouped-header approach first.
- A named icon (`Server`, `CheckCircle`, `WarningCircle`, `Refresh`, `Terminal`,
  `Key`) is not a valid `iconoir-react` export (recon confirmed they are, but
  verify at the Step 13 typecheck). On failure, pick the closest valid name and
  report.
- A step's verification fails twice after a reasonable fix attempt.
- The work appears to require touching any file outside the in-scope list.

## Maintenance notes

- **One source of truth for providers/models/transports**:
  `src/renderer/src/models.ts` (`PROVIDERS`). Adding a model = one entry there;
  adding a provider = one `ProviderDef` (with its transports) + a
  `ProviderId`/`TransportEnable` extension + a `ProviderIcon` arm + the
  `DEFAULT_SETTINGS.providers` default. The main process picks it up
  automatically if its backend is registered. Do **not** re-introduce a flat
  `MODELS`/`BACKENDS` or a `src/shared/providers.ts`.
- **Backend readiness is advisory for UX, authoritative for resolution
  preference.** `pickBackendId` prefers ready+enabled (CLI first), else the
  first enabled transport — so a provider with no ready transport still
  dispatches and the backend emits its own clear error. If you want a hard
  "block runs when not ready", that's a deliberate future change to `pickBackendId`
  + an App-level error surface (deferred here).
- **CLI "ready" = installed on PATH only.** Login/auth detection was explicitly
  deferred (decided with the maintainer). A CLI that is installed but not logged
  in will show green in the panel and then fail at run time with the CLI's auth
  error. If reliable login detection is added later, extend `isCliInstalled` and
  the `detail` field — `providerReady`/`pickBackendId` need no change.
- **Status freshness**: `useBackendStatus` refreshes on App mount and on
  Providers-section mount + Refresh click. Resolution uses the cached map, so a
  status change in the brief window between mount and a first submit could be
  stale by one refresh cycle — acceptable (the native backend error covers the
  rare mismatch). Do not poll.
- **Brand icon assets**: the two `<path d="…">` values in `ProviderIcon.tsx`
  are simplified stand-ins verified to render; a reviewer should swap in the
  official monochrome single-path SVGs from Anthropic's and OpenAI's brand kits.
  Licensing: provider marks used here solely to identify the provider in a
  compatibility UI — keep them monochrome `currentColor` so they match the
  token-driven theme.
- **Reviewer focus**: (1) no `provider` field added to `GenerateRequest`;
  (2) `Settings` migration upgrades old payloads and drops `defaultBackendId`;
  (3) all new UI is Tailwind utilities with existing tokens (no `global.css`
  edits, no `dark:` variants); (4) `pickBackendId` always returns a
  provider-appropriate backend; (5) the 4 backend `status()` impls are
  defensive (the IPC handler never throws on a backend without/with-failing
  `status`).
