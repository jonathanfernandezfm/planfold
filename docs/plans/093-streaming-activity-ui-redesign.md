# 093 — Redesign the draft/activity UI: docked run-status bar, correct verb, no edit-mode layout shift, persistent activity log

**Planned at commit:** `d0a59c3`
**Status:** TODO
**Priority:** P2
**Effort:** M
**Depends on:** — (touches the not-yet-Tailwind-migrated streaming/activity surface; see README "Not covered by this batch")

---

## Drift check (run FIRST, before any edit)

```bash
git diff --stat d0a59c3..HEAD -- \
  src/renderer/src/components/DraftBar.tsx \
  src/renderer/src/components/StreamingPlanView.tsx \
  src/renderer/src/components/InlineActivity.tsx \
  src/renderer/src/components/blocks/Prose.tsx \
  src/renderer/src/components/blocks/ProseEditable.tsx \
  src/renderer/src/App.tsx \
  src/renderer/src/theme/global.css
```

If any of these files changed substantially since `d0a59c3`, re-read them and reconcile the
excerpts below against the live code before editing. The CSS line numbers especially will drift.
If `DraftBar.tsx` no longer exists or `StreamingPlanView` no longer renders `<DraftBar>` /
`<InlineActivity>`, **STOP and report** — the architecture this plan targets has already changed.

Verify the toolchain is green before starting:

```bash
pnpm typecheck && pnpm test
```

---

## Goal

Fix three coupled problems in the plan generation / editing surface, all of which live in the
same handful of files (`StreamingPlanView`, `DraftBar`, `InlineActivity`, `App.tsx`,
`global.css`):

1. **Wrong verb when revising.** Generating a *new* plan and *revising an existing* plan both
   set `status: 'drafting'`, and the bar hardcodes that to **"Drafting plan…"**. Revising an
   existing plan must say **"Revising plan…"**.

2. **Layout shift when the plan becomes editable.** During streaming the document renders
   **non-editable** (`<Prose>`, plain `.prose`) inside a `.streaming` container that has
   *different padding* from the saved `.doc` view, and the editable `.editable-inline` prose has a
   *different box* (negative margin + padding) than the non-editable `.prose`. The result: the
   text jumps both vertically (container) and horizontally (prose box) the instant the draft
   finishes and the editable view mounts. Make the two states pixel-identical.

3. **Two competing transient UIs.** Today `DraftBar` (sticky to the bottom of the *scroll area*)
   and `InlineActivity` (in the scroll flow, after the text) both live inside
   `StreamingPlanView` and both vanish the instant the draft completes. Redesign so:
   - The **run-status control** (verb + model + Stop) is a slim bar **docked above the composer**,
     outside the scroll area, **always visible while generating**.
   - The **activity log** (thinking + actions) stays **in the scroll flow, collapsed by default**
     (its current behavior), and **persists — collapsed — above the editable plan** after the
     draft completes, so the user can reopen and review what the agent did.

These three were chosen together because every one of them edits the same files; doing them as
one plan avoids three PRs colliding on `StreamingPlanView.tsx`, `App.tsx`, and `global.css`.

> Decisions locked with the maintainer (do not re-litigate):
> - Run-status control → **docked above the composer**, always visible while running.
> - Activity log → **in-flow, collapsed by default** (unchanged default).
> - After completion → activity log **stays collapsed above the plan** (reopenable).

---

## Current state (read these before editing)

### `src/renderer/src/components/DraftBar.tsx` (entire file)

```tsx
import { Button } from '@ui'
import type { GenStatus } from '../streaming/useGeneration'

const LABEL: Record<GenStatus, string> = {
  idle: 'Idle',
  drafting: 'Drafting plan…',
  done: 'Draft complete',
  error: 'Generation failed'
}

export function DraftBar({
  status,
  model,
  onCancel
}: {
  status: GenStatus
  model: string
  onCancel: () => void
}): JSX.Element {
  return (
    <div className="draftbar">
      <span className="g" />
      <span className="draft-label">{LABEL[status]}</span>
      <span className="modelchip">{model}</span>
      {status === 'drafting' && (
        <Button type="button" variant="danger" size="sm" className="btn stop" onClick={onCancel}>
          Stop
        </Button>
      )}
    </div>
  )
}
```

