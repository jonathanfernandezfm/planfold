# Plan 100: Surgical, targeted plan edits — stop regenerating the whole plan on every revision

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md` — unless a reviewer dispatched you and told you
> they maintain the index.
>
> **Drift check (run first)**:
> `git diff --stat ce5776a..HEAD -- src/shared/agent.ts src/shared/plan-format src/main/agent/runner.ts src/main/agent/anthropic-api-backend.ts src/main/agent/codex-cli-backend.ts src/renderer/src/App.tsx src/renderer/src/components/PlanDocument.tsx src/renderer/src/components/RunStatusBar.tsx`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: L
- **Risk**: MED
- **Depends on**: none (builds on shipped backends 080/082/023 and the 093 streaming UI; all DONE)
- **Category**: feature / perf
- **Planned at**: commit `ce5776a`, 2026-06-26

## Why this matters

Today **every** revision — a composer message, a per-section "Ask AI", or a
text-selection "Ask AI" — re-runs the full-document generator: it ships the
entire plan to the model and the model re-emits the **whole plan** from scratch
(`REVISE_CONTRACT`: _"output the FULL updated plan"_). That is slow, burns
tokens proportional to plan size on every tiny tweak, and risks the model
silently rewording untouched sections. It also forces the whole document to
disappear and re-stream in the UI.

This plan makes edits **surgical**: the model is still given the full plan as
context (so it understands the whole document, as required) but replies with
**only the changes** — anchored `SEARCH`/`REPLACE` blocks (Aider-style) that the
renderer splices into the existing markdown. A composer message edits in place
or appends; a selected section/snippet changes only itself. The full plan stays
on screen and is patched on completion. If a targeted edit can't be applied
cleanly (anchor not found), we **automatically fall back** to today's
full-regenerate path, so the user always gets their change. Worst case it
behaves exactly like today; best case it's far faster and leaves the rest of the
document byte-identical.

## Current state

### The single revise path everything funnels through

- `src/main/agent/runner.ts:44-49` — `buildPrompt` bundles instruction + the
  **entire** plan for revise:
  ```ts
  export function buildPrompt(req: GenerateRequest): string {
    if (req.mode === 'revise' && req.currentPlan) {
      return `${req.task}\n\n--- CURRENT PLAN (revise this; output the full updated plan) ---\n${req.currentPlan}`
    }
    return req.task
  }
  ```
- `src/main/agent/runner.ts:27-36` — the two system-prompt contracts:
  ```ts
  export const CREATE_CONTRACT = `You are Planfold's planning agent. ...`
  export const REVISE_CONTRACT = `You are Planfold's plan editor. You receive an instruction followed by the current plan.
  Apply the instruction and output the FULL updated plan, preserving parts not affected by the instruction.
  ...`
  ```
- **Three backends each pick a contract by `req.mode`** — all must learn the new
  `'edit'` mode:
  - `src/main/agent/runner.ts:80-81` (claude-cli):
    `req.mode === 'revise' ? REVISE_CONTRACT : CREATE_CONTRACT`
  - `src/main/agent/anthropic-api-backend.ts:56`:
    `const contract = req.mode === 'revise' ? REVISE_CONTRACT : CREATE_CONTRACT`
  - `src/main/agent/codex-cli-backend.ts:48`:
    `this.deps.contractContent ?? (req.mode === 'revise' ? REVISE_CONTRACT : CREATE_CONTRACT)`

### The request contract (shared)

- `src/shared/agent.ts:18-29`:
  ```ts
  export type GenerationMode = 'create' | 'revise'

  export interface GenerateRequest {
    task: string
    mode?: GenerationMode
    currentPlan?: string
    model?: string
    effort?: Effort
    contextDirs?: string[]
    /** Which agent backend to run. Defaults to 'claude-cli' when omitted. */
    backendId?: string
  }
  ```
  The renderer passes this object straight through IPC (`agent:start`) to the
  backend — **no IPC channel changes are needed**; new optional fields just flow
  through.

### The streaming hook accumulates text, App writes it on `done`

- `src/renderer/src/streaming/useGeneration.ts:36-50` — on each `text` event it
  appends to `raw`; on `done` it sets status `'done'`. It is generic and needs
  **no change**: for an edit run, `gen.raw` will simply contain the
  `SEARCH`/`REPLACE` text instead of a plan.
- `src/renderer/src/App.tsx:142-167` — the effect that, on `gen.status === 'done'`,
  writes `gen.raw` to the owning path. **This is where edit output must be
  intercepted, applied to the base plan, and either written or fallen back.**

### The three entry points (all already wired to `askAi` / `submitComposer`)

- **Composer message** — `src/renderer/src/App.tsx:199-241` `submitComposer`.
  When a plan is selected it calls `gen.start({ task, mode: 'revise', currentPlan: raw, ... })`.
- **Per-section "Ask AI"** — `src/renderer/src/components/PlanDocument.tsx:97-103`
  builds one callback per block that calls `onAskAi(instruction, serializeBlock(block))`.
- **Text-selection "Ask AI"** — `src/renderer/src/components/SelectionAsk.tsx:50`
  calls `onAsk(instruction, sel.text)`. `PlanDocument.tsx:159` wires
  `<SelectionAsk containerRef={docRef} onAsk={onAskAi} />`.
- Both converge on `src/renderer/src/App.tsx:249-278` `askAi(instruction, focus)`,
  which today wraps them with `buildScopedTask` (`App.tsx:50-59`) but **still
  sends the full plan and regenerates everything**:
  ```ts
  function buildScopedTask(instruction: string, focus: string): string {
    return [
      instruction, '',
      'Apply this change ONLY to the following excerpt from the plan. Leave the rest of the plan unchanged. Output the full updated plan.',
      '', '--- EXCERPT TO CHANGE ---', focus
    ].join('\n')
  }
  ```
  **Keep `buildScopedTask` — it becomes the fallback prompt.**

### Plan format round-trips on raw markdown

- `src/shared/plan-format/parse.ts` / `serialize.ts` round-trip
  markdown ↔ `PlanDoc` losslessly. **This plan does NOT touch the plan format,
  parser, serializer, or mutations** — `SEARCH`/`REPLACE` operates on the raw
  markdown string directly, then the existing `parsePlan` renders it. No block
  IDs or "section" concept is introduced.
- `src/renderer/src/components/StreamingPlanView.tsx:13` already shows the
  `fallback` plan when `raw.trim() === ''`. We exploit this: for edit runs App
  passes `raw=""` so the existing document stays visible while only activity
  streams.

### Conventions to match

- Tests are co-located `*.test.ts(x)`, Vitest. Pure-logic tests live next to
  source — model new shared tests after `src/shared/plan-format/mutations.test.ts`
  and `src/shared/plan-format/serialize.test.ts` (describe/it/expect, no mocks).
- Runner tests model after `src/main/agent/runner.test.ts` (fake child process /
  `deps.spawn`, `deps.contractContent`).
- Commit style: conventional prefixes (`feat:`, `test:`, …).
- Path aliases: renderer/shared use `@shared`; `src/main/**` imports shared via
  **relative** paths (e.g. `runner.ts` uses `../../shared/agent`).

## Commands you will need

| Purpose   | Command                                            | Expected on success     |
| --------- | -------------------------------------------------- | ----------------------- |
| Install   | `pnpm install`                                     | exit 0                  |
| Typecheck | `pnpm typecheck`                                   | exit 0, no errors       |
| Tests     | `pnpm test`                                         | all pass                |
| Test one  | `pnpm test -- edits`                                | new edits tests pass    |
| Build     | `pnpm build`                                        | exit 0                  |

Run from repo root `E:\development\projects\planfold`.

## Suggested executor toolkit

- Use `superpowers:test-driven-development` for Step 1 (the `edits.ts` module is
  pure logic with a precise contract — write the tests first).

## Scope

**In scope** (the only files you should modify or create):

- `src/shared/plan-format/edits.ts` (create) — parse/apply/resolve the edit protocol
- `src/shared/plan-format/edits.test.ts` (create) — unit tests
- `src/shared/plan-format/index.ts` — re-export the new module
- `src/shared/agent.ts` — extend `GenerationMode` + `GenerateRequest`
- `src/main/agent/runner.ts` — add `EDIT_CONTRACT`, extend `buildPrompt`, extend contract selection
- `src/main/agent/runner.test.ts` — tests for the edit branch
- `src/main/agent/anthropic-api-backend.ts` — extend contract selection (one line)
- `src/main/agent/codex-cli-backend.ts` — extend contract selection (one line)
- `src/renderer/src/App.tsx` — orchestrate edit runs + fallback + done-handling
- `src/renderer/src/components/PlanDocument.tsx` — thread an edit "scope" through `onAskAi`
- `src/renderer/src/components/RunStatusBar.tsx` — add the `'edit'` verb
- `src/renderer/src/App.test.tsx` — add the edit-flow / fallback regression test (follow existing mocking)

**Out of scope** (do NOT touch, even though they look related):

- `src/shared/plan-format/parse.ts`, `serialize.ts`, `mutations.ts`, `types.ts`
  — no format change; the protocol works on raw markdown.
- `src/shared/ipc.ts`, `src/preload/index.ts`, `src/main/index.ts` — the
  `agent:start` IPC passes `GenerateRequest` through generically; adding optional
  fields needs no channel change.
- `src/renderer/src/streaming/useGeneration.ts` — stays generic.
- `src/renderer/src/components/StreamingPlanView.tsx`, `SelectionAsk.tsx`,
  `AskAiPopover.tsx`, `Composer.tsx` — unchanged (App/PlanDocument adapt around them).
- The plan format spec text in `FORMAT_SPEC` (`runner.ts:11-25`) — unchanged.

## The edit protocol (read before coding)

The model replies with zero or more **edit blocks**, each delimited by exact
full-line markers (Aider-style — models are heavily trained on these):

```
<<<<<<< SEARCH
<verbatim text copied from the current plan>
=======
<the replacement text>
>>>>>>> REPLACE
```

Rules:

- **`SEARCH` is matched as an exact substring** of the current plan markdown and
  replaced by `REPLACE` (first occurrence only). The model is instructed to copy
  `SEARCH` **verbatim** and include enough surrounding text to be unique.
- **Append** = an edit block whose `SEARCH` section is **empty**. Its `REPLACE`
  text is appended to the end of the document (separated by a blank line).
- A block whose `SEARCH` is non-empty but **not found** in the plan is a
  **failure**.
- **Any failure (or zero blocks parsed) ⇒ discard all edits and fall back** to a
  full-regenerate revise run (the user's chosen failure behavior). All-or-nothing.

This protocol lives in `edits.ts` as the single source of truth for both the
prompt wording and the parser.

## Steps

### Step 1: Create the edit protocol module + tests (`src/shared/plan-format/edits.ts`)

Write `src/shared/plan-format/edits.ts` exporting:

```ts
export const EDIT_MARKERS = {
  head: '<<<<<<< SEARCH',
  divider: '=======',
  tail: '>>>>>>> REPLACE'
} as const

export interface EditOp {
  /** Verbatim text to find in the plan. Empty string ⇒ append `replace` to the end. */
  search: string
  /** Replacement (or, when `search` is empty, the text to append). */
  replace: string
}

