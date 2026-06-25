# Plan 051: Design spike — multi-backend agent support (CLI + API adapters)

> **Executor instructions**: This is a **design/spike plan**, not a
> build-everything plan. Investigate, prototype in a branch, define the
> adapter interface, and list the open questions. Do NOT ship a second
> production backend behind a flag in this plan — the deliverable is a
> design decision + a thin interface extraction + (optionally) a throwaway
> prototype that proves the event normalization. Run the verification
> commands at each milestone. If anything in "STOP conditions" occurs,
> stop and report. Update the status row in `docs/plans/README.md`.

> **Drift check (run first)**: `git diff --stat c7dd24c..HEAD -- src/main/agent/ src/shared/agent.ts docs/specs/2026-06-24-planfold-planning-tool-design.md`
> Reconcile against the live code before relying on the excerpts below.

## Status

- **Priority**: P3
- **Effort**: L (spike scope: M; full implementation deferred)
- **Risk**: MED
- **Depends on**: plans/041-ipc-characterization-tests.md (the streaming pipeline needs a test net before the backend seam is touched)
- **Category**: direction
- **Planned at**: commit `c7dd24c`, 2026-06-25

## Why this matters

Planfold today hardcodes a single backend: `spawn('claude', …)` in
`src/main/agent/runner.ts`. The product's own design spec specifies a
matrix of adapters — CLI (`claude`, `codex`) and API (Anthropic, OpenAI) —
normalized to one event stream. `docs/to-do.md` lists "CLIs, API and
models integration configuration" as planned work, and the Settings UI
already ships a Models section plus a "Developer / Advanced agent
configuration" stub. Users without a local `claude` subscription (Cursor/
Codex users, API-only teams) cannot use the product at all today — this is
the spec's explicit persona. The event-normalization design is already
done in `runner.ts`/`map.ts`; this spike extracts the seam and proves a
second adapter is reachable, so a follow-on build plan can land one
without re-architecting.

This is a direction finding: product strategy (which adapter first,
keychain storage, pricing) belongs to the maintainer. This plan produces
the grounded design options.

## Current state

- `src/main/agent/runner.ts:68-127` — `runAgent(req, onEvent, deps)` spawns `claude` with `--output-format stream-json`, pipes stdout through `createLineBuffer` → `mapClaudeEvent`, settles a terminal event on close. The `AgentHandle { cancel() }` is the lifecycle surface.
- `src/main/agent/map.ts` — maps the `claude` stream envelope to the `AgentEvent` union in `src/shared/agent.ts:9-14` (`text`/`thinking`/`activity`/`done`/`error`). NOTE (audit): `map.ts:38` uses `line as Record<string, any>` — typed narrowing of the claude envelope is part of the cleanup this spike enables.
- `src/shared/agent.ts:20-27` — `GenerateRequest { task, mode?, currentPlan?, model?, effort?, contextDirs? }` is backend-neutral already (no `claude`-specific fields).
- `src/main/index.ts:80-97` — `startGeneration` handler owns the `runs` Map + `runCounter` and calls `runAgent`; it also forwards `contextDirs` straight into argv/cwd.
- Settings UI: `src/renderer/src/components/settings/SettingsView.tsx` (Models section ~lines 174-230; Developer "Advanced agent configuration" stub ~lines 42, 269-272 per audit — RE-CONFIRM). `src/renderer/src/settings/useSettings.ts` holds `defaultModel`/`defaultEffort`/`defaultContextDirs` (renderer localStorage).
- Design intent: `docs/specs/2026-06-24-planfold-planning-tool-design.md:105-107` (two adapter kinds), `:31` (API-only persona), `:157` (backend choice as milestone-2-defining).
- Security note (from Plan 042): `contextDirs` become the child's `cwd` and `--add-dir` targets with no validation today; any adapter seam must preserve the vault boundary.

## Commands you will need