The `LABEL` map is the root of problem #1 — it has no notion of create vs revise. `.draftbar`
in `global.css` is `position: sticky; bottom: 0;` inside the scroll area (problem #3).

### `src/renderer/src/components/StreamingPlanView.tsx` (entire file)

```tsx
import type { Activity } from '@shared/agent'
import type { GenStatus } from '../streaming/useGeneration'
import { stableAndPending } from '../streaming/stable-pending'
import { PlanDocument } from './PlanDocument'
import { InlineActivity } from './InlineActivity'
import { DraftBar } from './DraftBar'

export function StreamingPlanView({
  raw, fallback, activities, thinking, status, model, onCancel
}: {
  raw: string; fallback?: string; activities: Activity[]; thinking: string
  status: GenStatus; model: string; onCancel: () => void
}): JSX.Element {
  const showFallback = raw.trim() === '' && (fallback ?? '').trim() !== ''
  const { stable, pending } = stableAndPending(raw)
  return (
    <div className="streaming">
      {showFallback ? (
        <PlanDocument raw={fallback as string} onChange={() => {}} editable={false} />
      ) : (
        <>
          <PlanDocument raw={stable} onChange={() => {}} editable={false} />
          {pending && (
            <pre className="typing-tail">
              {pending}
              <span className="cursor" />
            </pre>
          )}
        </>
      )}
      {status === 'drafting' && <InlineActivity activities={activities} thinking={thinking} />}
      <DraftBar status={status} model={model} onCancel={onCancel} />
    </div>
  )
}
```

Note `<PlanDocument>` renders its own `<article className="doc">`, so today the streamed text sits
inside **`.streaming` (padding `24px 28px 96px`) wrapping `.doc` (padding `46px 28px 120px`)** —
a `24 + 46 = 70px` top inset. After completion the view flips to a bare `.doc` (`46px` top inset).
That `24px` jump is half of problem #2.

### `src/renderer/src/components/InlineActivity.tsx`

Already collapsed-by-default (`useState(false)`), renders a single summary line that expands to
"Thinking" + "Actions". **It needs no behavioral change** — it is reused as-is. (Read the file to
confirm it still matches; it is the component rendered both during streaming and, after this plan,
above the finished plan.)

### `src/renderer/src/components/blocks/Prose.tsx` vs `ProseEditable.tsx`

Both render a `div className="prose"`; `ProseEditable` additionally sets `className="prose editable-inline"`,
`contentEditable`, and commits on blur. They are otherwise the same Markdown render. The visual
difference is entirely in CSS (`.editable-inline` adds `padding: 4px 12px; margin: 0 -12px`) — that
horizontal outdent + vertical pad is the other half of problem #2.

`PlanDocument` chooses between them on the `editable` prop (`PlanDocument.tsx:111-116`): streaming
passes `editable={false}` (→ `Prose`), the saved view defaults `editable` to `true` (→ `ProseEditable`).

### `src/renderer/src/App.tsx` — the relevant region

State and generation (abridged — read lines 60–270 and 374–523 in full):

```tsx
const [reviseFallback, setReviseFallback] = useState('')          // ~line 69
// ...
const submitComposer = async (config: ComposerConfig): Promise<void> => {  // ~line 195
  // ...
  if (selectedPath) {                       // ← REVISE branch
    setReviseFallback(raw)
    setGeneratingPath(selectedPath)
    await gen.start({ task, mode: 'revise', currentPlan: raw, ... })
  } else {                                  // ← CREATE branch
    const path = await window.planfold.createPlan(deriveTitle(config.task))
    // ...
    setGeneratingPath(path)
    await gen.start({ task, model, ... })   // no mode → create
  }
}
const askAi = async (instruction, focus) => {  // ~line 241 — also a REVISE (mode:'revise')
  // ...
  setReviseFallback(raw); setGeneratingPath(selectedPath)
  await gen.start({ task, mode: 'revise', currentPlan: raw, ... })
}
```

The done-save effect (`~line 138`) clears `generatingPath` to `null` when `gen.status === 'done'`,
which flips `isStreaming` false (`isStreaming = selectedPath !== null && selectedPath === generatingPath`,
`~line 374`) and unmounts `StreamingPlanView`. `gen.thinking` / `gen.activities` / `gen.status` remain
populated in `useGeneration` until the next `gen.start()` (it resets them at its top — confirmed in
`useGeneration.ts:55-58`). **This is what lets the activity log persist after `done`.**

Render region (`~line 505-522`):

```tsx
<div className="flex flex-1 flex-col items-center overflow-auto">
  {isStreaming ? (
    <StreamingPlanView raw={gen.raw} fallback={reviseFallback} activities={gen.activities}
      thinking={gen.thinking} status={gen.status} model={`${streamModel} · local`} onCancel={stopGeneration} />
  ) : selectedPath ? (
    <PlanDocument raw={raw} onChange={onChange} onAskAi={askAi} />
  ) : (
    <div className="m-auto text-sm text-ink-soft">Describe a task below to start a new plan.</div>
  )}
</div>
<Composer ref={composerRef} mode={composerMode} busy={generatingPath !== null} onSubmit={submitComposer} />
```

The `<Composer>` is `sticky bottom-0 w-full ... px-7` (Tailwind, see `Composer.tsx:65`). `px-7` = **28px**
horizontal — the docked run-status bar must align to this.

### `global.css` — the rules this plan edits (line numbers at `d0a59c3`, re-confirm via drift check)

```css
/* line 127 */ .doc { max-width: 720px; width: 100%; padding: 46px 28px 120px; }

/* line 790 */ .streaming { max-width: 720px; width: 100%; padding: 24px 28px 96px; }
/* line 795 */ .typing-tail { ... margin: 6px 0; }      /* sibling of .doc inside .streaming */

/* line 821 */ .draftbar { position: sticky; bottom: 0; display: flex; align-items: center;
                 gap: 12px; margin-top: 18px; padding: 9px 4px; border-top: 1px solid var(--line);
                 background: var(--paper); font-size: 12px; color: var(--ink-soft); }
/* line 834 */ .draftbar .g { width: 7px; height: 7px; border-radius: 50%; background: var(--doing); }
/* line 840 */ .draft-label { flex: 0 0 auto; }
/* line 843 */ .modelchip { margin-left: auto; font-family: var(--mono); ... }
/* line 853 */ .btn.stop { ... }

/* line 1016 */ /* inline editing: identical to .prose, only a faint hover + no focus outline */
/* line 1017 */ .editable-inline { border-radius: 8px; padding: 4px 12px; margin: 0 -12px;
                  transition: background 0.12s ease; }
/* line 1023 */ .editable-inline:hover { background: rgba(124, 140, 255, 0.05); }
/* line 1026 */ .editable-inline:focus, .editable-inline:focus-visible { outline: none; }

/* line 1165 */ .block-shell > .prose > :first-child { margin-top: 0; }
/* line 1168 */ .block-shell > .prose > :last-child  { margin-bottom: 0; }
```

Prose blocks in the document are **`.block-shell > .prose`** (both `Prose` and `ProseEditable` render
`className="prose"`; only the editable one adds `.editable-inline`). `CalloutBlock` renders
`.callout-body.prose` *nested inside `.callout`* — it is **not** a `.block-shell > .prose`, so a
`.block-shell > .prose` selector will not touch callouts (verified in `CalloutBlock.tsx:26`).

---

## Implementation steps

Do the phases in order. Each phase ends green (`pnpm typecheck && pnpm test`) and is independently
committable.

### Phase 1 — Layout-shift fix (problem #2) — do this first, it's pure CSS + smallest blast radius

The goal: streaming and saved views occupy an **identical box**, so finishing a draft causes zero
text movement.

**Step 1.1 — kill the container double-padding.** In `global.css`, change `.streaming` so it no longer
adds its own padding around the inner `.doc`. The inner `.doc` already supplies the document padding;
`.streaming` should only center and constrain width:

```css
.streaming {
  max-width: 720px;
  width: 100%;
}
```

(Removed `padding: 24px 28px 96px`.) Now the streamed text's top inset is the inner `.doc`'s `46px`,
identical to the saved view.

**Step 1.2 — re-inset the streaming-only siblings.** The `.typing-tail` (and, after Phase 3, the
in-flow activity log) are siblings of `.doc` inside `.streaming`; with `.streaming` padding gone they
lose their horizontal inset. Give them the document's horizontal inset directly. Update `.typing-tail`:

```css
.typing-tail {
  font-family: var(--mono);
  font-size: 13px;
  color: var(--ia-text);
  white-space: pre-wrap;
  background: var(--typing-bg);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 12px 14px;
  margin: 6px 28px;   /* was: 6px 0 — now matches .doc's 28px horizontal inset */
}
```

> The pre-existing `.doc { padding-bottom: 120px }` means there is a tall gap between the last stable
> block and the typing tail during streaming. That gap exists **today** and is out of scope — do not
> try to collapse it here. If the maintainer dislikes it, it's a separate follow-up (give
> `StreamingPlanView` a `streaming` variant of `PlanDocument` with reduced bottom padding). Note it in
> the PR description; do not scope-creep.

