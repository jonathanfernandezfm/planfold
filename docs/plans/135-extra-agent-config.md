# Plan 135 — Extra agent configuration (per-backend CLI args + run timeout)

**Planned at:** commit `4d6edbc`, 2026-06-27 · **Priority:** P2 · **Effort:** M · **Risk:** LOW · **Depends on:** —

## Why

Advanced users sometimes need to pass extra flags to the local agent CLIs (e.g.
`--verbose`, a custom config flag) or cap how long a generation run may take.
Today there is no way to do either without editing the code. This adds two
optional, per-CLI-backend knobs — **extra CLI arguments** and a **run timeout**
— persisted in Settings and applied to CLI generation runs. API backends are
explicitly out of scope (they don't shell out, so neither knob applies).

## Security model — shell-injection guard (read this first)

The CLI backends spawn with `shell: true` (required for the Windows `.cmd`
shims), which means Node does **not** quote the arg list and cmd.exe will
space-split / metacharacter-interpret any token. Letting a user append arbitrary
args verbatim would therefore be a shell-injection vector.

Every user-supplied extra arg is validated against a strict flag charset before
it reaches the shell:

```ts
const ARG_CHARSET = /^[\w./:=-]+$/
```

This allowlist (alphanumerics, `_`, `.`, `/`, `:`, `=`, `-`) deliberately
excludes spaces, quotes, `&`, `|`, `;`, `(`, `)`, `\`, `$`, backticks, and all
other shell metacharacters. **Any arg that fails validation is DROPPED and
logged via the backend `log` — it is never passed to the shell.** This is
defense-in-depth on top of the existing stdin-prompt / contract-file delivery
that keeps the *prompt* out of the arg list.

If a bypass is ever found in this charset, the fix is to **tighten it further**,
never to relax it.

## Stack / conventions (match these)

- Electron 31 + React 18 + TypeScript + Tailwind v4 + Vitest. Package manager is **pnpm**.
- **All styling MUST be Tailwind utilities in JSX.** No `global.css` edits, no
  `dark:` variants. Reuse existing tokens (`text-ink`, `text-ink-soft`,
  `border-line`, `bg-code`, `ring-accent`, `font-mono`, `font-read`).
- Path aliases: `@shared` → `src/shared`, `@ui` → `src/renderer/src/ui`.
- Tests are co-located `*.test.ts(x)`; `.tsx` uses jsdom.
- Commit style: conventional prefixes (`feat:`, `test:`, `docs:`).

## Current state (at `4d6edbc`)

- `src/shared/agent.ts` — `GenerateRequest` (the payload passed to `agent:start`).
- `src/main/agent/runner.ts` — `runAgent` spawns `claude`; `buildArgs(req,
  contractFile)` builds the arg list (~lines 96–118); `buildPrompt` (~79–94).
- `src/main/agent/codex-cli-backend.ts` — `buildCodexArgs` (~37–44), `start`
  (~57–134). Both CLI backends spawn with `shell: true` and pipe the prompt via
  stdin.
- `src/renderer/src/settings/useSettings.ts` — `Settings`, `DEFAULT_SETTINGS`,
  `mergeSettings`, `useSettings()`.
- `src/renderer/src/components/settings/SettingsView.tsx` — the **Developer**
  section (`DeveloperSection`) currently has two `ApiKeyRow`s (Anthropic, OpenAI).
- `src/renderer/src/App.tsx` — three `gen.start({...})` call sites: `submitComposer`
  create, `startEdit`, and the revise-fallback inside the done-save effect.

## Files in scope

- `src/shared/agent.ts` — add `extraArgs?` and `timeoutMs?` to `GenerateRequest`.
- `src/main/agent/runner.ts` — `validateExtraArgs` helper; append in `buildArgs`;
  apply `timeoutMs` in `runAgent`.
- `src/main/agent/codex-cli-backend.ts` — append validated args in `buildCodexArgs`;
  apply `timeoutMs` in `start`.
- `src/renderer/src/settings/useSettings.ts` — `backendConfig` field + merge.
- `src/renderer/src/components/settings/SettingsView.tsx` — CLI config rows in the
  Developer section.
- `src/renderer/src/App.tsx` — `backendRunOpts(backendId)` helper; thread into all
  three `gen.start` call sites.
- Tests: `runner.test.ts`, `codex-cli-backend.test.ts`, `useSettings.test.tsx`,
  `SettingsView.developer.test.tsx`.

## Files explicitly OUT of scope

- `src/main/agent/anthropic-api-backend.ts`, `codex-api-backend.ts` — API backends.
- `src/shared/ipc.ts`, `src/main/index.ts` — no IPC change (the new fields ride
  the existing `GenerateRequest`).
- `global.css`, `tailwind.css`, `package.json` — no CSS / dependency changes.
- Dynamic backend discovery, per-model config, changing the shell spawn strategy.

## Steps

### 1. Shared contract (`src/shared/agent.ts`)

Add two optional fields to `GenerateRequest`, matching the comment style of the
existing fields:

```ts
  /** Extra CLI arguments appended after the built-in args for CLI backends. Each
   *  arg is validated to a strict flag charset and any that fail are DROPPED
   *  (logged, never passed to the shell) because the CLIs spawn with shell:true.
   *  Ignored by API backends. Optional. */
  extraArgs?: string[]
  /** Kill the CLI run after this many milliseconds. Absent ⇒ no timeout. Optional. */
  timeoutMs?: number
```

### 2. CLI backends apply them (with the security guard)

**`runner.ts` (claude):**

- Export `validateExtraArgs(args?: string[], log?: AgentLogger): string[]` — pure
  filter against `ARG_CHARSET` (`/^[\w./:=-]+$/`); dropped args go through `log`.
- In `buildArgs`, after the existing args, append `...validateExtraArgs(req.extraArgs, log)`.
  `buildArgs` now receives the `log` and forwards it.
- In `runAgent`, if `req.timeoutMs` is a finite positive number, start
  `setTimeout(() => { child.kill(); settle({ type: 'error', message: \`Plan
  generation timed out after ${req.timeoutMs}ms\` }) }, req.timeoutMs)`. Clear it
  in the existing `cleanup` (which runs on close/error) and in `cancel`.

**`codex-cli-backend.ts`:**

- `buildCodexArgs(req, log?)` appends `...validateExtraArgs(req.extraArgs, log)`
  (import the helper from `runner.ts`).
- `start` applies the same `timeoutMs` pattern; clear the timer inside `settle`
  (the single terminal point) and in `cancel`.

Behavior is identical when `extraArgs`/`timeoutMs` are absent (the default).

### 3. Settings (`useSettings.ts`)

Add a `BackendRunConfig` interface and a `backendConfig` map keyed by backend id:

```ts
export interface BackendRunConfig {
  /** Space-separated extra CLI args. Validated to a flag charset at spawn time. */
  extraArgs?: string
  /** Kill the run after this many seconds. Empty/undefined ⇒ no timeout. */
  timeoutSec?: number
}
```

`Settings.backendConfig: Record<string, BackendRunConfig>`.
`DEFAULT_SETTINGS.backendConfig = {}`. `mergeSettings`:
`backendConfig: stored.backendConfig ?? {}`.

### 4. Settings UI (`SettingsView.tsx`)

In `DeveloperSection` (below the two `ApiKeyRow`s), add a **"CLI run
configuration"** sub-heading and one row per CLI backend in a constant list
`['claude-cli', 'codex-cli']` (do NOT depend on other plans). Each row reuses
the `border-b border-line py-6 last:border-b-0` layout and contains:

- The backend label.
- **Extra arguments** text input (`aria-label="<Label> extra arguments"`,
  space-separated, mono font).
- **Timeout (seconds)** number input (`aria-label="<Label> timeout seconds"`;
  empty = no timeout) with helper copy "Optional. Kills the run after this many
  seconds."
- A one-line note: "Arguments are validated to a flag charset; unsupported
  characters are dropped."

Both inputs persist on change via `update({ backendConfig: { ...prev, [id]:
{ ...prev[id], ...patch } } })`.

### 5. Generation wiring (`App.tsx`)

Add a tiny helper inside the component:

```ts
const backendRunOpts = (backendId: string): { extraArgs?: string[]; timeoutMs?: number } => {
  const cfg = settings.backendConfig[backendId]
  if (!cfg) return {}
  const parts = (cfg.extraArgs ?? '').split(/\s+/).filter(Boolean)
  const sec = typeof cfg.timeoutSec === 'number' && cfg.timeoutSec > 0 ? cfg.timeoutSec : undefined
  return {
    ...(parts.length ? { extraArgs: parts } : {}),
    ...(sec ? { timeoutMs: sec * 1000 } : {})
  }
}
```

Spread `...backendRunOpts(<backendId>)` into **all three** `gen.start({...})`
call sites (`submitComposer` create uses `backendFor(config.model)`, `startEdit`
uses `backendFor(model)`, the revise-fallback uses `pe.backendId`).

## Verification (run from the worktree root with pnpm)

1. `pnpm install` (first time in this worktree).
2. `pnpm typecheck` → no errors.
3. `pnpm test` → all green, including the new tests.
4. `pnpm lint` → clean.

## Done criteria (machine-checkable)

- `validateExtraArgs(['ok', 'bad arg'])` returns `['ok']`.
- A `GenerateRequest` with `extraArgs: ['--verbose']` produces a `claude`/`codex`
  spawn whose arg list ends with `--verbose`.
- A `GenerateRequest` with `timeoutMs: N` causes the child to be killed and an
  `error` event (`Plan generation timed out after ${N}ms`) after `N` ms.
- Settings → Developer shows a "CLI run configuration" block with rows for
  `claude-cli` and `codex-cli`; editing them persists to `backendConfig`.
- `pnpm typecheck`, `pnpm test`, `pnpm lint` all pass.

## Test plan

- `runner.test.ts`: `validateExtraArgs` keeps valid, drops invalid, logs dropped;
  extra args appended after built-in args; `timeoutMs` kills + errors + clear on
  close; cancel clears the timeout.
- `codex-cli-backend.test.ts`: validated extra args appended; timeout path;
  cancel clears the timeout.
- `useSettings.test.tsx`: `backendConfig` default `{}`, merge from old payload,
  persist + read back.
- `SettingsView.developer.test.tsx`: rows render for both CLIs; extra-args and
  timeout inputs persist on change.

## Maintenance notes

- When a new CLI backend is added, append its `{ id, label }` to the
  `CLI_BACKENDS` constant in `SettingsView.tsx`. The runner/codex apply logic is
  generic and needs no change.
- The `ARG_CHARSET` is the single chokepoint for the injection guard. Tighten
  (never loosen) if a bypass is discovered. If a legitimate flag needs a new
  character, audit it against cmd.exe metacharacters first.
- API backends ignore both fields by design; do not wire `extraArgs`/`timeoutMs`
  there without re-evaluating the threat model (API args don't shell out, so the
  guard is irrelevant, but the timeout semantics differ).

## STOP conditions

- The flag charset `/^[\w./:=-]+$/` admits a shell metacharacter (it does not —
  spaces/quotes/`&`/`|`/`;`/`$`/backtick/backslash are all excluded). If a bypass
  is found, STOP and report rather than weakening it.
- The change requires touching an out-of-scope file (API backends, IPC, global.css).
- A verification command fails twice after a reasonable fix.