/** Spec text injected into the agent system prompt so prompt + parser never drift. */
export function editProtocolSpec(): string { /* describe the protocol + rules above */ }

/** Parse model output into ops. Ignores any prose outside edit blocks. Tolerant of \r\n. */
export function parseEdits(text: string): EditOp[] { /* line state machine, see below */ }

/** Apply ops to `base`. First exact occurrence per op; empty search ⇒ append. */
export function applyEdits(
  base: string,
  ops: EditOp[]
): { result: string; failed: EditOp[] } { /* ... */ }

/** Convenience used by the renderer: parse + apply + all-or-nothing decision. */
export function resolveEdit(
  base: string,
  modelOutput: string
): { ok: true; result: string } | { ok: false } {
  const ops = parseEdits(modelOutput)
  if (ops.length === 0) return { ok: false }
  const { failed } = applyEdits(base, ops)
  if (failed.length > 0) return { ok: false }
  return { ok: true, result: applyEdits(base, ops).result }
}
```

Implementation notes (load-bearing):

- **`parseEdits`**: split on `/\r?\n/`. Walk a state machine: outside → on a line
  whose trimmed value `=== EDIT_MARKERS.head`, enter SEARCH-collecting; the first
  line whose trimmed value `=== EDIT_MARKERS.divider` switches to
  REPLACE-collecting; the first line `=== EDIT_MARKERS.tail` closes the block and
  pushes `{ search: searchLines.join('\n'), replace: replaceLines.join('\n') }`.
  Reset and continue scanning for more blocks. Ignore everything between/around
  blocks. If EOF reached mid-block, drop the incomplete block.
- **`applyEdits`**: start `result = base`. For each op in order:
  - If `op.search.trim() === ''` → append:
    `result = result.replace(/\s+$/, '') + '\n\n' + op.replace.trim() + '\n'`.
  - Else find `result.indexOf(op.search)`. If `>= 0`, replace that one
    occurrence: `result = result.slice(0, i) + op.replace + result.slice(i + op.search.length)`.
    If `< 0`, try a **CRLF-normalized retry once** (normalize both `result` and
    `op.search` to `\n` before `indexOf`; on a hit, splice into the normalized
    `result` and keep it normalized for subsequent ops). If still not found, push
    `op` to `failed` and leave `result` unchanged.
  - Return `{ result, failed }`.
- **`editProtocolSpec`** returns a string documenting the block grammar and the
  four rules above (verbatim SEARCH, uniqueness, append-via-empty-SEARCH,
  minimal edits) so `EDIT_CONTRACT` can interpolate it.

Write `src/shared/plan-format/edits.test.ts` (model after
`src/shared/plan-format/serialize.test.ts`) covering:

- single replace splices correctly, leaving the rest byte-identical;
- empty-`SEARCH` block appends to the end with a blank-line separator;
- multiple blocks apply in order;
- a `SEARCH` not present ⇒ that op in `failed`, `resolveEdit` returns `{ ok: false }`;
- zero blocks parsed (plain prose output) ⇒ `parseEdits` returns `[]` and
  `resolveEdit` returns `{ ok: false }`;
- CRLF (`\r\n`) plan text with an `\n` SEARCH still matches (normalized retry);
- prose surrounding the blocks is ignored by `parseEdits`.

**Verify**: `pnpm test -- edits` → all new tests pass. `pnpm typecheck` → exit 0.

### Step 2: Re-export from the plan-format barrel

In `src/shared/plan-format/index.ts` add:

```ts
export { parseEdits, applyEdits, resolveEdit, editProtocolSpec, EDIT_MARKERS } from './edits'
export type { EditOp } from './edits'
```

**Verify**: `pnpm typecheck` → exit 0.

### Step 3: Extend the shared request contract (`src/shared/agent.ts`)

Change `GenerationMode` and `GenerateRequest`:

```ts
export type GenerationMode = 'create' | 'revise' | 'edit'

