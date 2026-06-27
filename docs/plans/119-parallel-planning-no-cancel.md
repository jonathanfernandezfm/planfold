---
status: done
---

# 119 — Parallel planning: starting plan B must not cancel plan A's generation

**Priority:** P2  
**Effort:** M–L  
**Depends on:** 108 (per-plan composer unblocking, shipped)  
**Planned at:** 4d6edbc  
**Executed at:** advisor/119-parallel-planning-no-cancel

---

## Problem

When a user starts generating plan B while plan A is still streaming, plan A's
generation was effectively cancelled at the renderer layer. No `cancelGeneration`
IPC call was made (so the main-process run for A kept going and wasted resources),
but A's IPC subscription was torn down. Events for A arrived at the preload bridge
with no listener and were silently dropped. A's completion never triggered the
done-save effect, leaving A with unsaved or partial content.

### Root cause

`useGeneration.ts` (single-slot hook) called `cleanup()` at the top of `start()`,
which called `unsubRef.current?.()` — disposing the previous `onAgentEvent`
subscription. The main process already supported concurrent runs (keyed by
`runId` in `runs: Map<string, AgentHandle>`), so the limitation was purely in the
renderer.

### Why plan 108 was not enough

Plan 108 unblocked the Composer UI so the user could submit plan B while A
streamed. But it left the underlying single-slot generation lifecycle intact. The
dropped-subscription edge case was explicitly noted as "documented-accepted, not
in scope" in 108's README entry.

---

## Solution

Replace the single-slot `useGeneration` approach with a **module-level
multi-run registry** (`generationStore.ts`) following the `useSyncExternalStore`
pattern used by `useSettings.ts`. Each plan path has its own `RunSlot`. Starting
plan B adds a new slot without disposing plan A's slot or IPC subscription.

### New module: `src/renderer/src/streaming/generationStore.ts`

A module-level store (`Map<path, RunSlot>`) with:

- **`startRun(path, req)`** — starts a new generation for the given path; does
  NOT cancel other paths. Installs one shared `onAgentEvent` subscription the
  first time (lazy). Routes events by `runId → path` via an internal Map.
  Fast-event safe: buffers events arriving before `startGeneration` resolves
  (same guarantee as the original `useGeneration`).
- **`cancelRun(path)`** — cancels only the run for that path.
- **`clearSlot(path)`** — removes a completed/handled slot.
- **`renameSlot(oldPath, newPath)`** — re-keys a slot when a plan is renamed/moved.
- **`subscribe / getSlots`** — `useSyncExternalStore`-compatible interface.
- **`_resetStore()`** — test-only reset.

### Changes to `App.tsx`

- Removed: `useGeneration` import; single `generatingPath` state; single
  `reviseFallback`, `genMode`, `streamModel` states; `pendingEditRef`,
  `savingRef`.
- Added: `useSyncExternalStore(generationStore.subscribe, generationStore.getSlots)`
  → `slots: Map<path, RunSlot>`; per-path `reviseFallbacks`, `genModes`,
  `streamModels` Maps; `pendingEditsRef: Map<path, PendingEdit>`;
  `savingPathsRef: Set<path>`; `slotsRef` (stable ref for callbacks).
- `startEdit` now takes `path` and `base` explicitly (was implicit via
  `selectedPath` / `raw`), so concurrent edits on different paths don't
  collide.
- Done-save effect iterates all slots: handles each `done` slot independently,
  preserving the plan-043 anti-corruption pattern (`selectedPathRef`) and the
  plan-100 edit fallback (per-path `pendingEditsRef`).
- Error effect clears each `error` slot independently.
- `stopGeneration(path)` cancels only the given path.
- `generatingPaths: ReadonlySet<string>` (all currently drafting paths) is
  memoized with reference stability (same Set reference when membership is
  unchanged) so the memoized `VaultTree` component does not re-render on every
  streaming token.
- `slotsRef` is a stable ref updated after every render so `onDelete` and other
  callbacks don't list `slots` as a dependency (avoids VaultTree re-renders).

