# Plan 104: Capture only the agent's final deliverable via a delivery fence

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md` — unless a reviewer dispatched you and told you
> they maintain the index.
>
> **Drift check (run first)**:
> `git diff --stat 1b22dc2..HEAD -- src/main/index.ts src/main/agent/runner.ts`
> (and confirm `src/main/agent/plan-extractor.ts` does not yet exist). If any
> in-scope file changed since this plan was written, compare the "Current
> state" excerpts against the live code before proceeding; on a mismatch,
> treat this as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: MED
- **Depends on**: none
- **Category**: bug (agent-output capture) / tech-debt
- **Planned at**: commit `1b22dc2`, 2026-06-26

## Why this matters

Planfold's agent backends (Claude CLI, Anthropic API, Codex CLI, Codex API) all
stream the assistant's **entire** text output as `text` → `AgentEvent`s. The
renderer (`useGeneration.ts:38`) concatenates **every** `text` event into `raw`,
and `App.tsx:207` saves `gen.raw` verbatim as the plan file. Today the contract
says "Output ONLY the plan document", but in a tool-using agent run the model
routinely emits narrative commentary between tool calls ("Let me explore the
DB…", "I'm navigating through the files…") **before** its final plan. All of
that chatter is `text`, so it lands in the saved plan and corrupts it.

The fix has two halves, matching how the user framed it:

1. **Tell the agent how to deliver its final answer** — a contract protocol:
   explore/commentary is normal scratch text, but the **final deliverable** must
   be wrapped once between two unique sentinel lines, as the agent's last output.
2. **Capture only the fenced deliverable** — a streaming classifier at the single
   IPC dispatch chokepoint reclassifies the text stream: text *before* the fence
   becomes `thinking` (rendered behind the existing "Thinking" collapsible in
   `InlineActivity.tsx`), text *inside* the fence becomes `text` (the captured
   plan), text *after* the fence is discarded.

"The result must be returned at the end of the process" is satisfied because the
fenced block is the agent's final message and is finalized when the run reaches
`done`. The plan still **streams live** while inside the fence (preserving the
streaming UX plans 093/100 deliberately built) — only the throwaway commentary
is hidden.

## Current state

### The `AgentEvent` vocabulary (shared contract)

`src/shared/agent.ts:9-14` — all four backends normalize to this:

```ts
export type AgentEvent =
  | { type: 'text'; text: string }       // → accumulated into raw (the saved plan)
  | { type: 'thinking'; text: string }   // → shown behind "Thinking" collapsible
  | { type: 'activity'; activity: Activity }
  | { type: 'done'; ok: boolean }
  | { type: 'error'; message: string }
