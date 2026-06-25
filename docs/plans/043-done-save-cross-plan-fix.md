# Plan 043: Stop the generation done-save from writing into the wrong plan

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat c7dd24c..HEAD -- src/renderer/src/App.tsx src/renderer/src/App.test.tsx`
> If either file changed since this plan was written, compare the "Current
> state" excerpts against the live code before proceeding.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: MED
- **Depends on**: none
- **Category**: bug
- **Planned at**: commit `c7dd24c`, 2026-06-25

## Why this matters

When a generation finishes, an effect in `App.tsx` persists the streamed
result to disk and then updates the editor's `raw` state. Because the effect
captures `selectedPath` in its closure and a `savingRef` gate prevents the
effect from re-firing, navigating to a different plan mid-generation causes
the finished output of plan A to be written into the editor for plan B. The
next user edit then calls `onChange(B)` → `writePlan(B, A's content)`: silent
cross-plan data corruption. This is the single highest-impact renderer bug.

## Current state

`src/renderer/src/App.tsx:74-99` — the done-save effect:

```ts
// persist a finished generation to its owning path
useEffect(() => {
  if (gen.status !== 'done' || !generatingPath || savingRef.current) return
  const target = generatingPath
  if (!gen.raw.trim()) {
    setGeneratingPath(null)
    setReviseFallback('')
    return
  }
  savingRef.current = true
  window.planfold
    .writePlan(target, gen.raw)
    .then(async () => {
      await refresh()
      if (selectedPath === target) setRaw(gen.raw)   // <-- captured selectedPath
      setGeneratingPath(null)
      setReviseFallback('')
      savingRef.current = false
    })
    .catch((err: unknown) => {
      console.error('[planfold] writePlan failed', err)
      setGeneratingPath(null)
      setReviseFallback('')
      savingRef.current = false
    })
}, [gen.status, gen.raw, generatingPath, selectedPath, refresh])
```

The bug trace:
1. User runs a revision on plan A: `selectedPath === A`, `generatingPath === A`.
2. Generation completes → effect fires, `target = A`, `savingRef.current = true`, `writePlan(A, gen.raw)` starts.
3. During the await, user opens plan B: `setSelectedPath(B)`, `setRaw(B's content)`. The effect re-runs (selectedPath changed) but bails at the `savingRef.current` guard — the in-flight closure keeps the OLD `selectedPath === A`.
4. `writePlan(A)` resolves. `if (selectedPath === target)` → `A === A` → true → `setRaw(A's content)`. But the LIVE selectedPath is now B, so the editor for B now shows A's content.
5. Next keystroke → `onChange(B, A's content)` → `writePlan(B, A's content)`. Plan B is clobbered.

Related: `App.tsx:109-113` (`openPlan`) deliberately allows navigation during a background run, and `App.test.tsx:104-115` has a "navigating during generation" test that only asserts cancel isn't called — it does NOT assert the save targets the right path. `syncPaths` (`App.tsx:176-179`) keeps `selectedPath`/`generatingPath` in sync across rename/move and interacts with this effect.

Conventions: the renderer keeps reactive state in `useState` and reads IPC via `window.planfold.*`. A `useRef` mirror of live state is already used for `savingRef`; the same pattern applies here.

## Commands you will need

| Purpose   | Command                  | Expected on success |
|-----------|--------------------------|---------------------|
| Install   | `npm install`            | exit 0              |
| Typecheck | `npm run typecheck`      | exit 0              |
| Tests     | `npm test`               | all pass            |

## Scope

**In scope**:
- `src/renderer/src/App.tsx` — the done-save effect only.
- `src/renderer/src/App.test.tsx` — strengthen the navigation-during-generation test and add a regression test.

**Out of scope**:
- Do NOT touch `useGeneration`, `openPlan`, `onChange`, `syncPaths`, or any other handler. The fix is localized to the effect.
- Do NOT add debouncing of writes (that is Plan 050).
- Do NOT refactor `App.tsx` into hooks.

## Git workflow

- Branch: `advisor/043-done-save-cross-plan-fix`
- Commit per step. Conventional message: `fix(renderer): stop done-save clobbering a navigated-to plan`.
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Keep a live mirror of `selectedPath` via a ref

Near the other refs (e.g. next to `savingRef` at `App.tsx:56`), add:

```ts
const selectedPathRef = useRef<string | null>(selectedPath)
useEffect(() => {
  selectedPathRef.current = selectedPath
}, [selectedPath])
```

This lets the async `.then` read the CURRENT selectedPath rather than the captured one.

**Verify**: `npm run typecheck` → exit 0. `npm test` → existing tests pass (no behavior change yet).

### Step 2: Read the live path inside the `.then` before `setRaw`

Change the success branch so the editor update only happens when the user is still on the generated plan:

```ts
.then(async () => {
  await refresh()
  if (selectedPathRef.current === target) setRaw(gen.raw)
  setGeneratingPath(null)
  setReviseFallback('')
  savingRef.current = false
})
```

`writePlan(target, ...)` still persists to the correct owning path (`target` is captured from `generatingPath`, unaffected by navigation) — that is correct and stays. Only the editor `setRaw` is gated on the live path.

**Verify**: `npm run typecheck` → exit 0. `npm test` → existing tests pass.

### Step 3: Add a regression test

In `App.test.tsx`, add a test that reproduces the bug:

1. Select plan A, start a revision (stub `startGeneration` to return a runId; stub `onAgentEvent` to capture the callback so the test can drive events — model on the existing generation tests in `App.test.tsx`).
2. While the run is in flight, call the plan-B open path (select plan B) — emulate the user clicking another plan.
3. Drive the captured `onAgentEvent` callback with a `{ runId, event: { type: 'text', text: '<A output>' } }` then `{ runId, event: { type: 'done', ok: true } }`.
4. Assert:
   - `writePlan` was called with plan A's path and A's content (the generation is saved to its owner).
   - The editor `raw` for plan B is NOT A's content (assert the rendered `PlanDocument`/`onChange` does not receive A's content for B). Concretely, assert the mock `writePlan` is never called with `(B, "<A output>")`.

