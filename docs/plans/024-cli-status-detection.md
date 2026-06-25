# Plan 024: CLI status detection (installed / logged-in) IPC

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat c7dd24c..HEAD -- src/shared/ipc.ts src/preload/index.ts src/main/index.ts src/main/config.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> material mismatch, treat it as a STOP condition. Also run plan 023's drift
> check (this plan consumes `src/shared/providers.ts`).

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW
- **Depends on**: plan 023 (needs `src/shared/providers.ts` and the `Provider` type)
- **Category**: feature (main-process detection + IPC)
- **Planned at**: commit `c7dd24c`, 2026-06-25

## Why this matters

Plan 023 made the runner multi-provider, but the renderer has no way to know
whether a provider is actually usable on this machine. A user who picks the
Codex model, hits Generate, and sees a vague `Exit 127` error has no path
forward. The settings page (plan 025) needs to answer three questions per
provider before offering it: **Is the CLI installed? Is the user logged in?
What should they do next?**

This plan adds a **read-only detection layer** in the main process and exposes
it through a single new IPC channel, `provider:status`. It deliberately does
NOT spawn login flows (user chose "Detect + guidance text only") — it just
probes the PATH for the binary and checks the well-known auth marker files,
then returns a typed status object the UI can render as a badge + next-step
instruction. The detection module is built around dependency injection (fs

- `which` seams) so it is fully unit-testable without real CLIs installed.

## Current state

### File roles

| File                                | Role                                                                                                                                                                                      |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/shared/ipc.ts`                 | Declares `PlanfoldApi`, the `IPC` channel map, and the global `Window.planfold` augmentation. **In scope** — add `providerStatus()` method + `IPC.providerStatus` channel + result types. |
| `src/preload/index.ts`              | Bridges each API method to `ipcRenderer.invoke`. **In scope** — add the `providerStatus` bridge.                                                                                          |
| `src/main/index.ts`                 | Registers all `ipcMain.handle` routes. **In scope** — register `IPC.providerStatus`.                                                                                                      |
| `src/main/providers/status.ts`      | **CREATE.** The detection logic: `detectProviderStatus(providerId, deps) → Promise<ProviderStatus>`. Pure-ish; all I/O via injected deps.                                                 |
| `src/main/providers/status.test.ts` | **CREATE.** Unit tests with mocked fs + which.                                                                                                                                            |
| `src/shared/providers.ts`           | Created by plan 023. **Out of scope** — import `Provider`, `ProviderId`, `PROVIDER_LIST` from it.                                                                                         |

### The IPC + preload pattern — `src/shared/ipc.ts:12-31`

```ts
export interface PlanfoldApi {
  getVault(): Promise<string | null>
  // ...
  pickDirectory(): Promise<string | null>
  createPlan(title: string): Promise<string>
  // ... etc
}

export const IPC = {
  getVault: 'config:getVault',
  // ...
  deleteFolder: 'vault:deleteFolder'
} as const

