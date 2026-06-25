# Plan 050: Reduce streaming render cost (isolate the streaming subtree, memoize the rail, debounce writes)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat c7dd24c..HEAD -- src/renderer/src/App.tsx src/renderer/src/components/VaultTree.tsx src/renderer/src/components/PlanDocument.tsx src/renderer/src/streaming/useGeneration.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding. Several
> line numbers below come from a read-only audit and MUST be re-confirmed
> against the live code before editing (see Step 0).

## Status

- **Priority**: P3
- **Effort**: M
- **Risk**: MED
- **Depends on**: plans/043-done-save-cross-plan-fix.md and plans/044-generation-start-recovery.md (both touch the streaming/effect code; land those first to avoid rebase churn)
- **Category**: perf
- **Planned at**: commit `c7dd24c`, 2026-06-25

## Why this matters

Every streaming token calls `setRaw` on state that lives in `App`, which
re-renders the entire tree on every token — including the vault rail, which
rebuilds its folder tree and recurses per folder for counts, and the
plan-document subtree, which re-parses markdown. For a long generation this
means hundreds to thousands of full `App` + `VaultTree` + `PlanDocument`
reconciliations while the user is trying to read the live output. On top of
that, every plan mutation (checkbox toggle, fork select, prose commit)
triggers a blocking `writePlan` plus a full vault `listPlans`/`listFolders`
re-scan with no debounce. The product's core "live" moment is exactly when
the main thread is most contended. This plan isolates the streaming state,
memoizes the rail and its inputs, and coalesces disk writes/refreshes.

## Current state

> **Step 0 requirement**: the line numbers in this section come from the
> audit. Before relying on any of them, open each file and confirm. If a
> citation is off, edit against the real location, not the number here.

- `src/renderer/src/streaming/useGeneration.ts:30` — every `text` event calls `setRaw((r) => r + event.text)`. That `raw` is consumed by `App` (`App.tsx:57` `const gen = useGeneration()`) and rendered at `App.tsx:344-353` via `<StreamingPlanView raw={gen.raw} … />`.
- `src/renderer/src/App.tsx:247` — `entries.find((e) => e.path === selectedPath)` runs in the render body on every App render (no `useMemo`).
- `src/renderer/src/App.tsx:278-290` — every callback passed to `<VaultTree>` (`onSelect`, `onMove`, `onRename`, `onDelete`, `onSetStatus`, `onNewFolder`, `onRenameFolder`, `onDeleteFolder`) is a fresh closure each render, defeating any `React.memo` on the tree.
- `src/renderer/src/components/VaultTree.tsx` (audit lines ~106, ~80-84, ~88-90, ~326, ~330-331, ~383-386 — RE-CONFIRM) — `buildFolderTree(folders, entries)` runs in the render body (not memoized); `sortNodes` recursively sorts each level each call; `countEntries(node)` recurses the subtree per folder per render for the badge; all rows render as DOM with no virtualization.
- `src/renderer/src/App.tsx:116-121` — `onChange` does `setRaw`, `await writePlan`, `await refresh()` serially with no debounce.
- `src/renderer/src/App.tsx:60-64` — `refresh` issues `Promise.all([listPlans(), listFolders()])` — a full vault scan — on every mutation.
- `src/renderer/src/components/PlanDocument.tsx` (audit lines ~33-38, ~70 — RE-CONFIRM) — `selectFork`/`toggleTask`/`editProse` re-created per render; `onAsk` per block per render.
- `src/renderer/src/components/blocks/TaskList.tsx:26` (audit — RE-CONFIRM) — checkbox toggle immediately calls `onChange`.

Conventions: React 18.3 (so `useMemo`, `useCallback`, `React.memo`, `useDeferredValue` are all available). No state-management library; state is plain hooks. The UI kit uses `class-variance-authority`. There are existing tests (`App.test.tsx`, `VaultTree.test.tsx`, `PlanDocument.test.tsx`, `useGeneration.test.ts`) that MUST stay green — they assert behavior, and several mock `window.planfold`.

## Commands you will need

| Purpose   | Command             | Expected on success         |
| --------- | ------------------- | --------------------------- |
| Install   | `npm install`       | exit 0                      |
| Typecheck | `npm run typecheck` | exit 0                      |
| Tests     | `npm test`          | all pass                    |
| Lint      | `npm run lint`      | exit 0 (if Plan 049 landed) |

## Scope

**In scope**:

- `src/renderer/src/App.tsx` — memoize `selectedEntry`; stabilize `VaultTree` props via `useCallback`; debounce `onChange` writes and coalesce `refresh()`.
- `src/renderer/src/components/VaultTree.tsx` — memoize the tree + counts; wrap the component (or row components) in `React.memo`.
- `src/renderer/src/streaming/useGeneration.ts` — optionally split token state so `App` doesn't re-render per token (see Step 1; choose the lighter option).

**Out of scope**:

- Do NOT add a virtualization library (`@tanstack/react-virtual`, etc.) in this plan unless Step 3's measurement shows the rail is the bottleneck at realistic vault sizes — and even then prefer the memoization wins first. Note virtualization as a deferred option.
- Do NOT refactor `App.tsx` into multiple hooks beyond what these perf changes require (the larger god-component refactor is deferred — see index).
- Do NOT change the IPC contract or main process.
- Do NOT change `PlanDocument`'s editing semantics; only its re-render frequency.

## Git workflow

- Branch: `advisor/050-streaming-perf`
- Commit per logical unit. Conventional messages:
  - `perf(renderer): memoize vault tree and its props`
  - `perf(streaming): stop App re-rendering per token`
  - `perf(renderer): debounce plan writes and coalesce refresh`
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Stop `App` from re-rendering on every streaming token

Two options — pick the lighter one that keeps tests green:

**Option A (preferred, smallest diff): move the streaming render into a child that owns the token state.** Keep `useGeneration()` in `App` (so the done-save effect and `App` logic still work per Plans 043/044), but render `<StreamingPlanView raw={gen.raw} … />` inside a `React.memo`-wrapped child component that takes `gen.raw` as a prop. Because `gen.raw` lives in `App` state, `App` still re-renders per token — so this option alone is NOT sufficient. Use Option B.

**Option B (effective): coalesce token updates with `useDeferredValue` / batched state.** In `App`, when rendering the streaming view, wrap the consumed `gen.raw` so the heavy children (rail, header) render with the deferred value while the streaming text updates promptly:

```tsx
const deferredRaw = useDeferredValue(gen.raw)
// pass deferredRaw to StreamingPlanView? NO — streaming must show live text.
```

`useDeferredValue` defers the rail's work, not the streaming text. The correct minimal fix: ensure `<VaultTree>` and `<WorkspaceHeader>` do not depend on `gen.raw` at all (they don't), and make them skip re-render by memoizing their PROPS (Step 2). Combined with Step 2, the per-token cost collapses to just the `StreamingPlanView` subtree.

So: in this step, the only `App.tsx` change is to remove `gen.raw`-dependent work from the render body (there is none besides the streaming branch) and confirm via profiling that the rail no longer re-renders once Step 2 lands. If profiling (Step 5) still shows `App`-rooted re-renders dominating, THEN move `raw` state for the streaming view into a dedicated child component that subscribes to `useGeneration` itself (so `App` is no longer the subscriber). Treat that as the fallback; do the memoization first.

**Verify**: `npm run typecheck` → exit 0. `npm test` → all pass (no behavior change yet).

### Step 2: Memoize the vault tree and stabilize its props

In `App.tsx`:

- `const selectedEntry = useMemo(() => selectedPath ? entries.find((e) => e.path === selectedPath) ?? null : null, [entries, selectedPath])` (replaces the inline find at `App.tsx:247`).
- Wrap EVERY callback passed to `<VaultTree>` in `useCallback` with the correct dependency arrays (`onSelect` → `[ ]` if stable via refs, or list its deps; `onMove`/`onRename`/`onDelete`/`onSetStatus` depend on `refresh`/`selectedPath`/`generatingPath` — use refs where a closure would otherwise go stale; coordinate with Plan 043's `selectedPathRef`). If a callback needs fresh state, read it from a ref inside the callback so the callback identity stays stable.

In `VaultTree.tsx`:

- Memoize the tree: `const tree = useMemo(() => buildFolderTree(folders, entries), [folders, entries])`.
- Memoize per-folder counts (currently `countEntries(node)` recurses per folder per render — precompute a `Map<string, number>` in the same `useMemo`).
- Wrap the exported `VaultTree` in `React.memo` (or wrap the row components). Because Step 2 stabilized the props, `React.memo` will now skip re-renders when only `gen.raw` changed.

**Verify**: `npm run typecheck` → exit 0. `npm test -- src/renderer/src/components/VaultTree.test.tsx` → passes. Confirm (manual or via a test) that updating `gen.raw` does NOT re-render `VaultTree` — e.g. a render-count assertion with `react@18` testing utilities if already in use, else note in the PR.

### Step 3: Stabilize `PlanDocument` callbacks

In `PlanDocument.tsx` (RE-CONFIRM the live lines first): wrap `selectFork`, `toggleTask`, `editProse`, and the per-block `onAsk` in `useCallback` so block components can be memoized. If the block components (`TaskList`, `ProseEditable`, `ForkBlock`, `DiagramBlock`) are not yet `React.memo`-wrapped, wrap the ones that re-render on token updates. Do not change their behavior.

**Verify**: `npm run typecheck` → exit 0. `npm test -- src/renderer/src/components/PlanDocument.test.tsx src/renderer/src/components/blocks/` → passes.

### Step 4: Debounce plan writes and coalesce `refresh()`

In `App.tsx`:

- Keep the optimistic `setRaw(nextRaw)` immediate (UI stays responsive).
- Debounce the `writePlan(selectedPath, nextRaw)` call — e.g. a `useRef` timer of ~400ms that resets on each edit, firing once the user pauses. On unmount, flush the pending write.
- Replace the per-mutation `await refresh()` with a coalesced refresh: a debounced/single-shot `refresh()` that runs after a short idle window, OR have the main-process write handlers return the affected `VaultEntry` so the list can be patched locally without a full re-scan. The local-patch approach is larger; prefer the debounced refresh for this plan and note local-patching as a follow-up.
- For `onSetStatus` (`App.tsx:200-206`), keep the read-modify-write but debounced/coalesced onto the same refresh path; ensure the status read at `App.tsx:201` re-reads the LATEST `raw` (use a ref) to avoid clobbering concurrent edits.

**Verify**: `npm run typecheck` → exit 0. `npm test -- src/renderer/src/App.test.tsx` → passes (tests may need updated timing if they asserted immediate writes — adjust with `vi.useFakeTimers` as needed; do not weaken the assertions' intent).

### Step 5: Measure (the proof)

Without a profiler in CI, prove the win structurally:

- Add (temporarily or permanently) a render-count assertion in a streaming test: render `App`, drive N tokens through `onAgentEvent`, and assert `<VaultTree>` rendered exactly ONCE (not N+1 times). Use the existing test harness in `App.test.tsx`. If the project lacks a render-counter utility, count via a `vi.fn()` passed as a prop or via `React.memo` + spy.
- Document the before/after in the PR.

**Verify**: the render-count test passes; `VaultTree` does not re-render on token events.

### Step 6: Full verification

**Verify**:

- `npm run typecheck` → exit 0.
- `npm test` → all pass.
- `npm run lint` → exit 0 (if Plan 049 has landed; otherwise skip).

## Test plan

- New render-count assertion (Step 5): streaming N tokens re-renders `VaultTree` once.
- Existing `App.test.tsx`, `VaultTree.test.tsx`, `PlanDocument.test.tsx`, `useGeneration.test.ts` remain green; adapt timing assertions for debounced writes if needed.
- If debouncing changes observable behavior in an existing test, update the test to advance fake timers rather than weakening what it checks.

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` exits 0 including the new render-count assertion.
- [ ] `VaultTree` (and its row components) are `React.memo`-wrapped and their props from `App` are `useCallback`/`useMemo`-stable.
- [ ] `selectedEntry` and the folder tree + counts are memoized.
- [ ] `onChange` no longer writes to disk + full-refreshes on every keystroke; writes are debounced and refreshes are coalesced.
- [ ] The render-count assertion proves the rail is skipped during streaming.
- [ ] `docs/plans/README.md` status row updated.

## STOP conditions

Stop and report back (do not improvise) if:

- The line numbers cited from the audit are materially wrong AND the actual structure is different enough that the memoization approach doesn't apply cleanly (report the real shape; rescope).
- `useCallback`/refs introduce a stale-closure bug that the existing tests catch (do NOT silence the test — report and rework the dependency, coordinating with Plans 043/044 which also touched these closures).
- Debouncing writes causes a data-loss window the tests expose (e.g. unmount-before-flush) — add a flush-on-unmount effect; if that is insufficient, report and keep writes immediate for now (scope this plan back to just Steps 1–3).
- A virtualization library is genuinely required for realistic vault sizes (>500 plans) — report and split that into a separate follow-up plan; do not pull in a dependency here without sign-off.

## Maintenance notes

- The render-count test added in Step 5 is the regression guard for streaming perf; keep it green.
- The larger `App.tsx`/`VaultTree.tsx` god-component refactor (deferred — see index "Findings considered and rejected") should build on these memoization seams rather than undo them.
- If local-patching of `VaultEntry` (instead of full `refresh()`) is added later, the debounced refresh here is the seam to replace.
- `useDeferredValue` is available but was deliberately not the primary tool — it's an option if future profiling shows the rail still churns.