**Step 1.3 — make the prose box identical whether editable or not.** Move the box metrics
(`padding` + negative `margin`) off `.editable-inline` and onto **both** prose variants via the
`.block-shell > .prose` selector, leaving `.editable-inline` to add *only* the hover affordance and
focus reset. Replace the `.editable-inline` rules (lines ~1016-1029) with:

```css
/* the document prose box is identical whether viewing or editing, so toggling
   contentEditable never shifts the text */
.block-shell > .prose {
  border-radius: 8px;
  padding: 4px 12px;
  margin: 0 -12px;
}
/* inline editing adds only a faint hover + no focus outline; the box is shared above */
.editable-inline {
  transition: background 0.12s ease;
}
.editable-inline:hover {
  background: rgba(124, 140, 255, 0.05);
}
.editable-inline:focus,
.editable-inline:focus-visible {
  outline: none;
}
```

**Verify Phase 1 by eye** (`pnpm dev`): generate or revise a plan; when it completes and becomes
editable, the heading and paragraphs must **not** jump vertically or horizontally. Confirm callouts
are unaffected (they use `.callout-body.prose`, not `.block-shell > .prose`). Then:

```bash
pnpm typecheck && pnpm test && pnpm build
```

### Phase 2 — Docked run-status bar with correct verb (problems #1 + #3a)