```

The renderer routes these in `src/renderer/src/streaming/useGeneration.ts:36-50`:

```ts
if (event.type === 'text') setRaw((r) => r + event.text)          // ← the plan
else if (event.type === 'thinking') setThinking((t) => t + event.text)
else if (event.type === 'activity') setActivities((a) => [...a, event.activity])
else if (event.type === 'done') { setStatus('done'); cleanup() }
else if (event.type === 'error') { setStatus('error'); cleanup() }
```

So whatever crosses IPC as `text` **is** the saved plan. There is no per-event
"this is the final answer" signal.

### The single IPC dispatch chokepoint (where the classifier goes)

`src/main/index.ts:126-135` — **every** backend's events flow through this one
closure before crossing IPC to the renderer:

```ts
const backend = getBackend(req.backendId ?? DEFAULT_BACKEND_ID)
const runId = `run-${++runCounter}`
const handle = backend.start(req, (event) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(IPC.agentEvent, { runId, event })
  }
  if (event.type === 'done' || event.type === 'error') runs.delete(runId)
})
runs.set(runId, handle)
return runId
```

Wrapping the `onEvent` here reclassifies text for **all four backends
uniformly**, in one place, without touching any backend. (Each backend's own
unit tests bypass `index.ts` and drive `backend.start(req, fn)` directly, so
they are unaffected — see Test plan.)

### How each backend emits plan text (all become `text` events)

- Claude CLI — `src/main/agent/map.ts:42-44`: `text_delta` → `{type:'text'}`.
- Anthropic API — `src/main/agent/anthropic-api-backend.ts:83`: routes raw
  stream events through the same `mapClaudeEvent` → `text`.
- Codex API — `src/main/agent/codex-api-backend.ts:26-27,104-106`:
  `response.output_text.delta` → `{type:'text'}`.
- Codex CLI — `src/main/agent/map-codex.ts:41-43`: `item.completed` with
  `item.type==='agent_message'` → `{type:'text'}`.

Because the classifier operates on the `text` event stream (after these
mappers), it is backend-agnostic.

### The contracts (what we tell the agent)

`src/main/agent/runner.ts:28-43` — three mode contracts, each currently saying
"Output ONLY the plan document / edit blocks — no preamble":

```ts
export const CREATE_CONTRACT = `You are Planfold's planning agent. Produce an implementation/feature plan for a developer.
Output ONLY the plan document — no preamble, no sign-off, no surrounding code fence.
${FORMAT_SPEC}
You may use Read, Grep, and Glob to inspect the working directory for context. Do not edit files.`
// REVISE_CONTRACT and EDIT_CONTRACT follow the same shape (see runner.ts:33-43).
```

These forbid the very commentary the model emits anyway. This plan replaces the
"no preamble" instruction with an explicit **delivery protocol** that sanctions
commentary as scratch and requires the final deliverable to be fenced. There is
already a direct precedent for a contract-driven parseable protocol in this
codebase: `editProtocolSpec()` in `src/shared/plan-format/edits.ts:15-30`
(injected into `EDIT_CONTRACT` and parsed by `parseEdits`). Follow that pattern.

### Edit-mode interaction (must stay safe)

For `mode:'edit'`, `App.tsx:160` runs `resolveEdit(pe.base, gen.raw)` on the
captured text. `resolveEdit` already "Ignores any prose outside edit blocks"
(`edits.ts:32`), and on no/failed blocks it falls back to a full revise
(`App.tsx:178-184`). So for edit mode the fence wraps the **edit blocks**; if
the model emits blocks without the fence, the classifier's fallback (below)
hands the whole stream to `raw` and `resolveEdit` still picks the blocks out —
graceful degradation to today's behavior. **No `App.tsx` change is needed.**

## Commands you will need

Run from the repo root `E:\development\projects\planfold` with **pnpm**.

| Purpose   | Command                              | Expected on success          |
| --------- | ------------------------------------ | ---------------------------- |
| Install   | `pnpm install`                       | exit 0 (only if deps missing)|
| Typecheck | `pnpm typecheck`                     | exit 0, no errors            |
| Tests     | `pnpm test -- plan-extractor`        | new tests pass               |
| Tests all | `pnpm test`                          | all pass (currently 212+)    |
| Build     | `pnpm build`                         | exit 0, electron-vite ok     |
| Dev       | `pnpm dev`                           | app window opens             |

## Scope

**In scope** (the only files you should modify):

- `src/main/agent/plan-extractor.ts` — **create**. The streaming classifier +
  the `PLAN_FENCE` sentinel constants + `outputProtocolSpec()`.
- `src/main/agent/plan-extractor.test.ts` — **create**. Exhaustive reducer tests
  (the safety net for this plan — see Test plan).
- `src/main/index.ts` — wrap the per-run `onEvent` (lines 126-135) with the
  extractor.
- `src/main/agent/runner.ts` — inject `${outputProtocolSpec()}` into the three
  contracts and relax the "no preamble" wording (lines 28-43).

**Out of scope** (do NOT touch, even though they look related):

- `src/renderer/src/streaming/useGeneration.ts` — needs **no change**; it already
  routes `text`→raw and `thinking`→thinking. The reclassification happens before
  IPC, so the renderer sees correctly-classified events.
- `src/renderer/src/App.tsx` — no change. The done-save effect (`:200-207`) and
  the edit-mode `resolveEdit` (`:160`) consume `gen.raw` exactly as today.
- `src/renderer/src/components/InlineActivity.tsx` — no change; it already
  renders `thinking` behind the collapsible.
- The four backend files (`runner.ts` runAgent, `anthropic-api-backend.ts`,
  `codex-api-backend.ts`, `codex-cli-backend.ts`) and the mappers (`map.ts`,
  `map-codex.ts`) — **do not touch**. The classifier is layered above them at the
  `index.ts` chokepoint.
- `src/shared/agent.ts` — no `AgentEvent` change. The classifier only re-routes
  existing event types; no new event kind is introduced.
- A `write_plan` tool on the API backends (a tool-call delivery instead of a text
  fence) — deferred; see Maintenance notes.

## Git workflow

Per this repo's `CLAUDE.md` ("When executing plan, create a worktree and a
branch … Then create a PR"):

- Create a git worktree + branch: `advisor/104-final-answer-fence-capture`.
- Commit style is conventional (see `git log --oneline`). Suggested messages:
  - `feat(agent): add plan-extractor streaming classifier` (Step 1-2)
  - `feat(agent): capture only the fenced deliverable at the IPC seam` (Step 3)
  - `feat(agent): instruct the agent to fence its final deliverable` (Step 4)
- Push the branch and open a PR (this repo's default for plan execution).

## Steps

### Step 1: Create the classifier module `plan-extractor.ts`

**File:** `src/main/agent/plan-extractor.ts` (new).

This module owns the sentinel constants, the contract spec text, and a stateful
`createPlanExtractor()` factory. The algorithm is load-bearing, so implement it
exactly as below.

**Algorithm summary** (a streaming substring search with a held tail buffer, so
a sentinel split across two `text` chunks is never mis-classified):

- State `before`: scratch/commentary. Buffer it; emit nothing yet.
- On the **start** sentinel: flush the buffered commentary as one `thinking`
  event, switch to `inside`.
- State `inside`: the deliverable. Emit text as `text` (streams the plan live).
- On the **end** sentinel: switch to `after`.
- State `after`: discard everything (trailing text after the deliverable).
- **Fallback** (terminal event arrives while still `before` — the model never
  fenced): flush the whole buffer as one `text` event → identical to today's
  behavior, so a non-compliant run is not lost.
- **Fallback** (terminal arrives while `inside` — fence opened, never closed):
  flush the held tail as `text` → best-effort capture of an open fence.
- To handle a sentinel split across chunks: when no full sentinel is found in the
  working buffer, hold back the last `sentinel.length - 1` characters (the
  longest possible partial match) and only emit/accumulate the safe prefix.

Reference implementation — use this verbatim (it is tested by Step 2):

```ts
import type { AgentEvent } from '../../shared/agent'