| Purpose   | Command                  | Expected on success |
|-----------|--------------------------|---------------------|
| Install   | `npm install`            | exit 0              |
| Typecheck | `npm run typecheck`      | exit 0              |
| Tests     | `npm test`               | all pass            |

## Scope

**In scope (spike deliverables)**:
- A design doc at `docs/specs/2026-06-25-multi-backend-agent-design.md` (new) capturing: the extracted `AgentBackend` interface, the event-normalization contract, the per-backend config shape, the keychain/storage decision for API keys, and the selected first API adapter with rationale.
- A minimal, NON-shipped refactor of `src/main/agent/runner.ts` extracting an `AgentBackend` interface — keep the existing `claude` CLI path as the first implementation. This refactor MAY ship if it is behavior-preserving and fully covered by Plan 041's tests + `runner.test.ts`; otherwise it lands in the follow-on build plan.
- A throwaway prototype branch demonstrating one API adapter (Anthropic recommended — same event vocabulary as `claude`'s stream-json) driving the existing `AgentEvent` stream end-to-end against a fake/echo transport. This need not be merged.

**Out of scope**:
- Do NOT ship a production API adapter or pull in the Anthropic/OpenAI SDK as a runtime dependency in this plan.
- Do NOT build the API-key UI or keychain integration (specify it; implement in the follow-on).
- Do NOT change `GenerateRequest`'s wire shape.
- Do NOT remove the `claude` CLI path — it remains the default backend.

## Git workflow

- Branch: `advisor/051-multi-backend-spike`
- Commit the design doc and (if behavior-preserving) the interface extraction separately. Conventional messages:
  - `docs(specs): multi-backend agent design spike`
  - `refactor(agent): extract AgentBackend interface (behavior-preserving)`
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Inventory the `claude`-specific assumptions

Read `src/main/agent/runner.ts`, `map.ts`, `line-buffer.ts`, and `src/shared/agent.ts`. Enumerate every `claude`-specific concern: argv construction, the stream-json envelope shape, the `--add-dir`/`--permission-mode`/`--allowedTools` flags, the tool-allowlist (Read/Grep/Glob), and the `cwd` semantics. Record this in the design doc as "current backend coupling."

**Verify**: the inventory is in the doc; nothing code-side changed.

### Step 2: Propose the `AgentBackend` interface

Define an interface that both a CLI and an API adapter can satisfy. Sketch (to refine in the doc):

```ts
export interface AgentBackend {
  readonly id: string                                  // 'claude-cli' | 'anthropic-api' | …
  start(req: GenerateRequest, onEvent: (e: AgentEvent) => void): AgentHandle
}

export interface AgentHandle { cancel(): void }
```

Keep the EXISTING `runAgent` signature intact (it is tested); wrap it as the `claude-cli` backend's `start`. The main process's `startGeneration` handler (`src/main/index.ts:80-97`) then resolves a backend by id (from settings) instead of calling `runAgent` directly.

Address in the doc:
- Where backend selection lives (main process; fed by `useSettings`).
- How `contextDirs` map onto each backend kind (CLI: `cwd` + `--add-dir`; API: a fixed toolset the runner loop calls — `read_file`/`grep`/`list_dir` per the design spec `:107`).
- How the API adapter runs Planfold's OWN agent loop with the fixed toolset (this is the hard part; outline the loop: send system+user → stream deltas → dispatch tool_use → feed tool_result → repeat until stop).

**Verify**: design doc section complete; `npm run typecheck` still exits 0 (no code change yet in this step).

### Step 3: Behavior-preserving interface extraction (OPTIONAL — only if clean)

If the extraction is a pure mechanical move (introduce `AgentBackend`, implement `claude-cli` via the existing `runAgent`, route `startGeneration` through a `Map<id, AgentBackend>`), make the change and rely on Plan 041's IPC tests + `runner.test.ts` to prove behavior is preserved. If it is NOT clean (e.g. the `runs` Map lifecycle couples to the spawn), STOP extracting and leave it for the build plan — record why.

**Verify**: `npm run typecheck` → exit 0; `npm test` → all pass (including Plan 041 lifecycle tests).

### Step 4: Throwaway prototype (NOT merged)

On a side branch, implement `AnthropicApiBackend` against a fake transport (a stub that replays canned stream-json-equivalent events), proving the `AgentEvent` normalization works for `text`/`thinking`/`activity`/`done`/`error`. Confirm the renderer's `useGeneration` consumes the events unchanged (no `claude`-specific fields leak). Capture findings + open questions in the design doc. Do not merge this prototype.

**Verify**: the prototype runs against the fake transport and produces the expected `AgentEvent` sequence; documented.

### Step 5: Open questions for the maintainer

Record these explicitly in the design doc (do not decide unilaterally):
1. Which adapter ships first (Anthropic API is recommended: same model family as the existing `claude` default, same event vocabulary).
2. Where API keys live — OS keychain (`keytar`/Electron `safeStorage`) is strongly preferred over localStorage; the existing `useSettings` (renderer localStorage) must NOT store secrets. This is a hard requirement, not open.
3. Whether the CLI allowlist (`Read,Grep,Glob`) becomes a per-backend config or stays fixed.
4. How backend selection is exposed in Settings (the Models section + Developer stub already exist).
5. Pricing/cost telemetry surfacing for API backends (token usage events?).

**Verify**: questions documented; no code shipped that depends on the answers.

## Test plan

- If Step 3 ships: Plan 041's IPC characterization tests + `runner.test.ts` must remain green (the `claude` path is unchanged in behavior).
- The prototype (Step 4) gets its own scratch test proving event normalization; it is throwaway.

## Done criteria

ALL must hold for the SPIKE to be considered complete:

- [ ] `docs/specs/2026-06-25-multi-backend-agent-design.md` exists with: current-coupling inventory, the proposed `AgentBackend` interface, the API-adapter agent-loop outline, the keychain requirement, and the open-questions list.
- [ ] Either a behavior-preserving `AgentBackend` extraction is merged (Plan 041 tests + `runner.test.ts` green) OR the doc records why extraction was deferred.
- [ ] A throwaway prototype demonstrated a second backend driving the existing `AgentEvent` stream (documented; not merged).
- [ ] No production API SDK added to `dependencies`.
- [ ] No secrets stored in renderer localStorage (keychain requirement stated).
- [ ] `npm run typecheck` and `npm test` exit 0.
- [ ] `docs/plans/README.md` status row updated (mark DONE when the design lands; the build plan is a separate future plan).

## STOP conditions

Stop and report back (do not improvise) if:

- Extracting `AgentBackend` cleanly requires changing `GenerateRequest` or `AgentEvent` (wire-shape change is out of scope — report and stop).
- The API adapter's agent loop cannot reuse the existing `map.ts` event vocabulary without a new event type (report — that becomes a prerequisite design decision, not an implementation detail).
- Any path toward storing API keys in the renderer is suggested by the existing code — reject it; keychain is mandatory.
- `runner.test.ts` or Plan 041's tests are not present to guard a behavior-preserving extraction — do not extract without the net.

## Maintenance notes

- This spike's design doc is the input to a future build plan that implements the first API adapter. Keep the doc updated as the interface is refined.
- The `as Record<string, any>` in `map.ts:38` should be replaced with a typed narrowing of whichever envelope shape wins (claude stream-json or the API's native events) when the build plan lands.
- Backend selection will live in `useSettings` (renderer) but execution stays in main; preserve the vault boundary validation from Plan 042 for every backend's `contextDirs`/toolset.
- Plan 046's `before-quit` drain must work for API backends too (an in-flight HTTP stream needs cancellation) — the `AgentHandle.cancel` contract already covers this, but verify when the API adapter is built.