**Step 2.1 — create `src/renderer/src/components/RunStatusBar.tsx`** (replaces `DraftBar`). It takes the
generation `mode` so it can pick the verb, and is styled as a docked bar (no `position: sticky`):

```tsx
import { Button } from '@ui'
import type { GenStatus } from '../streaming/useGeneration'

function label(status: GenStatus, mode: 'create' | 'revise'): string {
  if (status === 'error') return 'Generation failed'
  if (status === 'done') return mode === 'revise' ? 'Plan revised' : 'Draft complete'
  // 'drafting' (and the brief 'idle' edge) share the active verb
  return mode === 'revise' ? 'Revising plan…' : 'Drafting plan…'
}

export function RunStatusBar({
  status,
  mode,
  model,
  onCancel
}: {
  status: GenStatus
  mode: 'create' | 'revise'
  model: string
  onCancel: () => void
}): JSX.Element {
  return (
    <div className="runbar">
      <span className="g" />
      <span className="run-label">{label(status, mode)}</span>
      <span className="modelchip">{model}</span>
      {status === 'drafting' && (
        <Button type="button" variant="danger" size="sm" className="btn stop" onClick={onCancel}>
          Stop
        </Button>
      )}
    </div>
  )
}
```

**Step 2.2 — delete `src/renderer/src/components/DraftBar.tsx` and `DraftBar.test.tsx`.** Remove the
`import { DraftBar }` and the `<DraftBar .../>` line from `StreamingPlanView.tsx`. `StreamingPlanView`
no longer renders any status bar (it moves to `App`). After this edit `StreamingPlanView` renders only
the document, the typing tail, and (Phase 3) the in-flow `InlineActivity`. Its props `status` and
`model` and `onCancel` are now only used to gate `InlineActivity` on `status === 'drafting'` — keep
`status`, and **remove the now-unused `model` and `onCancel` props** from `StreamingPlanView`'s
signature and from its call site in `App.tsx` (the model/onCancel move to `RunStatusBar`).

> If removing `model`/`onCancel` from `StreamingPlanView` cascades into more than its own file +
> `App.tsx` + `StreamingPlanView.test.tsx`, STOP and report — it shouldn't.