export interface GenerateRequest {
  task: string
  mode?: GenerationMode
  currentPlan?: string
  /** For mode 'edit': what the user is focused on. Absent ⇒ whole-document edit. */
  editScope?: 'document' | 'section' | 'selection'
  /** For mode 'edit' with a section/selection scope: the focused excerpt, verbatim. */
  focus?: string
  model?: string
  effort?: Effort
  contextDirs?: string[]
  backendId?: string
}
```

**Verify**: `pnpm typecheck` → exit 0.

### Step 4: Add `EDIT_CONTRACT` + `buildPrompt` edit branch (`src/main/agent/runner.ts`)

After `REVISE_CONTRACT` (around line 36), add — importing the spec from the
shared module (relative path, matching the file's existing
`../../shared/agent` style):

```ts
import { editProtocolSpec } from '../../shared/plan-format/edits'

export const EDIT_CONTRACT = `You are Planfold's plan editor. You receive an instruction, optional focus, and the full current plan for context.
Reply with ONLY edit blocks that change the plan — never re-output the whole plan, never add preamble or a code fence.
${editProtocolSpec()}
${FORMAT_SPEC}
You may use Read, Grep, and Glob for context. Do not edit files.`
```

Extend `buildPrompt` to handle `'edit'` **before** the existing revise branch:

```ts
export function buildPrompt(req: GenerateRequest): string {
  if (req.mode === 'edit' && req.currentPlan) {
    const scope = req.focus
      ? `The user is focused on this ${req.editScope === 'selection' ? 'selected text' : 'section'}:\n--- FOCUS ---\n${req.focus}\n--- END FOCUS ---\nMake changes ONLY to this focused region (and immediately adjacent text it forces to change). Do not touch anything else.`
      : `Apply the instruction to the plan as a whole. If the user asks to ADD content, append it (empty SEARCH); if they ask to CHANGE something, edit only the specific text that must change.`
    return `${req.task}\n\n${scope}\n\n--- CURRENT PLAN (full document, for context — reply with edit blocks only) ---\n${req.currentPlan}`
  }
  if (req.mode === 'revise' && req.currentPlan) {
    return `${req.task}\n\n--- CURRENT PLAN (revise this; output the full updated plan) ---\n${req.currentPlan}`
  }
  return req.task
}
```

Extend the contract selection at `runner.ts:80-81`:

```ts
const contract =
  deps.contractContent ??
  (req.mode === 'edit' ? EDIT_CONTRACT : req.mode === 'revise' ? REVISE_CONTRACT : CREATE_CONTRACT)
