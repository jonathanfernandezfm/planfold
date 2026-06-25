# Plan 044: Recover the UI when a generation fails to start (and stop leaking the IPC subscription)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat c7dd24c..HEAD -- src/renderer/src/App.tsx src/renderer/src/streaming/useGeneration.ts src/renderer/src/streaming/useGeneration.test.ts src/renderer/src/App.test.tsx`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: bug
- **Planned at**: commit `c7dd24c`, 2026-06-25

## Why this matters

Two related defects in the generation start path lock the UI up and leak
memory:

1. `App.tsx` sets `generatingPath` (and `useGeneration` sets `status` to
   `drafting`) BEFORE `await gen.start(...)`. If `startGeneration` rejects
   (IPC failure, backend down, bad model, the `claude` binary missing),
   nothing resets that state — the streaming view stays "Drafting…" forever
   and the rejection surfaces only as an unhandled promise rejection. Only a
   manual cancel click recovers.
2. `useGeneration.start` overwrites `unsubRef.current` without calling the
   previous disposer, so each start that isn't followed by a terminal event
   leaks one listener on the IPC channel; there is also no unmount cleanup,
   so an in-flight subscription is never released if the component unmounts.

## Current state

`src/renderer/src/App.tsx:126-143` — the revise/create branches set state before the await with no try/catch:

```ts
const submitComposer = async (config: ComposerConfig): Promise<void> => {
  const contextDirs = config.contextDirs.length ? config.contextDirs : vaultDir ? [vaultDir] : []
  setStreamModel(config.model)
  if (selectedPath) {
    setReviseFallback(raw)
    setGeneratingPath(selectedPath)          // <-- set before await
    await gen.start({                        // <-- no try/catch; rejects propagate
      task: config.task, mode: 'revise', currentPlan: raw,
      model: config.model, effort: config.effort, contextDirs
    })
  } else {
    const path = await window.planfold.createPlan(deriveTitle(config.task))
    await refresh()
    setSelectedPath(path)
    setReviseFallback('')
    setGeneratingPath(path)                  // <-- set before await
    await gen.start({ task: config.task, model: config.model, effort: config.effort, contextDirs })
  }
}
```

The same pattern recurs in `askAi` at `App.tsx:153-174` (`setGeneratingPath(selectedPath)` then `await gen.start(...)`).

`src/renderer/src/streaming/useGeneration.ts:44-58` — `start`:

```ts
const start = useCallback(
  async (req: GenerateRequest): Promise<void> => {
    setRaw('')
    setThinking('')
    setActivities([])
    setStatus('drafting')                    // <-- set before the await
    const currentRunId = await window.planfold.startGeneration(req)  // <-- can reject
    runIdRef.current = currentRunId
    unsubRef.current = window.planfold.onAgentEvent(({ runId, event }) => {
      if (runId !== currentRunId) return
      apply(event)
    })
  },
  [apply]
)
```

Note `unsubRef.current` is reassigned without invoking the prior value, and there is no `useEffect(() => () => unsubRef.current?.(), [])` unmount guard anywhere in the file.

`src/renderer/src/streaming/useGeneration.ts:23-26` — a `cleanup` helper exists:
```ts
const cleanup = useCallback((): void => {
  unsubRef.current?.()
  unsubRef.current = null
}, [])
```
but it is only invoked from `done`/`error`/`cancel`, never from `start` before re-subscribing, nor from an unmount effect.

`App.tsx:245` — `isStreaming = selectedPath === generatingPath`, so a stuck `generatingPath` keeps the streaming view mounted. `App.tsx:360` shows the Composer as busy while `generatingPath !== null`.

Conventions: errors elsewhere in this renderer are logged with `console.error('[planfold] …', err)` (see `App.tsx:93-94`); there is no global toast system yet, so surfacing is console + state reset only.

## Commands you will need

| Purpose   | Command                  | Expected on success |
|-----------|--------------------------|---------------------|
| Install   | `npm install`            | exit 0              |
| Typecheck | `npm run typecheck`      | exit 0              |
| Tests     | `npm test`               | all pass            |

## Scope

**In scope**:
- `src/renderer/src/streaming/useGeneration.ts` — `start` (error recovery + dispose previous subscription) and a new unmount effect.
- `src/renderer/src/streaming/useGeneration.test.ts` — new cases.
- `src/renderer/src/App.tsx` — wrap the three `await gen.start(...)` call sites (`submitComposer` revise + create branches, and `askAi`) so a rejection resets `generatingPath`/`reviseFallback`.

**Out of scope**:
- Do NOT add a toast/notification UI (log + state reset only).
- Do NOT change `cancel`, `apply`, or the event-mapping logic.
- Do NOT touch the main-process `startGeneration` handler (Plan 046 covers lifecycle).

## Git workflow

- Branch: `advisor/044-generation-start-recovery`
- Commit per logical unit. Conventional messages:
  `fix(streaming): reset state and dispose subscription when generation start fails`
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Make `useGeneration.start` self-cleaning and rejection-safe

In `src/renderer/src/streaming/useGeneration.ts`:

- Call `unsubRef.current?.()` before subscribing so re-starting never stacks listeners.
- Wrap the IPC call so that if `startGeneration` rejects, state is reset to `idle` and the rejection is re-thrown (so the caller can decide), OR — preferred for this codebase — wrap in try/catch and reset to `idle` on failure. Pick try/catch + reset, matching the "no unhandled rejection" goal:

```ts
const start = useCallback(
  async (req: GenerateRequest): Promise<void> => {
    cleanup()                                  // dispose any prior subscription first
    setRaw('')
    setThinking('')
    setActivities([])
    setStatus('drafting')
    let currentRunId: string
    try {
      currentRunId = await window.planfold.startGeneration(req)
    } catch (err) {
      setStatus('idle')
      // eslint-disable-next-line no-console
      console.error('[planfold] startGeneration failed', err)
      throw err                                // let the caller reset its own flags
    }
    runIdRef.current = currentRunId
    unsubRef.current = window.planfold.onAgentEvent(({ runId, event }) => {
      if (runId !== currentRunId) return
      apply(event)
    })
  },
  [apply, cleanup]
)
```

Add an unmount guard near the top of the hook (after the refs):

```ts
useEffect(() => () => {
  unsubRef.current?.()
  unsubRef.current = null
}, [])
```

(You will need to add `useEffect` to the React import at `useGeneration.ts:1`.)

**Verify**: `npm run typecheck` → exit 0. `npm test` → existing tests pass.

### Step 2: Wrap the three `gen.start` call sites in `App.tsx`

In `submitComposer` (revise branch, ~`App.tsx:128`) and create branch (~`App.tsx:142`), and in `askAi` (~`App.tsx:165`), wrap the pre-await state set + `await gen.start(...)` in try/catch so a rejection rolls back `generatingPath`/`reviseFallback`:

```ts
setReviseFallback(raw)
setGeneratingPath(selectedPath)
try {
  await gen.start({ /* …unchanged… */ })
} catch {
  setGeneratingPath(null)
  setReviseFallback('')
}
```

For the create branch, the rollback should also clear `generatingPath` (and leave `selectedPath` on the freshly-created empty plan, which is the least-surprising state). Keep the `setSelectedPath(path)` that already ran.

Do not change the request payloads or the order of the `setStreamModel`/`setGeneratingPath` calls.

**Verify**: `npm run typecheck` → exit 0. `npm test` → existing tests pass.

### Step 3: Tests for `useGeneration`

In `src/renderer/src/streaming/useGeneration.test.ts`, add:

- `start` rejects when `window.planfold.startGeneration` rejects, leaves `status === 'idle'` (assert via `result.current.status` after `await` rejects), and does NOT subscribe (`onAgentEvent` mock not called).
- Calling `start` twice in a row invokes the first subscription's disposer (assert the first `onAgentEvent` return value — a `vi.fn()` disposer — is called) — guards the re-subscribe leak.
- Unmounting the hook (via `@testing-library/react`'s `renderHook` + `unmount`) calls the active disposer.

Model the hook test setup on the existing tests in `useGeneration.test.ts` (they already stub `window.planfold`).

**Verify**: `npm test -- src/renderer/src/streaming/useGeneration.test.ts` → passes, including the 3 new cases.

### Step 4: Test for `App.tsx` start-failure recovery

In `App.test.tsx`, add a test where `startGeneration` rejects (e.g. `vi.fn().mockRejectedValue(new Error('boom'))`) and assert that after submitting, `generatingPath` is cleared (the Composer is no longer busy / the streaming view is not shown) — i.e. the UI is back to an editable state for the selected plan rather than stuck on "Drafting…".

**Verify**: `npm test -- src/renderer/src/App.test.tsx` → passes.

### Step 5: Full verification

**Verify**:
- `npm run typecheck` → exit 0.
- `npm test` → all pass.

## Test plan

- New `useGeneration` cases (Step 3): start-failure reset, re-subscribe disposes prior, unmount disposes active.
- New `App.test.tsx` case (Step 4): rejected start clears the busy/streaming state.
- Existing tests remain green.

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` exits 0 including the new cases.
- [ ] No `await gen.start(...)` in `App.tsx` is unwrapped by try/catch (`Select-String -Path src/renderer/src/App.tsx -Pattern 'await gen.start'` shows each is inside a try block).
- [ ] `useGeneration.ts` now imports `useEffect` and registers the unmount cleanup.
- [ ] `docs/plans/README.md` status row updated.

## STOP conditions

Stop and report back (do not improvise) if:

- The `useGeneration` hook or the three `gen.start` call sites do not match the "Current state" excerpts (drifted).
- The existing `useGeneration.test.ts` does not use `renderHook`/`@testing-library/react` (report the actual harness before adapting the new tests).
- Rolling back `selectedPath` in the create branch turns out to be required for a clean state (report — the plan deliberately leaves the freshly-created plan selected).

## Maintenance notes

- After this lands, `useGeneration` owns its subscription lifecycle (subscribe-on-start, dispose-on-restart/terminal/unmount). Any new caller of `gen.start` should still wrap the await in try/catch to reset its own busy flags — the hook re-throws on failure by design.
- If a global toast/error UI is added later, route the `console.error` lines added here into it.
- Plan 050 (perf) may restructure this hook; preserve the dispose-on-restart and unmount semantics.