/** Sentinel pair the agent wraps its final deliverable in. Exported so the
 *  contract spec (runner.ts) and the classifier can never drift apart. */
export const PLAN_FENCE = {
  start: '<<<PLANFOLD_PLAN>>>',
  end: '<<<END_PLANFOLD_PLAN>>>'
} as const

/** Spec injected into the agent system prompt. Mirrors editProtocolSpec() in
 *  src/shared/plan-format/edits.ts — prompt and parser share one source. */
export function outputProtocolSpec(): string {
  return [
    'OUTPUT DELIVERY — You may explore and think out loud first; that scratch text is shown to the user but is NOT saved into the plan.',
    'The FINAL deliverable must be emitted exactly once, as your last output, wrapped between these two sentinel lines (each on its own line):',
    PLAN_FENCE.start,
    '<the full deliverable — the plan document, or for edits your SEARCH/REPLACE blocks>',
    PLAN_FENCE.end,
    'Rules:',
    `1. Everything you write BEFORE ${PLAN_FENCE.start} is treated as scratch/thinking and is discarded from the saved plan.`,
    `2. Open ${PLAN_FENCE.start} on its own line only when you are ready to emit the deliverable. Emit the deliverable, then ${PLAN_FENCE.end} on its own line, then stop.`,
    `3. Never put either sentinel inside the deliverable. The text between the sentinels is captured verbatim.`,
    '4. Output nothing after the closing sentinel.'
  ].join('\n')
}

type State = 'before' | 'inside' | 'after'

export interface PlanExtractor {
  /** Feed an incoming AgentEvent; returns the events to forward to the renderer. */
  push(event: AgentEvent): AgentEvent[]
}

