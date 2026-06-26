# Per-plan composer blocking

**Date:** 2026-06-27  
**Status:** approved

## Problem

The composer is blocked globally whenever any plan is generating (`busy={generatingPath !== null}`). If plan A is being created, the user cannot compose anything — even on an unrelated plan or the "new plan" screen.

## Goal

Link the composer's blocked state to the currently-viewed plan, not to the global generation state.

## Design

Single one-line change in `src/renderer/src/App.tsx` line 644:

```tsx
// Before
<Composer ref={composerRef} mode={composerMode} busy={generatingPath !== null} onSubmit={submitComposer} />

// After
<Composer ref={composerRef} mode={composerMode} busy={isStreaming} onSubmit={submitComposer} />
```

`isStreaming` is already computed on line 472:

```tsx
const isStreaming = selectedPath !== null && selectedPath === generatingPath
```

## Behaviour after the change

| Situation | Before | After |
|---|---|---|
| Viewing plan A while plan A generates | blocked | blocked ✓ |
| Viewing plan B while plan A generates | blocked ✗ | unblocked ✓ |
| "New plan" screen while plan A generates | blocked ✗ | unblocked ✓ |

## Edge case: starting plan B while plan A is generating

Submitting a new plan while plan A is in-flight calls `gen.start()`, which drops the IPC subscription for plan A's run. The backend process continues running but its output is no longer listened to and will not be written to disk beyond what was already saved (the stub file). This is accepted behaviour — parallel background generation is out of scope for this change.

## Files changed

- `src/renderer/src/App.tsx` — one word changed (`generatingPath !== null` → `isStreaming`)
