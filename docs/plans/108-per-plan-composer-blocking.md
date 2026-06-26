# Plan 108: Block the composer only for the plan currently being generated

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat e8da6b9..HEAD -- src/renderer/src/App.tsx src/renderer/src/App.test.tsx`
> If either in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: bug
- **Planned at**: commit `e8da6b9`, 2026-06-27
- **Source spec**: `docs/specs/2026-06-27-per-plan-composer-blocking-design.md` (status: approved)

## Why this matters

The composer is disabled globally whenever **any** plan is generating, because
its `busy` prop is wired to the global generation flag (`generatingPath !== null`).
If plan A is being drafted or revised, the user cannot type or submit anything —
not on an unrelated plan B, and not on the "new plan" screen — even though those
contexts have nothing to do with plan A's in-flight run. The fix scopes the
blocked state to the plan the user is actually looking at: the composer is busy
only when the **currently-viewed** plan is the one streaming. After this change,
viewing plan B (or the new-plan screen) while plan A generates leaves the
composer fully usable.

## Current state

Files involved:

- `src/renderer/src/App.tsx` — the root workspace component. Computes
  `generatingPath` (which plan, if any, has a live generation) and renders the
  `<Composer>` at the bottom of the workspace.
- `src/renderer/src/App.test.tsx` — the App-level integration test suite
  (jsdom + Testing Library), where the new regression test goes.

A per-view streaming flag is **already computed** in `App.tsx` (line 472) — this
plan just routes the composer's `busy` prop to it:

```tsx
// src/renderer/src/App.tsx:472
const isStreaming = selectedPath !== null && selectedPath === generatingPath
const composerMode: 'create' | 'revise' = selectedPath ? 'revise' : 'create'
```

`isStreaming` is true only when the plan on screen (`selectedPath`) is the one
generating (`generatingPath`). It is already used to gate the `<RunStatusBar>`
(line 636), so it is the right signal for the composer too.

The composer is currently wired to the **global** flag instead:

```tsx
// src/renderer/src/App.tsx:644 — the line to change
<Composer ref={composerRef} mode={composerMode} busy={generatingPath !== null} onSubmit={submitComposer} />
```

How `busy` is consumed (`src/renderer/src/components/Composer.tsx`): it disables
the textarea (`disabled={busy}`, line 78), blocks submit (`canSubmit = trimmed
!== '' && !busy`, line 54), dims the surface (`busy && 'opacity-75'`, line 70),
and changes the button label to `Working…` (line 63). So when `busy` is wrongly
`true` on plan B, the plan-B composer's textarea is disabled — that is the bug.

Behaviour table (from the approved spec):

| Situation | Before | After |
|---|---|---|
| Viewing plan A while plan A generates | blocked | blocked ✓ |
| Viewing plan B while plan A generates | blocked ✗ | unblocked ✓ |
| "New plan" screen while plan A generates | blocked ✗ | unblocked ✓ |

Conventions to match:

- Styling is Tailwind utilities in JSX; this plan changes **one prop value** and
  touches no CSS — nothing to migrate.
- Tests are co-located `*.test.tsx`, jsdom env, Testing Library + `userEvent`.
  Model the new test on the existing one at `App.test.tsx:187`
  ("navigating to another plan during generation does not cancel it…"), which
  already sets up exactly the plan-A-generating-while-on-plan-B scenario.

## Commands you will need

| Purpose   | Command                                  | Expected on success      |
|-----------|------------------------------------------|--------------------------|
| Typecheck | `pnpm typecheck`                         | exit 0, no errors        |
| Tests     | `pnpm test -- App`                       | all pass (incl. new one) |
| Full tests| `pnpm test`                              | all pass                 |

Run from the repo root `E:\development\projects\planfold`. This repo uses
**pnpm** (lockfile `pnpm-lock.yaml`).

## Scope

**In scope** (the only files you may modify):
- `src/renderer/src/App.tsx` — change the one `busy` prop value on line 644.
- `src/renderer/src/App.test.tsx` — add one regression test.
- `docs/plans/README.md` — add/update this plan's status row (see Done criteria).

**Out of scope** (do NOT touch, even though they look related):
- `src/renderer/src/components/Composer.tsx` — the `busy` prop contract is
  correct; the bug is the **value** passed in, not how the composer consumes it.
- The `submitComposer` / `gen.start` flow and the generation hook — the
  edge case where starting plan B while plan A is in-flight drops plan A's IPC
  subscription is **accepted, documented behaviour** (see Maintenance notes);
  do not attempt to add parallel background generation.
- Any change to `RunStatusBar` gating (line 636) — it already uses `isStreaming`
  correctly.

## Git workflow

- Branch: `advisor/108-per-plan-composer-blocking` (create a worktree under
  `.claude/worktrees/<branch>` per repo convention).
- Commit message style: conventional commits (e.g.
  `fix(composer): block composer only for the plan being generated`).
- Push the branch and open a PR with `gh` (the repo's standard for plan
  execution).

## Steps

### Step 1: Route the composer's `busy` prop to the per-view streaming flag

In `src/renderer/src/App.tsx`, change line 644 from the global flag to the
already-computed `isStreaming`:

```tsx
// Before
<Composer ref={composerRef} mode={composerMode} busy={generatingPath !== null} onSubmit={submitComposer} />

