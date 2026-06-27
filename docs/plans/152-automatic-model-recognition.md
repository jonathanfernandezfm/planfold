# Plan 152 — Automatic model recognition (live Anthropic/OpenAI model discovery)

**Planned at commit:** `e25bc94`
**Priority:** P2 · **Effort:** M–L · **Risk:** MED · **Depends on:** — (082/085 API backends shipped; 105 provider/model picker shipped)

## Why this matters

The model lists are **hardcoded** in `src/renderer/src/models.ts` (`PROVIDERS[].models`).
When Anthropic/OpenAI ship a new model, the user can't pick it until the app is
rebuilt, and a saved `defaultModel` that gets deprecated silently fails at run
time. The API backends already instantiate provider SDKs that expose a
`models.list()` endpoint — we can discover the live model roster on demand.

This plan adds **opt-in, on-demand** live model discovery for the two API
providers (Anthropic, OpenAI/Codex) behind a "Refresh models" button in
Settings, merges discovered models into the picker for the session, and adds a
defensive **default-model validation fallback**. It does **not** auto-fetch on
startup (no surprise network calls, no key required to launch).

## Current state (verified at `e25bc94`)

`src/renderer/src/models.ts:24-57` — static `PROVIDERS` with hardcoded `models`:

```ts
export const PROVIDERS: ProviderDef[] = [
  { id: 'claude', label: 'Claude',
    models: [ { id: 'claude-opus-4-8', label: 'Opus 4.8' }, /* … */ ],
    transports: [ { kind: 'cli', backendId: 'claude-cli', … }, { kind: 'api', backendId: 'anthropic-api', … } ] },
  { id: 'codex', label: 'Codex', models: [ { id: 'gpt-5.5', … }, … ],
    transports: [ { kind: 'cli', backendId: 'codex-cli', … }, { kind: 'api', backendId: 'codex-api', … } ] },
  { id: 'opencode', … }
]
export const MODELS = PROVIDERS.flatMap(p => p.models.map(m => ({ id: m.id, label: m.label, provider: p.id })))
```

The Anthropic backend (`src/main/agent/anthropic-api-backend.ts`) constructs
`new Anthropic({ apiKey })`; the OpenAI/Codex backend
(`src/main/agent/codex-api-backend.ts`) constructs `new OpenAI({ apiKey })`.
Both SDKs expose `client.models.list()` (REST `GET /v1/models`).

API keys are stored encrypted in the main process and read via the existing
secrets layer (`src/main/secrets.ts`, `getSecret`/`hasSecret`). There is **no
key-read path to the renderer** — so model discovery MUST run in the main
process and return only `{id,label}` lists over IPC.

OpenCode already does main-process model discovery (plan 143,
`src/main/agent/opencode-models.ts` + `listOpenCodeModels` IPC) — **follow that
exact pattern** for IPC wiring and the SettingsView call site.

## Scope

**In scope (files you may edit):**
- `src/shared/agent.ts` — add a `DiscoveredModels` type and the IPC method
  signature on the `PlanfoldAgent`/preload contract (mirror how
  `listOpenCodeModels` is typed).
- `src/main/agent/anthropic-api-backend.ts`, `src/main/agent/codex-api-backend.ts`
  — add an exported `discover<Provider>Models()` function (or a static method)
  that reads the stored key, calls `client.models.list()`, maps to `{id,label}`,
  and returns `[]` on any error (missing key, network, etc.). Do not throw.
- `src/main/index.ts` — register a `models:discover` IPC handler that calls both
  discovery functions and returns `{ claude: [...], codex: [...] }`. Wrap in
  try/catch; never reject — return empty arrays on failure.
- `src/preload/index.ts` — expose `discoverModels()` on `window.planfold`
  (mirror `listOpenCodeModels`).
- `src/renderer/src/models.ts` — add a `modelExists(id: string): boolean` helper
  and keep the static lists as the always-present fallback.