export function createPlanExtractor(): PlanExtractor {
  let state: State = 'before'
  let held = '' // unclassified tail that may begin a partial sentinel
  let beforeBuf = '' // commentary accumulated in 'before'

  const classifyText = (chunk: string): AgentEvent[] => {
    const out: AgentEvent[] = []
    let buf = held + chunk
    held = ''
    while (state !== 'after') {
      const sentinel = state === 'before' ? PLAN_FENCE.start : PLAN_FENCE.end
      const idx = buf.indexOf(sentinel)
      if (idx === -1) {
        const keep = sentinel.length - 1
        const safe = buf.length > keep ? buf.slice(0, buf.length - keep) : ''
        held = buf.length > keep ? buf.slice(buf.length - keep) : buf
        if (state === 'before') beforeBuf += safe
        else if (safe) out.push({ type: 'text', text: safe })
        return out
      }
      const segment = buf.slice(0, idx)
      buf = buf.slice(idx + sentinel.length)
      if (state === 'before') {
        beforeBuf += segment
        if (beforeBuf) out.push({ type: 'thinking', text: beforeBuf })
        beforeBuf = ''
        state = 'inside'
      } else {
        if (segment) out.push({ type: 'text', text: segment })
        state = 'after'
      }
    }
    held = '' // 'after': discard any remainder
    return out
  }

  const finish = (): AgentEvent[] => {
    const out: AgentEvent[] = []
    if (state === 'before') {
      beforeBuf += held
      held = ''
      if (beforeBuf.trim()) out.push({ type: 'text', text: beforeBuf })
      beforeBuf = ''
    } else if (state === 'inside') {
      if (held) out.push({ type: 'text', text: held })
      held = ''
    }
    state = 'after'
    return out
  }

  return {
    push(event) {
      if (event.type === 'text') return classifyText(event.text)
      if (event.type === 'done' || event.type === 'error') return [...finish(), event]
      return [event] // thinking / activity pass through unchanged
    }
  }
}
```

**Verify**: `pnpm typecheck` → exit 0, no errors.

### Step 2: Write exhaustive tests for the classifier

**File:** `src/main/agent/plan-extractor.test.ts` (new).

Use `vitest` (`describe`/`it`/`expect`), matching the style of
`src/main/agent/map.test.ts`. The classifier is a pure state machine — feed a
sequence of `push()` calls and assert the concatenated output events. Cover
**every** case below (each is a distinct `it`):

1. **No fence ever** → all text emitted as a single `text` at `done`.
   Push `text("Hello ")`, `text("world")`, `done`. Assert: the `text` output
   accumulated across pushes is empty until `done`, then exactly
   `[{type:'text',text:'Hello world'},{type:'done',ok:true}]`.
2. **Fenced plan** → commentary → `thinking`, inside → `text`.
   Push `text("Let me explore.\n")` (emits nothing), then
   `text("<<<PLANFOLD_PLAN>>>\n# Title\nbody\n<<<END_PLANFOLD_PLAN>>>")`, then
   `done`. Assert outputs are:
   `[{type:'thinking',text:'Let me explore.\n'}, {type:'text',text:'\n# Title\nbody\n'}, {type:'done',ok:true}]`.
3. **START sentinel split across two chunks** — push
   `text("<<<PLANFO")` then `text("LD_PLAN>>>\nplan")` then `done`. Assert the
   word `plan` is captured as `text` (not eaten), and no partial sentinel leaks
   into thinking/text. (This is the core regression guard — do not skip.)
4. **END sentinel split across two chunks** — symmetric: fence opens, then the
   closing sentinel is split, then trailing text. Assert the inside text is
   captured and the trailing-after text is discarded.
5. **Fence opened, never closed, then `done`** → inside text captured as `text`.
   Push `text("notes<<<PLANFOLD_PLAN>>>partial plan")`, `done`. Assert a
   `thinking` event for `notes` and a `text` event whose accumulated content is
   `partial plan` (the held tail is flushed by `finish`).
6. **Content after the END sentinel is discarded** — push
   `text("<<<PLANFOLD_PLAN>>>keep<<<END_PLANFOLD_PLAN>>>junk")`, `done`. Assert
   the only `text` is `keep` and `junk` never appears in any output event.
7. **Pass-through** — push a `{type:'thinking',text:'x'}` and an
   `{type:'activity',...}` event; assert each is returned unchanged
   (`[event]`). Push `{type:'error',message:'boom'}` with no prior text; assert
   output is `[{type:'error',message:'boom'}]` (no spurious text).
8. **Empty/whitespace-only `before` buffer on `done`** → emits **no** `text`
   event (the `.trim()` guard). Push `text("   ")`, `done`; assert output is
   just `[{type:'done',ok:true}]`.
9. **Edit-mode shape** — the deliverable inside the fence is SEARCH/REPLACE
   blocks. Push commentary + fence + `<<<<<<< SEARCH\nold\n=======\nnew\n>>>>>>> REPLACE` + close fence + `done`. Assert `raw` (concatenated `text`
   output) equals the edit-block text only, and the commentary is `thinking`.
   (Confirms edit mode is unaffected — `resolveEdit` will parse this cleanly.)
10. **Multiple fence opens** — if the model (wrongly) emits a second
    `<<<PLANFOLD_PLAN>>>` inside the deliverable, assert it is treated as
    literal text inside `raw` (the classifier only transitions `before→inside`
    once; a second start sentinel while `inside` is not special). Document this
    as accepted behavior.

Helper for tests: a small `run(events: AgentEvent[]): AgentEvent[]` that creates
a fresh extractor, pushes all, and concatenates outputs.

**Verify**: `pnpm test -- plan-extractor` → all new tests pass.

### Step 3: Wire the extractor into the IPC dispatch chokepoint

**File:** `src/main/index.ts`.

Add the import near the other `./agent` imports (line 24 region):

```ts
import { createPlanExtractor } from './agent/plan-extractor'
```

Change the `agent:start` handler body at lines 126-135 from:

```ts
    const backend = getBackend(req.backendId ?? DEFAULT_BACKEND_ID)
    const runId = `run-${++runCounter}`
    const handle = backend.start(req, (event) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(IPC.agentEvent, { runId, event })
      }
      if (event.type === 'done' || event.type === 'error') runs.delete(runId)
    })