declare global {
  interface Window {
    planfold: PlanfoldApi
  }
}
```

Each IPC channel is a string key in the `IPC` map; the preload forwards it
(`src/preload/index.ts:7-29`); the main process registers a handler in
`registerIpc()` at `src/main/index.ts:50-137`. Follow that pattern exactly.

### How the main process resolves paths — `src/main/index.ts:29-31`

```ts
function configPath(): string {
  return join(app.getPath('userData'), 'planfold.json')
}
```

The detection module needs the user's home directory. Node's `os.homedir()` is
the portable source. Do not call `app.getPath('home')` — it does not exist; use
`os.homedir()` directly.

### Detection target facts (per provider)

These are the well-known, documented locations. The detection module checks
them; it never reads token _values_, only existence + non-empty size.

**Claude** (Anthropic `claude` CLI):

- Binary name: `claude` (`PROVIDERS.claude.binary` from plan 023).
- Auth marker: `~/.claude/.credentials.json` (written by `claude login`).
- The marker is a JSON file with an access/refresh token; we check **existence
  and non-zero size only**, never parse or log its contents.

**Codex** (OpenAI `codex` CLI):

- Binary name: `codex`.
- Auth markers (any one counts as "logged in"):
  1. `~/.codex/auth.json` (written by `codex login` — ChatGPT OAuth), OR
  2. `OPENAI_API_KEY` set in the environment (used by `codex exec` per the
     OpenAI docs: "set `CODEX_API_KEY` only for the single `codex exec`
     invocation"). We check `OPENAI_API_KEY` (and `CODEX_API_KEY`) presence —
     value never read, never logged.

### PATH lookup approach

Cross-platform "is the binary on PATH?":

- Use `which` (`npm i -D @types/which` not needed — we inject it). Actually we
  will **not add a dependency**: Node's `child_process.spawnSync` with
  `{ shell: true }` running `where <bin>` (Windows) / `command -v <bin>` (unix)
  is the zero-dep approach and matches the runner's existing `spawn` philosophy.
- The detection module takes a `lookupBinary` dep so tests can stub it.

### Repo conventions to match

- **Dependency injection for I/O**: mirror `RunnerDeps` in `runner.ts:38-42` —
  the detection function takes an optional `deps` bag with `fs` and
  `lookupBinary` stubs. This is how the project keeps main-process logic
  unit-testable (see `runner.test.ts` passing `{ spawn }`).
- **No comments in source** (`CLAUDE.md`).
- **Relative imports** in main process (`../../shared/...`), not aliases.
- **Config tests** (`src/main/config.test.ts`) use real `mkdtempSync` temp
  dirs. The status tests instead use **injected fakes** (because we cannot
  install real CLIs in CI) — that deviation is intentional and is the reason
  for the injection seam.
- **Never log secret values**: the detector must not read token contents. The
  logger (`src/main/agent/log.ts`) is available but should receive only
  `{ provider, installed, loggedIn }` summaries, never file contents.

## Commands you will need

| Purpose   | Command             | Expected on success  |
| --------- | ------------------- | -------------------- |
| Typecheck | `npm run typecheck` | exit 0, no errors    |
| Tests     | `npm test`          | all pass             |
| Build     | `npm run build`     | completes, no errors |

## Scope

**In scope** (the only files you may create or modify):

- `src/main/providers/status.ts` (create)
- `src/main/providers/status.test.ts` (create)
- `src/shared/ipc.ts` (add `ProviderStatus` types, `providerStatus` API method, `IPC.providerStatus` channel)
- `src/preload/index.ts` (add the `providerStatus` bridge)
- `src/main/index.ts` (register the `IPC.providerStatus` handler)
- `docs/plans/README.md` (update this plan's status row)

**Out of scope** (do NOT touch, even though they look related):

- Any renderer file — the Settings UI that _consumes_ this status is plan 025.
- Any change to the runner, mappers, or `GenerateRequest` (plan 023).
- Login flows — no spawning `codex login` / `claude login`. Detection only.
- Reading, parsing, logging, or transmitting any token value. Existence + size only.
- New npm dependencies. Use `child_process.spawnSync` for PATH lookup.

## Git workflow

- Branch: `feat/provider-status-detection`
- Commit style: conventional commits, e.g.
  `feat(ipc): add provider status detection (installed/logged-in)`.
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1 — Define the status types in `src/shared/ipc.ts`

Add these types and the API method. Place the types near the top of the file
(after the existing `VaultEntry` interface, around `ipc.ts:4-10`), and the
method inside `PlanfoldApi` (around `ipc.ts:12-31`), and the channel inside the
`IPC` map (around `ipc.ts:33-52`).

```ts
import type { ProviderId } from './providers'

export type ProviderState = 'ready' | 'not-logged-in' | 'not-installed'

export interface ProviderStatus {
  provider: ProviderId
  installed: boolean
  loggedIn: boolean
  state: ProviderState
  /** Short, human-readable next step. The renderer also pairs this with its own copy. */
  hint: string
}
```

Add to `PlanfoldApi`:

```ts
  providerStatus(): Promise<ProviderStatus[]>
```

Add to the `IPC` map:

```ts
  providerStatus: 'provider:status',