// After
<Composer ref={composerRef} mode={composerMode} busy={isStreaming} onSubmit={submitComposer} />
```

That is the entire production change — one prop value. `isStreaming` is already
in scope at this point in the component (defined line 472), so no new variable
or import is needed.

**Verify**: `pnpm typecheck` → exit 0, no errors.

### Step 2: Add a regression test for the unblocked-on-other-plan behaviour

In `src/renderer/src/App.test.tsx`, add a test that proves the composer is
**editable on plan B while plan A is generating**. Model it on the existing test
at line 187 ("navigating to another plan during generation does not cancel it").

The test should:

1. Render `<App />`, click "Plan A todo", and submit a revision so plan A starts
   generating (`startGeneration` called).
2. Navigate to plan B by clicking "Plan B todo" (wrap the click in `act`).
3. Assert the composer textarea is **not** disabled — i.e. the "Ask AI to change"
   textarea (plan B is selected, so the composer is in revise mode) is editable.

Target shape (adapt names to match the surrounding file):

```tsx
it('does not block the composer on another plan while one is generating', async () => {
  const api = installApi()
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Plan A todo' }))
  fireEvent.change(await screen.findByPlaceholderText(/Ask AI to change/), {
    target: { value: 'tweak' }
  })
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
  await waitFor(() => expect(api.startGeneration).toHaveBeenCalled())

  // Navigate to plan B while plan A is still generating.
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Plan B todo' }))
  })

  // Plan B's composer must be usable — not disabled by plan A's run.
  expect(screen.getByPlaceholderText(/Ask AI to change/)).not.toBeDisabled()
})
```

Note: with `selectedPath` now pointing at plan B, the composer placeholder is
the revise-mode text ("Ask AI to change this plan…"), per `Composer.tsx:62`.

**Verify (proves the test guards the fix)**: this test **fails** if you revert
Step 1 (textarea would be `disabled`) and **passes** with Step 1 applied. You do
not need to leave it reverted — just confirm the test passes with the fix in
place via the command below.

**Verify**: `pnpm test -- App` → all pass, including the new test.

## Test plan

- New test in `src/renderer/src/App.test.tsx`:
  - happy path / regression: composer textarea is **not disabled** when viewing
    plan B while plan A generates (the exact bug this plan fixes).
- Structural pattern to follow: the existing
  `'navigating to another plan during generation does not cancel it…'` test
  (`App.test.tsx:187`) — same setup (start gen on A, navigate to B), different
  assertion (composer editability instead of save target).
- The existing test at line 187 also continues to exercise the
  viewing-plan-A-while-A-generates path indirectly; no existing test asserts the
  composer is *blocked* on the generating plan, and you do not need to add one —
  the `RunStatusBar`/streaming-view tests already cover the on-screen-generating
  state.
- Verification: `pnpm test` → all pass (the suite was green at 212 tests on
  `main`; you add 1).

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `pnpm typecheck` exits 0
- [ ] `pnpm test -- App` exits 0; the new "does not block the composer on
      another plan" test exists and passes
- [ ] `pnpm test` exits 0 (full suite green)
- [ ] `src/renderer/src/App.tsx` line 644 reads `busy={isStreaming}` and the
      string `busy={generatingPath !== null}` no longer appears in that file
      (`grep -n "generatingPath !== null" src/renderer/src/App.tsx` returns no
      match)
- [ ] No files outside the in-scope list are modified (`git status`)
- [ ] `docs/plans/README.md` status row for plan 108 updated to DONE (with the
      PR number once opened)

## STOP conditions

Stop and report back (do not improvise) if:

- The drift check shows `App.tsx` changed and line 644 no longer contains
  `busy={generatingPath !== null}`, or `isStreaming` is no longer defined at
  line 472 — the codebase has drifted; do not guess the new wiring.
- `pnpm test` reveals an existing failing test on `main` before your change
  (you should not be debugging a pre-existing red suite under this plan).
- The new test passes **even after reverting Step 1** — that means the test
  isn't actually exercising the `busy` path; fix the test (it must fail without
  the production change) before proceeding.
- Making the test pass appears to require editing `Composer.tsx` or the
  generation flow — it should not; that signals an out-of-scope problem.

## Maintenance notes

For the human/agent who owns this code after the change lands:

- **Accepted edge case (do not "fix" without a product decision):** submitting a
  brand-new plan while plan A is still generating calls `gen.start()`, which
  drops the IPC subscription for plan A's run (`submitComposer` →
  `gen.start`, `App.tsx:318-343`). Plan A's backend process keeps running but
  its output is no longer listened to and won't be written to disk beyond the
  stub file already saved. This is intentional — parallel background generation
  is out of scope for this change and was explicitly deferred in the spec. If
  parallel runs are ever wanted, that's a generation-hook redesign, not a
  composer tweak.
- What a reviewer should scrutinize: that `busy={isStreaming}` (not
  `generatingPath !== null`), and that the new test actually fails without the
  one-line change (i.e. it guards the behaviour, not just the render).
- Interacts with: any future change to how `generatingPath` / `selectedPath` are
  set, and with `RunStatusBar`'s `isStreaming` gating (line 636) — both should
  keep using the same per-view signal so the run bar and composer-busy state
  stay consistent.