```

to:

```ts
    const backend = getBackend(req.backendId ?? DEFAULT_BACKEND_ID)
    const runId = `run-${++runCounter}`
    const extractor = createPlanExtractor()
    const handle = backend.start(req, (event) => {
      for (const out of extractor.push(event)) {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send(IPC.agentEvent, { runId, event: out })
        }
      }
      if (event.type === 'done' || event.type === 'error') runs.delete(runId)
    })
```

Notes for the executor:

- A **fresh extractor is created per run** (inside the handler closure) —
  correct, because it holds per-run state.
- The terminal-event check still keys off the **original** `event.type`
  (`extractor.push` returns the `done`/`error` unchanged as the last forwarded
  event), so `runs.delete(runId)` still fires exactly once per run.
- `extractor.push(done)` / `push(error)` internally calls `finish()` first and
  returns `[...drained, terminalEvent]`, so any final buffered deliverable
  reaches the renderer **before** the terminal event. Do not reorder this.

**Verify**: `pnpm typecheck` → exit 0. `pnpm test` → all pass (no existing test
touches this handler's event stream; see Test plan).

### Step 4: Add the delivery protocol to the three contracts

**File:** `src/main/agent/runner.ts`, lines 28-43.

Add the import at the top (next to the `editProtocolSpec` import on line 7):

```ts
import { outputProtocolSpec } from './plan-extractor'
```

Rewrite the three contracts. Replace the "Output ONLY the plan document — no
preamble…" line with explicit permission to scratch + the delivery protocol.
Final shapes:

```ts
export const CREATE_CONTRACT = `You are Planfold's planning agent. Produce an implementation/feature plan for a developer.
You may explore and think out loud first; your scratch text is shown to the user but is NOT saved. Your final plan is captured via the delivery protocol below.
${outputProtocolSpec()}
${FORMAT_SPEC}
You may use Read, Grep, and Glob to inspect the working directory for context. Do not edit files.`