### Changes to `VaultTree.tsx`

- Prop `generatingPath: string | null` → `generatingPaths: ReadonlySet<string>`.
- Row indicator uses `generatingPaths.has(e.path)` instead of `=== generatingPath`.
- Supports showing the working-star on multiple rows simultaneously.

### Invariants preserved

- **Plan-043 anti-corruption**: each run's done-save checks `selectedPathRef.current === slotPath` before calling `setRaw`, never writing plan A's content into plan B's view.
- **Plan-044 unmount safety**: the shared `onAgentEvent` subscription is torn down by `_resetStore()` in tests; in production it persists for the app lifetime (intentional — the store is module-level).
- **Plan-108 per-view composer blocking**: `isStreaming = currentSlot?.status === 'drafting'` is still per-path, so plan B's composer is never blocked by plan A's run.

---

## Drift check

```
git diff --stat 4d6edbc..HEAD -- \
  src/renderer/src/streaming/useGeneration.ts \
  src/renderer/src/App.tsx \
  src/renderer/src/components/VaultTree.tsx
```

The executor found no drift in the target files vs the planned-at SHA.

---

## Tests added / modified

### New: `src/renderer/src/streaming/generationStore.test.ts` (9 tests)

Covers: slot creation, event routing by runId, concurrent run independence
(starting B does not cancel A), per-path cancellation, `clearSlot`,
`renameSlot`, fast-event replay, and rejection handling.

### Modified: `src/renderer/src/App.test.tsx` (2 new tests)

- `starting generation of plan B does NOT cancel in-flight generation of plan A`
  — verifies `cancelGeneration` is never called with run-1's runId when plan B
  starts.
- `plan A completes and saves to plan A path even after plan B generation starts`
  — verifies `writePlan` is called with `/v/a.md` and the correct merged content
  after plan A's run completes, even though plan B has started on `/v/b.md`.

### Modified: `src/renderer/src/App.streaming-perf.test.tsx`

Added `_resetStore()` to `beforeEach` (required for module-level store isolation).
The rail render-cost test continues to pass (the stabilized `generatingPaths`
reference prevents extra VaultTree renders).

### Modified: `src/renderer/src/components/VaultTree.test.tsx`

Updated fixture from `generatingPath: null` → `generatingPaths: new Set()` and
the spinner test to use `new Set(['/v/loose.md'])`.

---

## Files changed

| File | Change |
|------|--------|
| `src/renderer/src/streaming/generationStore.ts` | **New** — multi-run store |
| `src/renderer/src/streaming/generationStore.test.ts` | **New** — store tests |
| `src/renderer/src/App.tsx` | Replaced `useGeneration` with `generationStore` |
| `src/renderer/src/components/VaultTree.tsx` | `generatingPath` → `generatingPaths` |
| `src/renderer/src/components/VaultTree.test.tsx` | Updated fixture |
| `src/renderer/src/App.test.tsx` | Added 2 parallel-gen tests + store reset |
| `src/renderer/src/App.streaming-perf.test.tsx` | Added store reset in `beforeEach` |
| `docs/plans/119-parallel-planning-no-cancel.md` | This plan doc |
| `docs/plans/README.md` | Added row 119 |

---

## Verification

All three pass against this branch:

```
pnpm typecheck  ✓
pnpm test       ✓  502/502 tests
pnpm build      ✓
```

---

## Maintenance notes

- `useGeneration.ts` is no longer imported by App.tsx but remains in the tree and
  its tests still pass. It is a self-contained, tested hook that could be reused
  elsewhere or removed in a future cleanup.
- The shared `onAgentEvent` subscription lives for the entire app lifetime. If the
  app ever supports multiple windows, `generationStore` would need to become
  per-window (today it is module-singleton, which is correct for Electron's
  single-window model).
- `pendingEditsRef` and `savingPathsRef` are still refs (not state) because they
  are write-through caches whose changes don't need to trigger rerenders.