```

**Verify**: `pnpm typecheck` → exit 0.

### Step 5: Teach the other two backends the `'edit'` mode

Update the contract selection identically in:

- `src/main/agent/anthropic-api-backend.ts:56`:
  ```ts
  const contract = req.mode === 'edit' ? EDIT_CONTRACT : req.mode === 'revise' ? REVISE_CONTRACT : CREATE_CONTRACT
  ```
  (add `EDIT_CONTRACT` to the existing `import { CREATE_CONTRACT, REVISE_CONTRACT, buildPrompt } from './runner'`.)
- `src/main/agent/codex-cli-backend.ts:48`:
  ```ts
  this.deps.contractContent ??
    (req.mode === 'edit' ? EDIT_CONTRACT : req.mode === 'revise' ? REVISE_CONTRACT : CREATE_CONTRACT)
  ```
  (add `EDIT_CONTRACT` to its import from `./runner` too.)

> If the drift check shows a **fourth** backend that selects a contract via
> `req.mode === 'revise' ? REVISE_CONTRACT : CREATE_CONTRACT` (e.g. a
> `codex-api-backend.ts` from plan 085), apply the same one-line change there.
> At plan time only these three sites exist (verified via grep).

**Verify**: `pnpm typecheck` → exit 0. `pnpm test` → still green.

### Step 6: Runner tests for the edit branch (`src/main/agent/runner.test.ts`)

Add tests (model after the existing `runAgent` test at lines 22-48):

- `buildPrompt({ task, mode: 'edit', currentPlan, focus, editScope: 'section' })`
  returns a string that **contains the full `currentPlan`**, the `focus` text,
  and the phrase `CURRENT PLAN`.
- `buildPrompt({ task, mode: 'edit', currentPlan })` (no focus) contains the
  "as a whole" / append guidance.
- A `runAgent` call with `mode: 'edit'` and no `deps.contractContent` selects
  `EDIT_CONTRACT`: assert the spawned args include `EDIT_CONTRACT` after
  `--append-system-prompt`. (Follow the existing arg-inspection test at
  `runner.test.ts:50-60`: `const [, args] = spawn.mock.calls[0]`, find the value
  after `'--append-system-prompt'`, assert it `=== EDIT_CONTRACT`.)

**Verify**: `pnpm test -- runner` → all pass.

### Step 7: Add the `'edit'` verb to `RunStatusBar`

In `src/renderer/src/components/RunStatusBar.tsx`, widen the `mode` type to
`'create' | 'revise' | 'edit'` (both in `label(...)` and the component props) and
map `'edit'`:

```ts
function label(status: GenStatus, mode: 'create' | 'revise' | 'edit'): string {
  if (status === 'error') return 'Generation failed'
  if (status === 'done')
    return mode === 'edit' ? 'Plan updated' : mode === 'revise' ? 'Plan revised' : 'Draft complete'
  return mode === 'edit' ? 'Editing plan' : mode === 'revise' ? 'Revising plan' : 'Drafting plan'
}
```

**Verify**: `pnpm typecheck` → exit 0.

### Step 8: Thread an edit "scope" through `onAskAi` (`src/renderer/src/components/PlanDocument.tsx`)

Change the prop type and call sites so App learns whether the ask came from a
**section** or a **selection**:

- Prop: `onAskAi?: (instruction: string, focus: string, scope: 'section' | 'selection') => void`
- Section callbacks (`PlanDocument.tsx:97-103`): call
  `onAskAi(instruction, serializeBlock(block), 'section')`.
- Selection wiring (`PlanDocument.tsx:159`): wrap so the selection scope is
  passed (do **not** edit `SelectionAsk.tsx`):
  ```tsx
  {onAskAi && (
    <SelectionAsk containerRef={docRef} onAsk={(i, f) => onAskAi(i, f, 'selection')} />
  )}
  ```

**Verify**: `pnpm typecheck` → exit 0.

### Step 9: Orchestrate edit runs in `App.tsx`

This is the core renderer change. Keep `buildScopedTask` (it is the fallback
prompt). Add a ref to remember an in-flight edit so the `done` effect can apply
or fall back:

```ts
import { resolveEdit } from '@shared/plan-format'
// ...
const [genMode, setGenMode] = useState<'create' | 'revise' | 'edit'>('create')
const pendingEditRef = useRef<{
  base: string
  instruction: string
  focus?: string
  scope: 'document' | 'section' | 'selection'
  model: string
  effort: Effort
  contextDirs: string[]
  backendId?: string
} | null>(null)
```

**(a) A single helper that starts an edit run** (used by both composer and asks):

```ts
const startEdit = async (
  instruction: string,
  scope: 'document' | 'section' | 'selection',
  focus: string | undefined,
  model: string,
  effort: Effort,
  contextDirs: string[]
): Promise<void> => {
  if (!selectedPath) return
  const base = raw
  pendingEditRef.current = {
    base, instruction, focus, scope, model, effort,
    contextDirs, backendId: settings.defaultBackendId
  }
  setStreamModel(model)
  setReviseFallback(base)
  setGeneratingPath(selectedPath)
  setLastGeneratedPath(selectedPath)
  setGenMode('edit')
  try {
    await gen.start({
      task: instruction,
      mode: 'edit',
      currentPlan: base,
      editScope: scope,
      focus,
      model, effort, contextDirs,
      backendId: settings.defaultBackendId
    })
  } catch {
    pendingEditRef.current = null
    setGeneratingPath(null)
    setReviseFallback('')
  }
}
```

**(b) Route the composer revise-path and `askAi` through `startEdit`:**

- In `submitComposer` (`App.tsx:202-220`), replace the `gen.start({ ..., mode: 'revise', ... })`
  call with:
  ```ts
  await startEdit(config.task, 'document', undefined, config.model, config.effort, contextDirs)
  ```
  (Keep the surrounding `setStreamModel`/state plumbing; `startEdit` sets the
  generating path itself, so remove the now-duplicated `setGeneratingPath`/
  `setReviseFallback`/`setGenMode` lines in that branch to avoid double-setting —
  `startEdit` owns them. Leave the `create` branch untouched.)
- Replace `askAi` (`App.tsx:249-278`) with the new signature and body:
  ```ts
  const askAi = async (
    instruction: string,
    focus: string,
    scope: 'section' | 'selection'
  ): Promise<void> => {
    if (!selectedPath || generatingPath !== null) return
    const trimmed = instruction.trim()
    if (!trimmed) return
    const contextDirs = settings.defaultContextDirs.length
      ? settings.defaultContextDirs
      : vaultDir ? [vaultDir] : []
    await startEdit(trimmed, scope, focus, settings.defaultModel, settings.defaultEffort, contextDirs)
  }
  ```

**(c) Intercept `done` for edit runs** — at the **top** of the existing effect
(`App.tsx:142-167`), before the current write logic:

```ts
useEffect(() => {
  if (gen.status !== 'done' || !generatingPath) return
  const pe = pendingEditRef.current
  if (pe) {
    pendingEditRef.current = null
    const outcome = resolveEdit(pe.base, gen.raw)
    if (outcome.ok) {
      // apply the surgical edit
      const target = generatingPath
      savingRef.current = true
      window.planfold.writePlan(target, outcome.result).then(async () => {
        await refresh()
        if (selectedPathRef.current === target) setRaw(outcome.result)
        setGeneratingPath(null); setReviseFallback(''); savingRef.current = false
      }).catch(() => { setGeneratingPath(null); setReviseFallback(''); savingRef.current = false })
    } else {
      // anchor miss / no edits → fall back to full regenerate (keeps generatingPath set)
      setGenMode('revise')
      const task = pe.focus ? buildScopedTask(pe.instruction, pe.focus) : pe.instruction
      void gen.start({
        task, mode: 'revise', currentPlan: pe.base,
        model: pe.model, effort: pe.effort, contextDirs: pe.contextDirs, backendId: pe.backendId
      }).catch(() => { setGeneratingPath(null); setReviseFallback('') })
    }
    return
  }
  // ... existing create/revise write logic unchanged ...
}, [gen.status, gen.raw, generatingPath, refresh, gen])
```

Notes for the executor:
- The fallback calls `gen.start` with `mode: 'revise'` (full regenerate) — that
  run has **no** `pendingEditRef`, so when it completes it takes the existing
  write path. **No infinite loop.**
- Add `gen` to the dependency array only if your lint config (plan 049) requires
  it; `gen.start` is stable from `useGeneration`. Prefer keeping the existing
  deps and referencing `gen.start` — match whatever the current effect does to
  avoid an `exhaustive-deps` regression (it currently lists
  `[gen.status, gen.raw, generatingPath, refresh]`). If lint complains, follow
  the pattern already used elsewhere in `App.tsx` rather than disabling the rule.

**(d) Keep the document visible during edit runs** — in the render
(`App.tsx:516-523`), suppress the raw edit-op stream so `StreamingPlanView`
shows the existing plan (`fallback`) plus activity:

```tsx
{isStreaming ? (
  <StreamingPlanView
    raw={genMode === 'edit' ? '' : gen.raw}
    fallback={reviseFallback}
    activities={gen.activities}
    thinking={gen.thinking}
    status={gen.status}
  />
) : /* ... */}
```

(`reviseFallback` is set to the base plan by `startEdit`, so the full document
renders while only the activity indicator animates.)

**Verify**: `pnpm typecheck` → exit 0. `pnpm build` → exit 0.

### Step 10: Renderer regression test (`src/renderer/src/App.test.tsx`)

Follow the existing mocking in `App.test.tsx` (how it stubs `window.planfold`
and drives `onAgentEvent`). Add at minimum the **fallback** regression plus the
**happy-path** edit:

- **Happy path**: open a plan, submit a composer message, feed a `text` event
  carrying one valid `SEARCH`/`REPLACE` block that matches the loaded plan, then
  a `done` event. Assert `window.planfold.writePlan` is called with the
  **spliced** result (the targeted change applied; the rest unchanged), and that
  it is called **once** (not re-emitting the whole plan).
- **Fallback**: same, but the `SEARCH` text does **not** exist in the plan.
  Assert a **second** `startGeneration` is invoked with `mode: 'revise'` and the
  original `currentPlan`.

If `App.test.tsx`'s harness makes driving two sequential runs awkward, you may
instead put the happy-path/fallback assertions as a focused unit test on
`resolveEdit` (already covered in Step 1) **and** a lighter App test that only
asserts `startGeneration` is called with `mode: 'edit'` on a composer submit and
`mode: 'edit'`/`editScope: 'section'` on a section ask. Do not skip the
`mode: 'edit'` assertion — it is the proof the new path is wired.

**Verify**: `pnpm test` → all pass (including the new App assertions).

## Test plan

- **New** `src/shared/plan-format/edits.test.ts` — the protocol unit tests listed
  in Step 1 (replace, append, multi-op, not-found→fallback, zero-ops, CRLF,
  surrounding-prose-ignored). Model after `serialize.test.ts`.
- **Extended** `src/main/agent/runner.test.ts` — `buildPrompt` edit branch
  includes full plan + focus; `runAgent` selects `EDIT_CONTRACT` for `mode: 'edit'`.
- **Extended** `src/renderer/src/App.test.tsx` — composer/section ask issue
  `mode: 'edit'`; valid edit splices + single `writePlan`; anchor miss falls back
  to `mode: 'revise'`.
- Verification: `pnpm test` → all pass, including the new tests.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `pnpm typecheck` exits 0
- [ ] `pnpm test` exits 0; new `edits` tests exist and pass; runner + App edit
      tests pass
- [ ] `pnpm build` exits 0
- [ ] `grep -rn "mode: 'edit'" src/renderer/src/App.tsx` returns at least the
      `startEdit` call site (the edit path is wired)
- [ ] `grep -rn "EDIT_CONTRACT" src/main/agent` returns matches in `runner.ts`,
      `anthropic-api-backend.ts`, and `codex-cli-backend.ts`
- [ ] A composer message that asks to *add* a sentence appends without rewriting
      untouched sections; a section/selection ask changes only that region
      (manual check via `pnpm dev` — see Maintenance notes for how to eyeball it)
- [ ] No files outside the in-scope list are modified (`git status`)
- [ ] `docs/plans/README.md` status row for 100 updated

## STOP conditions

Stop and report back (do not improvise) if:

- The drift check shows any in-scope file changed and its live code no longer
  matches the "Current state" excerpts (esp. `buildPrompt`, the three contract
  selections, or the `App.tsx:142-167` done effect).
- `useGeneration` no longer accumulates `text` into `raw` the same way (the edit
  path assumes `gen.raw` holds the full model output on `done`).
- You find a backend selecting a contract by `req.mode` that this plan didn't
  list and you're unsure whether to change it.
- A step's verification fails twice after a reasonable fix attempt.
- The fix appears to require touching an out-of-scope file (especially the plan
  format parser/serializer, or the IPC layer).
- You discover the assumption "**the model reliably emits the SEARCH/REPLACE
  markers**" is false during manual testing for the default backend — the
  fallback should still produce a correct plan; if it does *not*, stop and
  report (the contract prompt likely needs tuning, which is in-scope but worth
  flagging).

## Maintenance notes

For the human/agent who owns this after it lands:

- **Where prompt and parser must stay in sync**: `editProtocolSpec()` in
  `edits.ts` is the single source for the block grammar — `EDIT_CONTRACT`
  interpolates it and `parseEdits` implements it. If you change the markers,
  change `EDIT_MARKERS` and both follow.
- **Reviewer focus**: the `App.tsx` `done` effect (Step 9c). Verify (1) the
  fallback path never sets up another `pendingEditRef` (no loop), (2)
  `generatingPath` stays set across the fallback hand-off so the UI doesn't flash
  idle, and (3) `savingRef` is respected so a finished edit can't double-write.
- **Manual eyeball** (`pnpm dev`): create a plan, then (a) select a sentence →
  Ask AI "make this more concise" → only that sentence changes; (b) hover a
  section → Ask AI → only that section changes; (c) composer "add a risks
  section" → it appends; (d) composer "rename the title to X" → only the title
  line changes. For each, the rest of the document should remain byte-identical
  (the activity log shows the run; the doc no longer disappears and re-streams).
- **Known limitation**: `SEARCH` matching is first-occurrence exact substring
  (with a CRLF-normalized retry). If a plan legitimately contains a line equal to
  a marker (`<<<<<<< SEARCH` etc.) inside a code block, `parseEdits` could
  mis-parse — but the all-or-nothing fallback then regenerates the full plan, so
  the user still gets a correct result. A future hardening could length-prefix or
  fence the payload; not needed now.
- **Deferred out of this plan** (do not scope-creep): live in-place streaming of
  the changed section (we patch on completion instead); a structured/tool-call
  edit protocol on the API backends; stable block IDs in the plan format. Each is
  a separate plan if pursued.
- **Token win**: edit runs send the full plan as *context* but the model only
  *emits* the diff, so output tokens drop sharply on large plans. If you later
  add plan-size limits or context trimming, keep the full plan in the **edit**
  prompt — surgical accuracy depends on the model seeing the whole document.
```