export const REVISE_CONTRACT = `You are Planfold's plan editor. You receive an instruction followed by the current plan.
You may explore and think out loud first; your scratch text is shown to the user but is NOT saved. Apply the instruction and deliver the FULL updated plan via the delivery protocol below, preserving parts not affected by the instruction.
${outputProtocolSpec()}
${FORMAT_SPEC}
You may use Read, Grep, and Glob for context. Do not edit files.`

export const EDIT_CONTRACT = `You are Planfold's plan editor. You receive an instruction, optional focus, and the full current plan for context.
You may explore and think out loud first; your scratch text is shown to the user but is NOT saved. Deliver your edit blocks via the delivery protocol below.
${outputProtocolSpec()}
${editProtocolSpec()}
${FORMAT_SPEC}
You may use Read, Grep, and Glob for context. Do not edit files.`
```

(Edit mode: the fenced "deliverable" is the SEARCH/REPLACE blocks. The
`editProtocolSpec()` stays, now inside the fence.)

Add a contract regression test to `src/main/agent/runner.test.ts` (create the
`describe` if not present) asserting each contract references both the start and
end sentinel, so the prompt and the parser cannot silently drift:

```ts
import { CREATE_CONTRACT, REVISE_CONTRACT, EDIT_CONTRACT } from './runner'
import { PLAN_FENCE } from './plan-extractor'

