# Plan 047: Add a React error boundary so a render-time throw doesn't white-screen the app

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat c7dd24c..HEAD -- src/renderer/src/main.tsx src/renderer/src/App.tsx src/renderer/src/components/StreamingPlanView.tsx src/renderer/src/components/PlanDocument.tsx`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: bug
- **Planned at**: commit `c7dd24c`, 2026-06-25

## Why this matters

There is no React error boundary anywhere in the renderer. A single
render-time throw unmounts the whole root and the user sees a blank window
with no recovery — losing any in-flight generation. The risk is concentrated
where untrusted/partial data flows into render: streaming tokens feed a
partial/malformed plan into ReactMarkdown on every event, `turndown` parses
user-editable DOM, and `SelectionAsk` reads a `Selection` range without
checking `rangeCount`. An error boundary turns these into a recoverable
"something went wrong, reload" state instead of a hard white-screen.

## Current state

- `src/renderer/src/main.tsx:7` mounts with no boundary:
  ```ts
  createRoot(document.getElementById('root')!).render(<App />)
  ```
- Grep for `componentDidCatch|getDerivedStateFromError|ErrorBoundary` across `src/renderer` returns zero matches.
- `src/renderer/src/components/StreamingPlanView.tsx:30-33` renders `<PlanDocument raw={…} />` on every token from the partial `gen.raw`.
- `src/renderer/src/components/StreamingPlanView.tsx:25` guards the fallback with `(fallback ?? '').trim() !== ''`, but line 30 still uses `<PlanDocument raw={fallback as string} … />` (a redundant cast — minor; can be cleaned up here).
- `src/renderer/src/components/blocks/ProseEditable.tsx:21` runs `turndown.turndown(el.innerHTML)` on user DOM.
- `src/renderer/src/components/SelectionAsk.tsx:29` calls `s.getRangeAt(0).getBoundingClientRect()` without checking `s.rangeCount > 0`.
- UI kit: the project uses class-variance-authority + a `<Button>` component (see `src/renderer/src/ui/Button.tsx`). The error fallback should reuse `<Button>` for consistency.

## Commands you will need

| Purpose   |Command                   | Expected on success |
|-----------|--------------------------|---------------------|
| Install   | `npm install`            | exit 0              |
| Typecheck | `npm run typecheck`      | exit 0              |
| Tests     | `npm test`               | all pass            |

## Scope

**In scope**:
- `src/renderer/src/components/ErrorBoundary.tsx` (create) — a class component error boundary.
- `src/renderer/src/components/ErrorBoundary.test.tsx` (create).
- `src/renderer/src/main.tsx` — wrap `<App />` with the boundary.
- Optionally `src/renderer/src/components/StreamingPlanView.tsx:30` — drop the redundant `as string` cast if still present.

**Out of scope**:
- Do NOT add per-subtree boundaries around every component in this plan (one top-level boundary is the minimum viable; a second one around `StreamingPlanView`/`PlanDocument` is an optional enhancement noted in Step 4 — only add it if trivial).
- Do NOT change `ProseEditable`, `SelectionAsk`, `PlanDocument` rendering logic, or ReactMarkdown usage. Those are the throw sites; the boundary catches them.
- Do NOT add error reporting/telemetry (no backend for it yet) — local fallback UI only.

## Git workflow

- Branch: `advisor/047-error-boundary`
- Commit per logical unit. Conventional message:
  `feat(renderer): add top-level error boundary`
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Create the `ErrorBoundary` component

Create `src/renderer/src/components/ErrorBoundary.tsx` as a class component (error boundaries must be class components in React 18). It implements `getDerivedStateFromError` and `componentDidCatch`, renders children normally when no error, and renders a fallback otherwise with a reload affordance. Use the existing `<Button>` from `@ui` for styling consistency:

```tsx
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button } from '@ui'

interface Props { children: ReactNode }
interface State { error: Error | null }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // eslint-disable-next-line no-console
    console.error('[planfold] render error', error, info.componentStack)
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="empty" role="alert">
          <p>Something went wrong rendering this view.</p>
          <Button variant="ghost" onClick={() => window.location.reload()}>
            Reload
          </Button>
        </div>
      )
    }
    return this.props.children
  }
}
```

The `.empty` class already exists (used by the vault-picker in `App.tsx:236-242`); reuse it.

**Verify**: `npm run typecheck` → exit 0.

### Step 2: Wrap `<App />` in `main.tsx`

```tsx
import { ErrorBoundary } from './components/ErrorBoundary'
// ...
createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
)
```

(Leave the existing non-null assertion on `getElementById('root')` alone in this plan — narrowing it is out of scope.)

**Verify**: `npm run typecheck` → exit 0. `npm test` → existing tests pass (the boundary is transparent when no error).

### Step 3: Tests

Create `src/renderer/src/components/ErrorBoundary.test.tsx`:

- Render the boundary with a child component that throws during render. Use a child like:
  ```tsx
  function Bomb(): never { throw new Error('boom') }
  ```
  (React Testing Library requires `expect(...).toThrow` / spy on `console.error` to suppress noise — `vi.spyOn(console, 'error').mockImplementation(() => {})`.)
- Assert the fallback "Something went wrong rendering this view." text appears and the `Reload` button is present.
- Assert a non-throwing child renders normally (boundary is transparent).

Model the test setup on the existing component tests (e.g. `src/renderer/src/components/BlockShell.test.tsx` or `DraftBar.test.tsx`) for the import style and jsdom usage.

**Verify**: `npm test -- src/renderer/src/components/ErrorBoundary.test.tsx` → passes.

### Step 4 (optional, only if trivial): An inner boundary around the streaming/editor subtree

If the existing structure makes it a one-line change, wrap the `StreamingPlanView` / `PlanDocument` branch in `App.tsx:344-358` with a second `<ErrorBoundary>` so a streaming-token throw recovers without losing the rail/composer. If this is NOT a clean one-liner, skip it and note "deferred" in the PR — the top-level boundary is the load-bearing fix.

**Verify** (only if done): `npm run typecheck` → exit 0; `npm test` → passes.

### Step 5: Full verification

**Verify**:
- `npm run typecheck` → exit 0.
- `npm test` → all pass.

## Test plan

- New `ErrorBoundary.test.tsx`: throwing child → fallback + reload button; normal child → transparent render.
- Existing tests remain green.

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` exits 0 including the new boundary test.
- [ ] `src/renderer/src/main.tsx` wraps `<App />` in `<ErrorBoundary>`.
- [ ] `ErrorBoundary` uses class component + `getDerivedStateFromError` + `componentDidCatch`.
- [ ] `docs/plans/README.md` status row updated.

## STOP conditions

Stop and report back (do not improvise) if:

- `main.tsx` or the mount call does not match the "Current state" (drifted).
- The `<Button>` import path is not `@ui` in the live code (check `src/renderer/src/ui/index.ts` exports `Button`; if not, use the direct relative path the other components use).
- jsdom cannot capture a render-time throw with the installed Testing Library version (report the symptom before changing the test approach).

## Maintenance notes

- The top-level boundary is the last line of defense; prefer fixing the underlying throw sites (`SelectionAsk` rangeCount, `turndown` try/catch in `ProseEditable`, malformed streaming markdown) as separate, targeted fixes rather than relying on the boundary.
- If per-route/per-view boundaries are added later, keep the top-level one as the ultimate fallback.
- No telemetry is wired; the `componentDidCatch` only `console.error`s. When an error-reporting backend exists, route it there.