Also strengthen the existing "navigating during generation" test at `App.test.tsx:104-115` to assert the save targets the originating path, not the navigated-to path.

**Verify**: `npm test -- src/renderer/src/App.test.tsx` → passes, including the new regression test. (Temporarily revert the Step 2 fix to confirm the new test FAILS without it — this proves it guards the regression. Then restore the fix.)

## Test plan

- New regression test in `src/renderer/src/App.test.tsx` per Step 3.
- Model the IPC stubs on the existing `window.planfold` mock already in `App.test.tsx`.
- Verify both: (a) the generation is persisted to the correct originating path; (b) plan B's content is not overwritten.

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` exits 0 with the new regression test.
- [ ] With the fix reverted, the new regression test fails (verified during development).
- [ ] No files outside `App.tsx`/`App.test.tsx` are modified.
- [ ] `docs/plans/README.md` status row updated.

## STOP conditions

Stop and report back (do not improvise) if:

- The done-save effect in `App.tsx` no longer matches the "Current state" excerpt (drifted).
- The existing `App.test.tsx` navigation-during-generation test does not exist or is structured very differently (report what you find before rewriting it).
- The fix appears to require also changing `syncPaths` or `openPlan` (those are out of scope — report instead).

## Maintenance notes

- This fix only guards the editor update; the disk write to `target` is intentionally always performed because the generation's owning path is fixed at start time.
- If a future change adds in-place re-rendering of the generating plan after navigation (e.g. a "return to generating plan" affordance), re-examine `selectedPathRef.current === target` gating.
- Plan 050 (renderer perf) may restructure streaming state; that refactor MUST preserve the live-path read pattern introduced here.