```

Notes:

- The method returns **all** providers' statuses in one call (a `ProviderStatus[]`)
  so the UI renders the whole providers grid from a single round-trip. The main
  handler iterates `PROVIDER_LIST` from plan 023.
- `ProviderState` is derived (`ready` iff `installed && loggedIn`; `not-logged-in`
  iff `installed && !loggedIn`; `not-installed` iff `!installed`). The detector
  computes it so the renderer never has to.
- `hint` is the backend-supplied default guidance (e.g. "Run `codex login` or
  set OPENAI_API_KEY."). The renderer may extend/replace it; duplicating it
  client-side is fine.

**Verify**: `npm run typecheck` → exit 0.

### Step 2 — Create the detection module `src/main/providers/status.ts`

This is the pure-ish core. It takes injected `fs` and `lookupBinary` so tests
need no real binaries. Create:

```ts
import { promises as fs } from 'fs'
import os from 'os'
import { spawnSync } from 'child_process'
import type { ProviderId } from '../../shared/providers'
import { PROVIDER_LIST } from '../../shared/providers'
import type { ProviderState, ProviderStatus } from '../../shared/ipc'

export interface StatusDeps {
  fs?: typeof fs
  homedir?: () => string
  lookupBinary?: (binary: string) => boolean
  env?: Record<string, string | undefined>
}

interface AuthMarker {
  file?: string
  env?: string[]
}

const AUTH_MARKERS: Record<ProviderId, AuthMarker> = {
  claude: { file: '.claude/.credentials.json' },
  codex: { file: '.codex/auth.json', env: ['OPENAI_API_KEY', 'CODEX_API_KEY'] }
}

function fileExists(fsf: typeof fs, absPath: string): Promise<boolean> {
  return fsf
    .stat(absPath)
    .then((st) => st.size > 0)
    .catch(() => false)
}

function deriveState(installed: boolean, loggedIn: boolean): ProviderState {
  if (!installed) return 'not-installed'
  return loggedIn ? 'ready' : 'not-logged-in'
}

function hintFor(provider: ProviderId, state: ProviderState): string {
  if (state === 'not-installed') {
    return provider === 'codex'
      ? 'Install the Codex CLI: npm i -g @openai/codex'
      : 'Install the Claude CLI: npm i -g @anthropic-ai/claude-code'
  }
  if (state === 'not-logged-in') {
    return provider === 'codex'
      ? 'Run `codex login`, or set OPENAI_API_KEY.'
      : 'Run `claude login` to sign in.'
  }
  return ''
}

export async function detectProviderStatus(
  provider: ProviderId,
  deps: StatusDeps = {}
): Promise<ProviderStatus> {
  const fsf = deps.fs ?? fs
  const home = (deps.homedir ?? os.homedir)()
  const lookup = deps.lookupBinary ?? defaultLookupBinary
  const env = deps.env ?? process.env

  const installed = lookup(provider === 'claude' ? 'claude' : 'codex')

  let loggedIn = false
  if (installed) {
    const marker = AUTH_MARKERS[provider]
    const checks: Promise<boolean>[] = []
    if (marker.file) checks.push(fileExists(fsf, `${home}/${marker.file}`))
    if (marker.env) checks.push(Promise.resolve(marker.env.some((k) => Boolean(env[k]))))
    loggedIn = (await Promise.all(checks)).some(Boolean)
  }

  const state = deriveState(installed, loggedIn)
  return { provider, installed, loggedIn, state, hint: hintFor(provider, state) }
}

export async function detectAllProviderStatuses(deps: StatusDeps = {}): Promise<ProviderStatus[]> {
  return Promise.all(PROVIDER_LIST.map((p) => detectProviderStatus(p.id, deps)))
}

function defaultLookupBinary(binary: string): boolean {
  const cmd = process.platform === 'win32' ? `where ${binary}` : `command -v ${binary}`
  const res = spawnSync(cmd, { shell: true, stdio: 'ignore' })
  return res.status === 0
}
```

Design notes:

- Top-level ESM imports (`os`, `spawnSync`) are used because the repo is ESM
  (`"type": "module"` in `package.json`) — `require(...)` would throw
  `ReferenceError: require is not defined` at runtime in the main process.
  Tests still inject `homedir`/`lookupBinary`/`fs`/`env` so the imported
  `os.homedir` / `spawnSync` only run on the production path.
- `fileExists` requires non-zero size so an empty/touch'd marker file does not
  count as logged-in.
- **No token values are read.** `fs.stat` only. This is the security-critical
  invariant — keep it.
- `AUTH_MARKERS` keys must match `ProviderId`. If a third provider is added
  (plan 023 maintenance note), add a marker entry here too.

**Verify**: `npm run typecheck` → exit 0.

### Step 3 — Create the test `src/main/providers/status.test.ts`

Mock fs + lookupBinary + env. Never touch the real home directory. Pattern
source: `src/main/agent/runner.test.ts` (injection style) and
`src/main/config.test.ts` (async fs assertions).

```ts
import { describe, it, expect } from 'vitest'
import { detectProviderStatus, detectAllProviderStatuses } from './status'
import type { ProviderStatus } from '../../shared/ipc'

