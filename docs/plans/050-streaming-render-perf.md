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
>
> **Reconciled 2026-06-25 against HEAD `0078a14`** by the reviewer. All four
> in-scope files drifted materially since `c7dd24c` because plans 043/044/045
> and the 061–068 UI batch landed. The "Current state" excerpts and line
> numbers below were re-verified against `0078a14` and are accurate as of this
> commit; the reconciliation insights are folded into the steps (notably:
> `refresh` is already `useCallback`, `selectedEntry` sits between early
> returns so its `useMemo` must move above them, `StreamingPlanView` embeds
> `PlanDocument`, and `App.test.tsx` mocks `VaultTree`). Still re-confirm
> with the drift check; if a file moved again, re-read it before editing.

## Status

- **Priority**: P3
- **Effort**: M
- **Risk**: MED
- **Depends on**: plans 043 (DONE — PR #6) and 044 (DONE — PR #4) — both merged on `main`; ready.
- **Category**: perf
- **Planned at**: commit `c7dd24c`, 2026-06-25 (reconciled against `0078a14`, 2026-06-25)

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

> **Step 0 requirement**: the line numbers below were re-verified against HEAD
> `0078a14` by the reviewer. They reflect the code **after** plans 043/044/045
> and the 061–068 batch landed. Still open each file and confirm before editing
> — if a line moved, edit against the real location.

- `src/renderer/src/streaming/useGeneration.ts:38` — every `text` event runs `setRaw((r) => r + event.text)`. `raw` lives in the `useGeneration` hook; `App` consumes it via `const gen = useGeneration()` at `App.tsx:73` and passes `gen.raw` to `<StreamingPlanView raw={gen.raw} … />` at `App.tsx:404-413`. So **`App` re-renders on every token** (it reads `gen.raw`), and because every prop passed to `<VaultTree>` is a fresh closure, the rail re-renders too.
- `src/renderer/src/App.tsx:286` — `const selectedEntry = selectedPath ? (entries.find((e) => e.path === selectedPath) ?? null) : null` runs in the render body on every App render (no `useMemo`). ⚠ **It sits BETWEEN two early returns** (`if (!vaultDir) return …` at line 274 and `if (view === 'settings') return …` at line 288). Converting it to `useMemo` REQUIRES moving it above BOTH early returns — React hooks cannot be called conditionally/after an early return.
- `src/renderer/src/App.tsx:327-339` — every prop passed to `<VaultTree>` is a fresh closure each render: `onSelect={openPlan}`, `onMove`, `onRename`, `onDelete`, `onSetStatus`, `onNewFolder`, `onRenameFolder`, `onDeleteFolder`. The handlers are declared at `App.tsx:128-256` as plain `const fn = async …` (NOT `useCallback`). This defeats any `React.memo` on the tree.
- `src/renderer/src/components/VaultTree.tsx:123` — `const { roots, rootEntries } = buildFolderTree(folders, entries)` runs in the render body (not memoized). `buildFolderTree` (lines 60-91) internally calls `sortNodes` recursively each invocation.
- `src/renderer/src/components/VaultTree.tsx:350` — `{countEntries(node) || ''}` recurses the subtree per folder per render for the count badge (see `countEntries` at lines 93-95).
- `src/renderer/src/components/VaultTree.tsx:97` — `export function VaultTree(props: Props)` is NOT wrapped in `React.memo`. No virtualization (fine for this plan — see scope).
- `src/renderer/src/App.tsx:135-140` — `onChange` does `setRaw(nextRaw); await writePlan(selectedPath, nextRaw); await refresh()` serially with **no debounce** — every keystroke/prose-commit/task-toggle writes to disk and full-refreshes.
- `src/renderer/src/App.tsx:76-83` — `refresh` is `useCallback(async () => { Promise.all([listPlans(), listFolders()]) … }, [])` (already memoized by plan 043's work — good, build on it). It is still a **full vault scan** invoked on every mutation.
- `src/renderer/src/components/PlanDocument.tsx:30` — `const doc = useMemo(() => parsePlan(raw), [raw])` — `doc` IS already memoized (don't re-add). But `selectFork`/`toggleTask`/`editProse` (lines 33-38) and the per-block `onAsk` (lines 72-74) are re-created per render. Note `PlanDocument` is rendered in TWO places: directly from `App.tsx:415` (editable) when NOT streaming, AND inside `StreamingPlanView.tsx:30,33` (non-editable, `onChange={() => {}}`) WHILE streaming. So during streaming, `PlanDocument` re-parses `stable` every token and re-renders all blocks.
- `src/renderer/src/components/blocks/TaskList.tsx:26` — checkbox `onCheckedChange` immediately calls `onToggle → toggleTask → onChange`. None of the block components (`TaskList`, `ProseEditable`, `ForkBlock`, `DiagramBlock`) are `React.memo`-wrapped.

Conventions: React 18.3 (`useMemo`, `useCallback`, `React.memo`, `useDeferredValue` all available). No state-management library; state is plain hooks. The UI kit uses `class-variance-authority`. Existing tests (`App.test.tsx`, `VaultTree.test.tsx`, `PlanDocument.test.tsx`, `useGeneration.test.ts`, `src/renderer/src/components/blocks/*.test.tsx`) MUST stay green — several mock `window.planfold`. **Note**: `App.test.tsx` `vi.mock`s the entire `VaultTree` module (lines 8-33 of that test) with a stub — see Step 5 for why that matters.

## Commands you will need

| Purpose   | Command             | Expected on success         |
| --------- | ------------------- | --------------------------- |
| Install   | `npm install`       | exit 0                      |
| Typecheck | `npm run typecheck` | exit 0                      |
| Tests     | `npm test`          | all pass                    |
| Lint      | `npm run lint`      | exit 0 (Plan 049 landed)    |
| Format    | `npm run format`    | exit 0 (Prettier; Plan 049) |

## Scope

**In scope**:

- `src/renderer/src/App.tsx` — memoize `selectedEntry` (moved above the early returns); stabilize `VaultTree` props via `useCallback`; debounce `onChange`/`onSetStatus` writes and coalesce `refresh()`.
- `src/renderer/src/components/VaultTree.tsx` — memoize the tree + counts; wrap the exported component in `React.memo`.
- `src/renderer/src/components/PlanDocument.tsx` — `useCallback`-wrap `selectFork`/`toggleTask`/`editProse`/`onAsk`.
- `src/renderer/src/components/blocks/TaskList.tsx`, `ProseEditable.tsx`, `ForkBlock.tsx`, `DiagramBlock.tsx` — wrap each in `React.memo`.
- NEW `src/renderer/src/App.streaming-perf.test.tsx` — the render-count regression test (Step 5).
- `src/renderer/src/streaming/useGeneration.ts` — optional (see Step 1; only if profiling demands it).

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

- `const selectedEntry = useMemo(() => selectedPath ? (entries.find((e) => e.path === selectedPath) ?? null) : null, [entries, selectedPath])` (replaces the inline find at `App.tsx:286`). ⚠ **Rules of Hooks**: the current `selectedEntry` sits at line 286, *after* the `if (!vaultDir) return …` early return at line 274. A `useMemo` is a hook and CANNOT be called conditionally or after an early return. **Move the `useMemo` (and the `isStreaming`/`composerMode` derivations are fine where they are) ABOVE the `if (!vaultDir)` early return** — i.e. into the body with the other hooks (`useState`/`useRef`/`useEffect`/`useCallback`). Verify with `npm run typecheck` and `npm run lint` (the `react-hooks/rules-of-hooks` rule will catch a mistake).
- Wrap EVERY callback passed to `<VaultTree>` in `useCallback` with the correct dependency arrays. The handlers are declared at `App.tsx:128-256`: `openPlan` (→ deps `[]` reading nothing stale — it only calls setters + `readPlan`; safe), `onMove`/`onRename`/`onDelete` (depend on `refresh`, `selectedPath`, `generatingPath` — read fresh state via refs where a closure would otherwise go stale, OR list the state in deps and accept the identity change only when that state changes), `onSetStatus` (depends on `refresh`, `selectedPath`), `onNewFolder`/`onRenameFolder`/`onDeleteFolder` (depend on `refresh`). `refresh` is already `useCallback`-stable (App.tsx:76), so depending on it does NOT change identity. **Coordinate with Plan 043's `selectedPathRef`** (App.tsx:69-72): for handlers that need the current `selectedPath` but must stay identity-stable during streaming, read `selectedPathRef.current` inside the callback and keep deps `[]`. Existing tests (`App.test.tsx`) drive `onSelect`/move/rename/delete/status via the mocked tree — keep those behaviors intact.

In `VaultTree.tsx`:

- Memoize the tree + counts together: `const { tree, counts } = useMemo(() => { const { roots, rootEntries } = buildFolderTree(folders, entries); const counts = new Map<string, number>(); const walk = (n: FolderNode): number => { const total = n.entries.length + n.children.reduce((s, c) => s + walk(c), 0); counts.set(n.path, total); return total }; roots.forEach(walk); return { tree: { roots, rootEntries }, counts } }, [folders, entries])`. Replace the bare `buildFolderTree` call at line 123 and the `countEntries(node)` call at line 350 with a `counts.get(node.path) ?? 0` lookup.
- Wrap the exported `VaultTree` in `React.memo` (default shallow compare is sufficient once Step 2 stabilized the props). Because the props from `App` are now `useCallback`/`useMemo`-stable, `React.memo` will skip re-renders when only `gen.raw` changed.

**Verify**: `npm run typecheck` → exit 0. `npm run lint` → exit 0. `npm test -- src/renderer/src/components/VaultTree.test.tsx` → passes. Confirm (manual or via the Step 5 test) that updating `gen.raw` does NOT re-render `VaultTree`.

### Step 3: Stabilize `PlanDocument` callbacks and memoize blocks

`PlanDocument` (`src/renderer/src/components/PlanDocument.tsx`) is rendered in two places: editable from `App.tsx:415` (when not streaming) and non-editable from inside `StreamingPlanView.tsx:30,33` (while streaming, with `onChange={() => {}}`). So this step helps BOTH the edit path (toggling a checkbox today re-renders every block) AND the streaming path (every token re-renders all blocks of the stable prefix).

In `PlanDocument.tsx` (`doc` at line 30 is already `useMemo`'d — do NOT re-add):

- Wrap `selectFork` (line 33), `toggleTask` (line 35), `editProse` (line 37) in `useCallback` keyed on `[doc, onChange]`. Wrap the per-block `onAsk` builder (lines 72-74) so each block gets a stable callback (e.g. `useCallback((instruction: string) => onAskAi?.(instruction, serializeBlock(block)), [onAskAi, block])` inside the map — but since `block` changes per render, prefer computing `onAsk` once per block index via `useMemo` over the `doc.blocks` array, or accept it as a minor secondary win).
- Wrap the block components **`TaskList`**, **`ProseEditable`**, **`ForkBlock`**, **`DiagramBlock`** in `React.memo` (export `const TaskList = React.memo(function TaskList(…) { … })` etc.). Because their props become stable references (memoized callbacks above + primitive/string content props), `React.memo`'s shallow compare will skip re-rendering a block whose `markdown`/`items`/`options`/`source` are unchanged. During streaming, `stableAndPending` grows the stable prefix by appending completed blocks, so earlier blocks' string content is value-equal → skipped. Do not change their behavior.

**Verify**: `npm run typecheck` → exit 0. `npm run lint` → exit 0. `npm test -- src/renderer/src/components/PlanDocument.test.tsx src/renderer/src/components/blocks/` → passes.

### Step 4: Debounce plan writes and coalesce `refresh()`

In `App.tsx`:

- Keep the optimistic `setRaw(nextRaw)` immediate (UI stays responsive) in `onChange` (lines 135-140).
- Debounce the `writePlan(selectedPath, nextRaw)` call — a `useRef` timer (e.g. ~400ms) that resets on each edit and fires once the user pauses. **Flush the pending write on unmount** (`useEffect(() => () => { if (timerRef.current) { clearTimeout(timerRef.current); void writePlan(...) } }, …)`) so navigating away or closing the window does not lose the last edit. The STOP condition on data-loss applies here.
- Replace the per-mutation `await refresh()` with a coalesced refresh: a debounced/single-shot `refresh()` that runs after a short idle window (e.g. reuse the same ~400ms timer, or a separate one trailing the write). Local-patching the `VaultEntry` (having write handlers return the affected entry) is a larger change — prefer the debounced refresh for this plan and note local-patching as a follow-up.
- For `onSetStatus` (`App.tsx:238-244`): it already reads from **disk** (`await window.planfold.readPlan(path)`), not from the `raw` state, so the "re-read latest raw via ref" concern is already handled for the status-write path. Keep its read-modify-write, but route its `writePlan` + `refresh` onto the same debounced/coalesced path so a status change right after a prose edit doesn't double-scan. Ensure `setRaw(next)` at line 243 still updates the editor if the affected plan is the selected one.
- **Do not debounce** the generation done-save effect (`App.tsx:93-118`) — it is a terminal one-shot write and must stay immediate (plans 043/044 rely on this). Only `onChange`/`onSetStatus`-style user edits are debounced.

**Verify**: `npm run typecheck` → exit 0. `npm run lint` → exit 0. `npm test -- src/renderer/src/App.test.tsx` → passes. If existing tests assert immediate writes (they use real timers + `waitFor`), switch those assertions to `vi.useFakeTimers` + `advanceTimersByTime` and assert the debounced write fires — **do not weaken what the assertion checks**, only update its timing. The done-save test (`App.test.tsx:82-98`) must keep passing unchanged (done-save is NOT debounced).

### Step 5: Measure (the proof)

Without a profiler in CI, prove the win structurally with a render-count test.

⚠ **`App.test.tsx` `vi.mock`s the entire `VaultTree` module** (lines 8-33) with a stub. An assertion against that stub ("the mock rendered N times") proves nothing about the real component. So do ONE of:

- **(Preferred) Add a dedicated test file** `src/renderer/src/App.streaming-perf.test.tsx` that does NOT mock `VaultTree` (do not import the mock from `App.test.tsx`). Render `<App />`, drive N (e.g. 5) `text` events through the `onAgentEvent` emitter (mirror the harness in `App.test.tsx` lines 39-60 / 82-98), and assert that the real `VaultTree` re-renders only ONCE across those tokens. Count renders by wrapping `VaultTree`'s body in a `React.Profiler` (`<React.Profiler id="rail" onRender={(id, phase) => { count++ }}>`), or by replacing the export with `React.memo` + a `vi.spyOn` on a render — simplest is the Profiler, which counts commits without changing the component's API.
- (Alternative) Add the same Profiler-based assertion inside `App.test.tsx` but accept that it measures the mocked stub's commits (weaker — only proves `App`'s rail-subtree props are stable enough that even the stub doesn't commit, which is still meaningful but less direct).

Whichever you choose, the assertion must be **non-trivial**: streaming N tokens must result in the rail committing O(1) times (≤ a small constant like 2), NOT N+1. Assert the concrete count. Document before/after in the PR description.

**Verify**: `npm run typecheck` → exit 0. `npm run lint` → exit 0. `npm test` → the render-count test passes; the real `VaultTree` does not re-render on token events.

### Step 6: Full verification

**Verify**:

- `npm run typecheck` → exit 0.
- `npm run lint` → exit 0.
- `npm run format` → no changes (run `npm run format:check` if available, else `npm run format` and confirm git reports no diff).
- `npm test` → all pass, including the new `App.streaming-perf.test.tsx`.

## Test plan

- New render-count assertion (Step 5): streaming N tokens re-renders `VaultTree` once (a dedicated unmocked test file is preferred).
- Existing `App.test.tsx`, `VaultTree.test.tsx`, `PlanDocument.test.tsx`, `useGeneration.test.ts`, and `src/renderer/src/components/blocks/*.test.tsx` remain green; adapt timing assertions for debounced writes if needed.
- If debouncing changes observable behavior in an existing test, update the test to advance fake timers rather than weakening what it checks.

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0.
- [ ] `npm run lint` exits 0.
- [ ] `npm test` exits 0 including the new render-count assertion.
- [ ] `VaultTree` is `React.memo`-wrapped and its props from `App` are `useCallback`/`useMemo`-stable; the block components are `React.memo`-wrapped.
- [ ] `selectedEntry` and the folder tree + counts are memoized (and `selectedEntry`'s `useMemo` sits above the early returns — Rules of Hooks respected).
- [ ] `onChange`/`onSetStatus` no longer write to disk + full-refresh on every keystroke; writes are debounced with a flush-on-unmount, and refreshes are coalesced. The generation done-save effect is NOT debounced.
- [ ] The render-count assertion proves the rail is skipped during streaming.
- [ ] `docs/plans/README.md` status row updated (the reviewer maintains the index — executor may skip this).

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
