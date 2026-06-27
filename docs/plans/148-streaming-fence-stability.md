# Plan 148: Streaming fence stability

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected result before moving to the next step. If anything in the "STOP conditions" section occurs, stop and report. When done, update the status row for this plan in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat e25bc94..HEAD -- src/renderer/src/streaming/stable-pending.ts src/renderer/src/streaming/stable-pending.test.ts src/renderer/src/components/StreamingPlanView.test.tsx`
> If the in-scope files changed since this plan was written, compare the "Current state" excerpts against the live code before proceeding; on a mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: bug
- **Planned at**: commit `e25bc94`, 2026-06-27

## Goal

Teach the renderer streaming splitter to recognize every current fenced Planfold block directive, so a newer half-written block stays in `pending` during live generation instead of leaking into `stable`.

## Current state

### File roles

| File | Role |
| --- | --- |
| `src/renderer/src/streaming/stable-pending.ts` | Streaming splitter that separates a finished prefix from the live tail. **Primary production file.** |
| `src/renderer/src/streaming/stable-pending.test.ts` | Unit tests for the splitter. **Add the regression first.** |
| `src/renderer/src/components/StreamingPlanView.test.tsx` | Renderer-level coverage for the streaming view. Only touch if a user-visible regression needs it. |
| `docs/plans/README.md` | Plan index/status table. Update this row to `IN PROGRESS` before implementation and `DONE` after verification. |

### Current behavior

`stableAndPending(raw)` only treats `:::fork` and `:::diagram` as fence starters. Any later unfinished `:::callout`, `:::ref`, `:::code`, `:::criteria`, `:::questions`, `:::decisions`, `:::timeline`, or `:::matrix` block is currently ignored by the splitter, which lets the partially streamed block remain in `stable`.

That is the bug this plan fixes.

## Scope

**In scope**

- `src/renderer/src/streaming/stable-pending.ts`
- `src/renderer/src/streaming/stable-pending.test.ts`
- `src/renderer/src/components/StreamingPlanView.test.tsx` only if the splitter change needs a renderer-level assertion
- `docs/plans/README.md`

**Out of scope**

- `src/shared/plan-format/types.ts`
- `src/shared/plan-format/parse.ts`
- Any plan-format parser changes
- Any unrelated streaming or view refactor

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Regression test | `pnpm vitest run src/renderer/src/streaming/stable-pending.test.ts` | Fails first, then passes |
| Renderer test | `pnpm vitest run src/renderer/src/streaming/stable-pending.test.ts src/renderer/src/components/StreamingPlanView.test.tsx` | Passes |
| Typecheck | `pnpm typecheck` | exit 0 |
| Diff hygiene | `git diff --check` | clean |

## Implementation outline

1. Add a failing test that streams a newer unfinished fenced block such as `:::matrix{q="Choice?"}` or `:::callout{kind=warning}` and asserts the whole block is returned in `pending`, with the stable prefix ending before the fence.
2. Update the splitter to recognize every currently supported fenced directive as an opening fence.
3. Re-run the focused test to confirm green, then run the renderer test, typecheck, and diff check.
4. Update `docs/plans/README.md` from `IN PROGRESS` to `DONE`.

## STOP conditions

- The current splitter behavior changes in a way that affects non-fenced prose splitting.
- The regression test cannot be made to fail before the implementation change.
- Any file outside the in-scope list needs editing to make the fix work.
- `StreamingPlanView` needs unrelated UI work instead of a splitter fix.