**Step 2.3 — track the generation mode in `App.tsx`.** Add state next to `reviseFallback` (~line 69):

```tsx
const [genMode, setGenMode] = useState<'create' | 'revise'>('create')
```

Set it at each `gen.start` site:
- In `submitComposer`, the `if (selectedPath)` (revise) branch: `setGenMode('revise')` before `gen.start`.
- In `submitComposer`, the `else` (create) branch: `setGenMode('create')` before `gen.start`.
- In `askAi` (always revise): `setGenMode('revise')` before `gen.start`.

**Step 2.4 — render `RunStatusBar` docked above the composer.** In `App.tsx`, between the scroll
`<div className="flex flex-1 flex-col items-center overflow-auto">…</div>` and `<Composer …/>`
(~line 521-522), add:

```tsx
{isStreaming && (
  <RunStatusBar
    status={gen.status}
    mode={genMode}
    model={`${streamModel} · local`}
    onCancel={stopGeneration}
  />
)}
<Composer ref={composerRef} mode={composerMode} busy={generatingPath !== null} onSubmit={submitComposer} />
```

Add `import { RunStatusBar } from './components/RunStatusBar'` and remove any now-dead reference.
Because the bar sits in `<main>`'s flex column after the `flex-1` scroll area, it is always visible
while `isStreaming` — it never scrolls away. (`isStreaming` is the same gate that shows
`StreamingPlanView`, so the bar appears and disappears in lockstep with the streaming view.)

**Step 2.5 — `.runbar` CSS.** In `global.css`, replace the `.draftbar*` rules (lines ~821-841) with a
docked (non-sticky) bar aligned to the composer's `28px` horizontal inset. Rename `.draft-label` →
`.run-label`. Keep `.g`, `.modelchip`, `.btn.stop` as-is (still referenced):

```css
.runbar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 28px;            /* 28px = composer px-7, so the bar lines up with it */
  border-top: 1px solid var(--line);
  background: var(--paper);
  font-size: 12px;
  color: var(--ink-soft);
}
.runbar .g {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--doing);
}
.run-label {
  flex: 0 0 auto;
}
```

(Leave `.modelchip` and `.btn.stop` rules untouched.)

Verify (`pnpm dev`): generating a **new** plan shows "Drafting plan…"; revising an existing plan (via
composer **and** via a block "Ask AI") shows "Revising plan…". The bar sits flush above the composer
and stays put while you scroll the streamed text. Then:

```bash
pnpm typecheck && pnpm test && pnpm build
```

### Phase 3 — Persist the activity log above the finished plan (problem #3b)

`InlineActivity` already renders in the scroll flow during streaming (collapsed by default — keep that
call as-is in `StreamingPlanView`). Now also render it **above** the editable `PlanDocument` after the
draft completes, scoped to the plan that was just generated.

**Step 3.1 — remember which plan the activity belongs to.** In `App.tsx`, add:

```tsx
const [lastGeneratedPath, setLastGeneratedPath] = useState<string | null>(null)
```

Set it alongside each `setGeneratingPath(...)` *start* call (in `submitComposer`'s create branch use
the freshly created `path`; in the revise branch and in `askAi` use `selectedPath`). So:
- create branch: `setGeneratingPath(path); setLastGeneratedPath(path)`
- revise branch: `setGeneratingPath(selectedPath); setLastGeneratedPath(selectedPath)`
- `askAi`: `setGeneratingPath(selectedPath); setLastGeneratedPath(selectedPath)`

Do **not** clear it in the done-save effect — it must outlive `generatingPath`.

**Step 3.2 — render the persisted log above `PlanDocument`.** Replace the saved-view branch
(`) : selectedPath ? (` … `<PlanDocument raw={raw} onChange={onChange} onAskAi={askAi} />` … `) :`)
with a fragment that conditionally prepends the activity log:

```tsx
) : selectedPath ? (
  <div className="doc-with-activity">
    {gen.status === 'done' &&
      selectedPath === lastGeneratedPath &&
      (gen.activities.length > 0 || gen.thinking !== '') && (
        <div className="activity-persisted">
          <InlineActivity activities={gen.activities} thinking={gen.thinking} />
        </div>
      )}
    <PlanDocument raw={raw} onChange={onChange} onAskAi={askAi} />
  </div>
) : (
```