- `src/renderer/src/components/settings/SettingsView.tsx` — in the Models
  section, add a "Refresh models" `<Button variant="ghost" size="sm">` (reuse
  the `Refresh` iconoir icon already used by `ProvidersSection`) that calls
  `window.planfold.discoverModels()`, and surface the discovered models in the
  picker for the session (merge by id, discovered entries augment static ones —
  never remove static entries).
- Validation fallback: where the default model is read for the picker (Composer
  / settings load), if `!modelExists(savedDefault)` fall back to `DEFAULT_MODEL`.
  Locate the exact site with `grep -rn "DEFAULT_MODEL" src/renderer`.

**Out of scope (do NOT touch):**
- CLI model detection (`claude models list`, etc.) — separate concern.
- Auto-fetch on startup or any automatic/background network call.
- Persisting discovered models to disk across sessions (session-only is fine).
- The OpenCode discovery path — leave `opencode-models.ts` untouched; only
  reuse its wiring pattern.
- Changing `pickBackendId`, transports, or the provider grouping.

## Steps

1. **Read the exemplar.** Open `src/main/agent/opencode-models.ts`,
   `src/main/index.ts` (find the `listOpenCodeModels` handler), `src/preload/index.ts`
   (find its exposure), and `SettingsView.tsx` (find where `listOpenCodeModels`
   is called). Mirror this wiring exactly for the new `models:discover` channel.
2. **Discovery functions.** In each API backend file add an exported async
   function, e.g. `export async function discoverAnthropicModels(): Promise<ProviderModel[]>`
   that: reads the stored key (same helper the backend already uses); if no key,
   returns `[]`; else constructs the SDK client, calls `client.models.list()`,
   maps results to `{ id, label }` (use the model id as a humane label, or the
   SDK's `display_name` if present), and returns `[]` on any thrown error.
3. **IPC + preload.** Add the `models:discover` handler in `index.ts` returning
   `{ claude, codex }`, type it in `src/shared/agent.ts`, expose it in preload.
4. **`modelExists` + fallback.** Add `modelExists` to `models.ts`; apply the
   default-model fallback at the picker read site.
5. **Settings UI.** Add the "Refresh models" button + loading state; on success,
   merge discovered models into the rendered picker options (static ∪ discovered,
   keyed by id). Show a subtle "No new models found" / count hint, matching the
   tone of the existing `ProvidersSection` refresh.
6. **Tests.** Add unit tests:
   - `models.test.ts`: `modelExists` returns true for a static id, false for junk.
   - A discovery-function test per backend that injects a fake SDK client
     (follow how the existing backend tests inject `deps`/fakes — see
     `anthropic-api-backend.test.ts`) asserting it maps list output to `{id,label}`
     and returns `[]` when the key is absent and when the client throws.

## Verification (run from the worktree root)

```
pnpm install            # first run only — new worktree has no node_modules
pnpm typecheck
pnpm test
pnpm build
```

All must pass. The new tests must be included in the `pnpm test` run.

## Done criteria

- `pnpm typecheck && pnpm test && pnpm build` all green.
- A "Refresh models" control exists in Settings → Models & generation; clicking
  it with no API key configured does nothing harmful (empty result, no crash).
- `modelExists('claude-opus-4-8') === true` and a deprecated/unknown saved
  default falls back to `DEFAULT_MODEL` in the picker.
- No key material crosses the IPC boundary (discovery runs in main; only
  `{id,label}` lists are returned).

## STOP conditions (report back instead of improvising)

- If the installed SDK version does **not** expose `models.list()` (check
  `node_modules/@anthropic-ai/sdk` and `node_modules/openai`), STOP — do not
  hand-roll raw `fetch` calls to undocumented endpoints; report the SDK surface.
- If wiring discovery requires a renderer-readable key path, STOP — that breaks
  the security invariant; report instead.

## Maintenance notes

Future: a CLI-model-detection plan and a cached/persisted roster can build on
this IPC. Keep discovery failure-soft — the static lists must always remain the
fallback so the app works offline and without keys.