function fakeFs(files: Set<string>): { fs: any; stat: any } {
  const stat = (p: string) =>
    files.has(p) ? Promise.resolve({ size: 128 }) : Promise.reject(new Error('ENOENT'))
  return { fs: { stat } as any, stat }
}

describe('detectProviderStatus', () => {
  it('reports not-installed when the binary is missing', async () => {
    const { fs } = fakeFs(new Set())
    const s = await detectProviderStatus('codex', {
      fs,
      homedir: () => '/home/u',
      lookupBinary: () => false,
      env: {}
    })
    expect(s).toMatchObject({
      provider: 'codex',
      installed: false,
      loggedIn: false,
      state: 'not-installed'
    })
    expect(s.hint).toContain('npm i -g @openai/codex')
  })

  it('reports not-logged-in when installed but no auth marker', async () => {
    const { fs } = fakeFs(new Set())
    const s = await detectProviderStatus('claude', {
      fs,
      homedir: () => '/home/u',
      lookupBinary: () => true,
      env: {}
    })
    expect(s.state).toBe('not-logged-in')
    expect(s.hint).toContain('claude login')
  })

  it('reports ready for claude when ~/.claude/.credentials.json exists', async () => {
    const { fs } = fakeFs(new Set(['/home/u/.claude/.credentials.json']))
    const s = await detectProviderStatus('claude', {
      fs,
      homedir: () => '/home/u',
      lookupBinary: () => true,
      env: {}
    })
    expect(s.state).toBe('ready')
  })

  it('reports ready for codex when OPENAI_API_KEY is set even without auth.json', async () => {
    const { fs } = fakeFs(new Set())
    const s = await detectProviderStatus('codex', {
      fs,
      homedir: () => '/home/u',
      lookupBinary: () => true,
      env: { OPENAI_API_KEY: 'sk-present' }
    })
    expect(s.state).toBe('ready')
  })

  it('treats a zero-byte auth file as not logged in', async () => {
    const stat = (p: string) =>
      p === '/home/u/.codex/auth.json'
        ? Promise.resolve({ size: 0 })
        : Promise.reject(new Error('ENOENT'))
    const s = await detectProviderStatus('codex', {
      fs: { stat } as any,
      homedir: () => '/home/u',
      lookupBinary: () => true,
      env: {}
    })
    expect(s.state).toBe('not-logged-in')
  })

  it('detectAllProviderStatuses returns one entry per provider', async () => {
    const { fs } = fakeFs(new Set())
    const all: ProviderStatus[] = await detectAllProviderStatuses({
      fs,
      homedir: () => '/home/u',
      lookupBinary: () => false,
      env: {}
    })
    expect(all.map((s) => s.provider).sort()).toEqual(['claude', 'codex'])
  })
})
```

Note: the test that sets `OPENAI_API_KEY: 'sk-present'` uses a clearly-fake
placeholder. Never put a real key in a test. The detector only checks
truthiness (`Boolean(env[k])`), never uses the value.

**Verify**: `npm test -- status` → 6 tests pass.

### Step 4 — Wire the IPC handler in `src/main/index.ts`

**4a.** Add imports near the top (alongside the existing
`import { readVaultDir, writeVaultDir } from './config'`):

```ts
import { detectAllProviderStatuses } from './providers/status'
```

**4b.** Register the handler inside `registerIpc()` (anywhere in the body,
e.g. after the `cancelGeneration` handler at `src/main/index.ts:94-97`):

```ts
ipcMain.handle(IPC.providerStatus, () => detectAllProviderStatuses())
```

That is the entire main-side wiring. The handler takes no arguments and returns
the full status array. It does not log; the renderer will decide what to show.

**Verify**: `npm run typecheck` → exit 0. Then `npm test` → all green (the
existing main tests are unaffected; the new handler is not invoked by any
existing test).

### Step 5 — Bridge the preload `src/preload/index.ts`

Add to the `api` object (alongside `pickDirectory`, around `preload/index.ts:20`):

```ts
  providerStatus: () => ipcRenderer.invoke(IPC.providerStatus),