Add `import { InlineActivity } from './components/InlineActivity'` to `App.tsx`.

> Scoping rationale (so the executor understands the conditions): `gen.status === 'done'` means a
> generation finished and hasn't been restarted (a new `gen.start` flips it back to `'drafting'` and
> clears `activities`/`thinking`). `selectedPath === lastGeneratedPath` hides the log when the user
> navigates to a *different* plan. The `activities/thinking` non-empty guard avoids an empty
> disclosure. No new persistence layer — this rides the `useGeneration` state that already survives
> until the next run.

**Step 3.3 — `.activity-persisted` CSS.** The persisted log sits above the `.doc` and must align to
the document's `28px` horizontal inset (it is *not* inside `.doc`). In `global.css` add near the
`.inline-activity` rules:

```css
.doc-with-activity {
  max-width: 720px;
  width: 100%;
}
.activity-persisted {
  padding: 18px 28px 0;
}
```

(The `.doc` inside `.doc-with-activity` keeps its own `46px 28px 120px` padding, so the plan text
position is unchanged from today; the collapsed activity line simply appears above it.)

Verify (`pnpm dev`): after a generation completes, a collapsed one-line "Activity" summary remains
above the now-editable plan; clicking it expands Thinking + Actions; selecting a *different* plan
hides it; starting a new generation replaces it with the live in-flow log. Then:

```bash
pnpm typecheck && pnpm test && pnpm build
```

---

## Test plan

Tests are co-located `*.test.tsx`, jsdom env, `@testing-library/react` (`render`/`screen`/`fireEvent`),
Vitest. Follow the existing `DraftBar.test.tsx` / `InlineActivity.test.tsx` / `StreamingPlanView.test.tsx`
patterns.

1. **Create `src/renderer/src/components/RunStatusBar.test.tsx`** (replaces `DraftBar.test.tsx`). Cover
   the verb logic — the core of problem #1:
   - `status="drafting" mode="create"` → renders "Drafting plan…", model text, and a Stop button that
     calls `onCancel`.
   - `status="drafting" mode="revise"` → renders **"Revising plan…"** (this assertion is the regression
     guard for the original bug).
   - `status="done" mode="revise"` → "Plan revised", no Stop button.
   - `status="error" mode="create"` → "Generation failed", no Stop button.

   Pattern to mirror (from the deleted `DraftBar.test.tsx`):
   ```tsx
   render(<RunStatusBar status="drafting" mode="revise" model="m" onCancel={() => {}} />)
   expect(screen.getByText('Revising plan…')).toBeInTheDocument()
   ```

2. **Update `StreamingPlanView.test.tsx`.** The two existing tests render `StreamingPlanView` with
   `status="drafting"`; update the props to the new signature (remove `model`/`onCancel` if you removed
   them in Step 2.2) and **assert the status bar is no longer inside the streaming view**, e.g.
   `expect(screen.queryByText(/Drafting plan|Revising plan/)).toBeNull()`. Keep the existing assertions
   that the heading and the activity summary render.

3. **Keep `InlineActivity.test.tsx` as-is** — the component is unchanged. Re-run it to confirm.

4. **No new App-level integration test is required** (App.tsx has no existing component test and adding
   one is out of scope). The mode-selection and persistence wiring are covered by `RunStatusBar`'s verb
   tests plus manual `pnpm dev` verification described per-phase. If you want a guard, a small unit test
   of a extracted `label(status, mode)` helper is acceptable but optional.

Full gate after all phases:

```bash
pnpm typecheck && pnpm test && pnpm build
```

Expected: typecheck clean, all tests pass (the suite was 212 green at `bf9eac6`; your net change is
−`DraftBar.test` +`RunStatusBar.test`, so the count shifts by the difference in cases, not down),
build succeeds.

---

## Scope boundaries

**In scope (the only files you may create/modify):**
- `src/renderer/src/components/RunStatusBar.tsx` (new) + `RunStatusBar.test.tsx` (new)
- `src/renderer/src/components/DraftBar.tsx` + `DraftBar.test.tsx` (delete both)
- `src/renderer/src/components/StreamingPlanView.tsx` (+ its test)
- `src/renderer/src/App.tsx`
- `src/renderer/src/theme/global.css`
- `docs/plans/README.md` (status row only)