describe('agent contracts', () => {
  for (const [name, c] of [
    ['CREATE_CONTRACT', CREATE_CONTRACT],
    ['REVISE_CONTRACT', REVISE_CONTRACT],
    ['EDIT_CONTRACT', EDIT_CONTRACT]
  ] as const) {
    it(`${name} includes the delivery-fence protocol`, () => {
      expect(c).toContain(PLAN_FENCE.start)
      expect(c).toContain(PLAN_FENCE.end)
    })
  }
})
```

**Verify**: `pnpm test -- runner` → the new contract tests pass and existing
runner tests still pass.

### Step 5: Full verification + manual confirmation

**Verify**:

- `pnpm typecheck` → exit 0.
- `pnpm build` → exit 0.
- `pnpm test` → all pass, including the new `plan-extractor.test.ts` and the
  contract tests.

**Manual check** (`pnpm dev`): generate a plan against a real vault with the
Claude CLI backend and confirm:

1. While the agent explores (Read/Grep/Glob calls), the **Actions** list streams
   live and the status bar shows drafting; commentary like "Let me look at the
   schema…" does **not** appear in the plan area — it appears inside the
   "Thinking" collapsible once the fence opens.
2. The plan document **streams live** into the plan area once the agent opens the
   fence (the streaming UX is preserved).
3. On completion, the saved plan file contains **only** the fenced deliverable —
   no `<<<PLANFOLD_PLAN>>>` markers, no commentary, no "Here is the plan…".
4. Open the saved `.md` in the vault: it is clean.
5. Edit mode: select a section → Ask AI; confirm the edit applies and the plan
   area doesn't fill with commentary.

If the agent emits **no** fence (rare non-compliance), the run must still save
the full text as the plan (fallback) — i.e. no regression vs. today.

## Test plan

- **New unit tests** in `src/main/agent/plan-extractor.test.ts` covering the 10
  cases in Step 2 — the primary safety net. Pattern after
  `src/main/agent/map.test.ts` (plain `describe`/`it`/`expect`, no jsdom needed).
- **New contract tests** in `src/main/agent/runner.test.ts` (Step 4) — drift
  guard between the prompt text and the parser constants.
- **No renderer/backend test changes.** Existing tests are intentionally
  unaffected: backend unit tests (`anthropic-api-backend.test.ts`,
  `codex-api-backend.test.ts`, `codex-cli-backend.test.ts`, `runner.test.ts`'s
  mapper cases) drive `backend.start(req, fn)` / `mapClaudeEvent` **directly**,
  below the `index.ts` chokepoint where the extractor lives. The IPC
  characterization tests (`src/shared/ipc.test.ts`) assert channel/method
  structure only, not event payloads. `useGeneration.test.ts` mocks
  `onAgentEvent` at the renderer level. None of these see the extractor.
- Verification: `pnpm test` → all pass.

## Done criteria

ALL must hold:

- [ ] `src/main/agent/plan-extractor.ts` exists with `PLAN_FENCE`,
      `outputProtocolSpec()`, and `createPlanExtractor()`.
- [ ] `src/main/agent/plan-extractor.test.ts` exists and all 10 cases pass.
- [ ] `src/main/index.ts` wraps the per-run `onEvent` with a fresh
      `createPlanExtractor()`; terminal events still drain via `finish()` before
      the `done`/`error` is forwarded.
- [ ] `src/main/agent/runner.ts` — all three contracts contain
      `outputProtocolSpec()`; the contract drift tests pass.
- [ ] `pnpm typecheck` exits 0.
- [ ] `pnpm build` exits 0.
- [ ] `pnpm test` exits 0 (all pre-existing + new tests).
- [ ] Manual check (Step 5): commentary hidden behind "Thinking", only the fenced
      deliverable saved; streaming preserved; non-fencing run still saves full
      text.
- [ ] `git diff --name-only` shows **only** the four in-scope files (two new,
      two modified) — no renderer, backend, or shared-type changes.
- [ ] `docs/plans/README.md` status row for plan 104 updated to DONE (with PR #).

## STOP conditions

Stop and report back (do not improvise) if:

- The drift check shows `src/main/index.ts` or `src/main/agent/runner.ts` changed
  since `1b22dc2` and the "Current state" excerpts no longer match — in
  particular if the `agent:start` handler no longer has the single
  `backend.start(req, (event) => …)` closure (e.g. event dispatch was refactored
  into a separate module). The classifier must wrap the **one** place all
  backends' events cross; if there is now more than one, STOP and report.
- `src/main/agent/plan-extractor.ts` already exists (someone started this) —
  reconcile rather than overwrite.
- Any of the 10 classifier test cases cannot be made to pass with the reference
  algorithm — the algorithm in Step 1 is load-bearing; if a case contradicts it,
  do not silently "fix" the test, report the discrepancy.
- A backend unit test breaks after wiring — it should not (the extractor is not
  in their path); if one does, you likely edited a backend file by mistake. STOP.
- The manual check shows the saved plan still contains commentary **or** contains
  the literal `<<<PLANFOLD_PLAN>>>` markers — the classifier or contract is not
  wired; do not ship.

## Maintenance notes

For whoever owns this next:

- **The sentinel pair (`PLAN_FENCE`) is the contract between the prompt and the
  parser.** Never change one without the other; the Step 4 contract drift test
  guards the "both present" invariant but not exact spelling. If you rename the
  sentinels, update `outputProtocolSpec()`, the classifier, and the tests in one
  change.
- **Sentinels-in-content assumption**: like `<<<<<<< SEARCH` in the edit
  protocol, we assume the literal `<<<PLANFOLD_PLAN>>>` never legitimately
  appears inside a plan document. Vanishingly unlikely for plan prose; the
  contract forbids it. If a user ever needs to write about the fence itself,
  that's the day to switch to the tool-call delivery (below).
- **Any new backend** lands for free: as long as it emits plan text as `text`
  `AgentEvent`s, the classifier (at `index.ts`) reclassifies it automatically.
  No per-backend work.
- **Deferred alternative — tool-call delivery**: the API backends could expose a
  `deliver_plan(content)` tool and capture its argument as the plan, eliminating
  sentinels entirely. This was **not** chosen because the **Claude CLI** and
  **Codex CLI** backends can't easily register custom tools (they're constrained
  to `--allowedTools Read,Grep,Glob` / `codex exec`), so a text-level protocol
  is the only uniform cross-backend solution. Revisit if the CLI backends are
  dropped or gain tool support.
- **Reviewer should scrutinize**: (1) the split-sentinel test cases (Step 2 #3
  and #4) actually pass — they are the correctness core; (2) the `finish()`
  fallback emits `text` (not `thinking`) on a no-fence run, preserving the
  saved plan; (3) `extractor.push(done)` drains **before** forwarding `done`, so
  the renderer's done-save effect sees the full `raw`.
- **Interaction with plan 100 (targeted edits)**: orthogonal but friendly. 100
  made edit runs pass `raw=""` to `StreamingPlanView` and patch on completion;
  this plan keeps `raw` populated only with fenced edit blocks, so `resolveEdit`
  receives cleaner input. No coordination required.