```

**Verify**: `npm run typecheck` → exit 0 (confirms the new method satisfies the
`PlanfoldApi` interface added in Step 1).

### Step 6 — Full verification

Run, in order:

```
npm run typecheck
npm test
npm run build
```

All three must succeed. `npm test` must show the prior tests **plus** the new
`status` (6) tests — no existing test regresses.

## Test plan

- **`status.test.ts`** (Step 3): six cases covering the full state matrix —
  not-installed, not-logged-in, ready (file marker), ready (env marker),
  zero-byte-file edge, and the "all providers" aggregator. Pattern source:
  injection style from `runner.test.ts`, async assertions from `config.test.ts`.
- **No integration test** that spawns a real CLI — by design. The unit tests
  with injected `lookupBinary`/`fs`/`env` are the contract; they run on any
  machine regardless of what's installed.
- **No preload/main-handler unit test** — these are thin pass-throughs. Their
  correctness is the typecheck (`PlanfoldApi` satisfied) plus the manual check.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `src/main/providers/status.ts` and `src/main/providers/status.test.ts`
      exist with the shapes specified.
- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` exits 0; the new `status` (6) tests exist and pass; all
      existing tests still pass.
- [ ] `npm run build` completes without errors.
- [ ] `PlanfoldApi.providerStatus(): Promise<ProviderStatus[]>` exists; the
      preload bridges it; `IPC.providerStatus === 'provider:status'`.
- [ ] `grep -rn "credentials.json\|auth.json" src/main/providers/status.ts`
      returns matches ONLY in the `AUTH_MARKERS` constant — never in a log
      statement or a value-reading call. (`fs.stat` only.)
- [ ] No npm dependencies were added (`package.json` unchanged).
- [ ] No files outside the in-scope list are modified (`git status`), except
      `docs/plans/README.md`.
- [ ] `docs/plans/README.md` status row for Plan 024 updated.

## STOP conditions

Stop and report back (do not improvise) if:

- Plan 023 has not landed (i.e. `src/shared/providers.ts` or `PROVIDER_LIST`
  does not exist). This plan depends on it; do not recreate the provider type
  locally — report and wait.
- The code at `ipc.ts:12-52`, `preload/index.ts:6-29`, or `main/index.ts:50-137`
  does not match the "Current state" excerpts (drift past `c7dd24c`).
- The Claude credentials path (`.claude/.credentials.json`) or the Codex auth
  path (`.codex/auth.json`) is wrong on the installed CLI version you can check
  against — report the actual path discovered and pause. Do not guess a new path.
- `spawnSync(cmd, { shell: true })` is blocked by Electron's process sandbox on
  the target platform (fuses / sandbox policy) such that the PATH lookup never
  resolves even when the binary is installed — report the platform/sandbox error
  so the lookup strategy can be revisited (do not switch to a third-party
  `which` dependency without sign-off).
- A step's verification fails twice after a reasonable fix attempt.
- The work appears to require touching any file outside the in-scope list.

## Maintenance notes

- **Never read token values.** The detector uses `fs.stat` for size > 0. If a
  future change needs to inspect the token (e.g. to check expiry), it must
  parse without logging and must be gated behind an explicit user action — never
  automatic. Treat `~/.codex/auth.json` and `~/.claude/.credentials.json` as
  secrets-at-rest.
- **Adding a third provider**: add a binary to `PROVIDERS` (plan 023), an entry
  to `AUTH_MARKERS` here, and (if its login is env-based) an env-key array. The
  `detectAllProviderStatuses` aggregator picks it up automatically.
- **Performance**: `detectAllProviderStatuses` runs two `spawnSync` PATH
  lookups on every call. The renderer (plan 025) should cache the result and
  only re-call on explicit "Refresh" or on settings open — do not poll.
- **`command -v` vs `where`**: the platform branch is in `defaultLookupBinary`.
  If a future platform needs a different lookup (e.g. a sandboxed build), inject
  `lookupBinary` from the handler instead of editing the default.
- **Reviewer focus**: (1) no token values are ever read or logged (grep for the
  auth filenames); (2) the injection seam is real — tests pass with no CLIs
  installed; (3) `ProviderState` is derived in one place (`deriveState`).