**Explicitly out of scope — do NOT touch:**
- `InlineActivity.tsx` behavior (reused unchanged; you may read it, not edit it).
- `PlanDocument.tsx`, `Prose.tsx`, `ProseEditable.tsx` logic — problem #2 is fixed purely in CSS;
  do not change which component renders when, and do not change the `editable` prop plumbing.
- `useGeneration.ts` — the existing state-survives-until-next-start behavior is load-bearing; rely on
  it, don't modify it.
- The Tailwind migration of this surface. README explicitly defers
  `.streaming/.typing-tail/.cursor/.draftbar/.modelchip/.ia-*/.inline-activity` to a later migration
  plan. **Stay in `global.css`** — do not convert these to Tailwind utilities here (that's a separate
  plan and would balloon the diff). The one exception is reading the composer's `px-7` to match the
  bar's `28px` inset.
- `.doc` padding, the streamed-text↔typing-tail gap (noted in Step 1.2), and any block component
  other than the prose box.

---

## Done criteria (machine- and eye-checkable)

1. `pnpm typecheck` → no errors.
2. `pnpm test` → all green, including the new `RunStatusBar.test.tsx` "Revising plan…" case.
3. `pnpm build` → succeeds.
4. `grep -r "Drafting plan" src/renderer/src/components/RunStatusBar.tsx` shows it is **conditioned on
   mode**, and `grep -rl "DraftBar" src/` returns nothing (component fully removed).
5. Eye check in `pnpm dev`:
   - Revising an existing plan (composer or block "Ask AI") shows **"Revising plan…"**; a brand-new
     plan shows **"Drafting plan…"**.
   - When a draft completes and becomes editable, the text does **not** jump vertically or horizontally.
   - The run-status bar sits flush above the composer and stays visible while scrolling the stream.
   - A collapsed activity summary remains above the finished, editable plan and expands on click;
     switching to another plan hides it.

---

## Maintenance notes

- **When the streaming/activity surface is migrated to Tailwind** (the deferred follow-up named in
  `README.md`), `.runbar`, `.run-label`, `.activity-persisted`, `.doc-with-activity`, and the
  `.block-shell > .prose` box rule all migrate alongside `.draftbar`/`.ia-*`. Keep the `28px`
  alignment with the composer's `px-7` (or migrate both to a shared spacing token).
- **The prose-box unification (`.block-shell > .prose`) is the thing to watch in review of any future
  prose change.** If someone reintroduces padding/margin on `.editable-inline` (or on `.prose`
  globally), the edit-mode layout shift returns. The invariant: *the box is shared; `.editable-inline`
  adds only color/transition.*
- **Activity persistence relies on `useGeneration` not clearing `thinking`/`activities` until the next
  `start()`.** If `useGeneration` is ever changed to reset on `done` (e.g. a future "clear on complete"
  optimization), the persisted log in Step 3.2 goes blank — the scoping guard would still hide it, but
  the feature would silently stop working. Cross-reference this plan in that change.
- This plan deliberately does **not** persist activity across app restarts or plan navigation
  round-trips — it's tied to the live `useGeneration` run. A durable per-plan activity history is a
  larger feature (needs storage in the plan file or a sidecar) and was explicitly not requested.

---

## Escape hatches

- If the drift check shows `StreamingPlanView` already stopped rendering `<DraftBar>`/`<InlineActivity>`,
  or `DraftBar.tsx` is gone, **STOP** — someone has already reworked this surface; report what you find.
- If removing `model`/`onCancel` from `StreamingPlanView` touches more than (StreamingPlanView, its test,
  App.tsx), **STOP and report** — there's an unexpected consumer.
- If the prose-box CSS change (Step 1.3) visibly affects callouts, code blocks, or any non-prose block,
  **STOP** — the `.block-shell > .prose` selector is catching something it shouldn't; re-scope and report
  rather than widening the selector.
- If after Phase 1 the streaming view and saved view still visibly jump, do **not** start piling on more
  CSS — re-measure which element moved (DevTools), confirm whether it's the container (`.streaming`/`.doc`)
  or the prose box, and report the measurement so the fix stays targeted.
