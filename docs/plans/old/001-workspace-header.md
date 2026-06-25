# Plan 001: Add WorkspaceHeader to the plan stage

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat c8a853f..HEAD -- src/renderer/src/App.tsx src/renderer/src/theme/global.css src/renderer/src/components/`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: direction
- **Planned at**: commit `c8a853f`, 2026-06-25

## Why this matters

The plan stage has no header — when a plan is open, users have no at-a-glance
confirmation of which plan they are looking at, what its status is, or metadata
like the linked repo/branch. The mockup at `docs/specs/mockups/plan-surface-v2.html`
shows a sticky `.topbar` with a breadcrumb (`folder / title`), a coloured status
pill, and right-aligned metadata chips (version, repo, branch, sources count).
Adding this closes the basic wayfinding gap and makes the metadata stored in
plan frontmatter visible for the first time.

## Current state

### Layout (App.tsx)

`src/renderer/src/App.tsx` lines 258-277 — the `<main class="stage">` contains
only a scroll container and the composer bar; no header element:

```tsx
<main className="stage">
  <div className="stage-scroll">
    {isStreaming ? (
      <StreamingPlanView ... />
    ) : selectedPath ? (
      <PlanDocument raw={raw} onChange={onChange} />
    ) : (
      <div className="welcome">Describe a task below to start a new plan.</div>
    )}
  </div>
  <Composer mode={composerMode} busy={generatingPath !== null} onSubmit={submitComposer} />
</main>
```

### VaultEntry shape (src/shared/ipc.ts:4-10)

```typescript
export interface VaultEntry {
  path: string
  relPath: string
  folder: string // empty string when plan is at vault root
  title: string
  status: string // 'todo' | 'doing' | 'done'
}
```

`entries: VaultEntry[]` is already held in `App.tsx` state. The selected entry
is `entries.find(e => e.path === selectedPath)`.

### PlanMeta shape (src/shared/plan-format/types.ts:1-8)

```typescript
export interface PlanMeta {
  status: string
  version?: number // plan revision number, e.g. 3
  repo?: string // e.g. 'valannia/portal'
  branch?: string // e.g. 'feat/auth-context'
  sources?: string[] // context directories used during generation
  [key: string]: unknown
}
```

`parsePlan(raw)` from `@shared/plan-format` parses the raw string and returns
`PlanDoc { meta: PlanMeta; blocks: Block[] }`. It is already imported and used
in `src/renderer/src/components/PlanDocument.tsx:6,25`.

### CSS variables already available (src/renderer/src/theme/global.css:3-28)

| Variable     | Value (light)          | Use here                     |
| ------------ | ---------------------- | ---------------------------- |
| `--paper`    | `#FCFBF9`              | topbar background            |
| `--line`     | `#EAE6DE`              | borders                      |
| `--ink`      | `#1E1B17`              | breadcrumb plan title        |
| `--ink-soft` | `#6B655C`              | breadcrumb folder, chip text |
| `--accent`   | `#5B53E0`              | unused here                  |
| `--doing`    | `#E9A23B`              | doing status dot             |
| `--done`     | `#4CA06A`              | done status dot              |
| `--todo`     | `#9A948A`              | todo status dot              |
| `--ui`       | `'Hanken Grotesk',...` | all UI text                  |
| `--mono`     | `'JetBrains Mono',...` | chip text                    |

No `.topbar`, `.crumb`, `.pill`, or `.chip` classes exist yet.

### Mockup reference

`docs/specs/mockups/plan-surface-v2.html` lines 199-207 show the target:

```html
<div class="topbar">
  <span class="crumb">Portal / <b>Auth → Context</b></span>
  <span class="pill draft"><span class="s" style="background:var(--doing)"></span> Draft</span>
  <span class="chip">v3</span>
  <span class="spacer"></span>
  <span class="chip">valannia/portal</span>
  <span class="chip">⎇ feat/auth-context</span>
  <span class="chip">3 sources</span>
</div>
```

The mockup uses `Inter`; the app uses `Hanken Grotesk` (same role, same variable `--ui`) — use the variable. The mockup's `backdrop-filter:blur(6px)` with `rgba(252,251,249,.85)` is desirable but skip the blur on the first pass to keep it simple (just use `var(--paper)` at full opacity).

### Conventions

Component files in `src/renderer/src/components/` are `.tsx`, export a named
function, and use CSS classes defined in `global.css` (no CSS modules, no
inline style objects except for dynamic values like dot colours).

See `src/renderer/src/components/DraftBar.tsx` as the pattern for a small
presentational component that uses existing CSS variables.

## Commands you will need

| Purpose   | Command          | Expected on success |
| --------- | ---------------- | ------------------- |
| Typecheck | `pnpm typecheck` | exit 0, no errors   |
| Tests     | `pnpm test`      | all pass            |
| Lint      | `pnpm lint`      | exit 0              |

Run these from the repo root (`E:\development\projects\planfold`).

## Scope

**In scope** (the only files you should modify or create):

- `src/renderer/src/components/WorkspaceHeader.tsx` (create)
- `src/renderer/src/theme/global.css` (add CSS classes)
- `src/renderer/src/App.tsx` (import and render the header)

**Out of scope** (do NOT touch):

- `src/shared/plan-format/types.ts` — `PlanMeta` already has all needed fields
- `src/renderer/src/components/PlanDocument.tsx` — the header is App-level, not document-level
- `src/renderer/src/components/StreamingPlanView.tsx` — keep streaming view unchanged
- Any IPC or main-process files

## Git workflow

- Branch: `feat/workspace-header`
- Commit messages follow conventional commits as seen in git log: `feat(header): add WorkspaceHeader to plan stage`
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Add CSS classes to global.css

Open `src/renderer/src/theme/global.css` and append the following block **after
the `.newplan` rules** (around line 100) and **before** the `.streaming` block.

```css
/* ===== workspace header (topbar) ===== */
.topbar {
  width: 100%;
  border-bottom: 1px solid var(--line);
  padding: 10px 20px;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  background: var(--paper);
  flex: 0 0 auto;
  flex-wrap: nowrap;
  overflow: hidden;
}
.crumb {
  color: var(--ink-soft);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.crumb b {
  color: var(--ink);
  font-weight: 500;
}
.pill {
  flex: 0 0 auto;
  font-size: 11.5px;
  font-weight: 500;
  padding: 3px 9px;
  border-radius: 20px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 1px solid var(--line);
  background: var(--card);
  color: var(--ink-soft);
}
.pill .s {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: 0 0 auto;
}
.chip {
  flex: 0 0 auto;
  font-size: 11.5px;
  color: var(--ink-soft);
  border: 1px solid var(--line);
  border-radius: 7px;
  padding: 3px 8px;
  font-family: var(--mono);
  white-space: nowrap;
}
.topbar-spacer {
  flex: 1;
}
```

**Verify**: `pnpm typecheck` → exit 0 (CSS changes don't affect TS, but run it
as a baseline to confirm the tree is still clean.)

### Step 2: Create WorkspaceHeader.tsx

Create `src/renderer/src/components/WorkspaceHeader.tsx` with the following
content exactly:

```tsx
import { useMemo } from 'react'
import { parsePlan } from '@shared/plan-format'
import type { VaultEntry } from '@shared/ipc'

const STATUS_COLORS: Record<string, string> = {
  doing: 'var(--doing)',
  done: 'var(--done)',
  todo: 'var(--todo)'
}

export function WorkspaceHeader({ entry, raw }: { entry: VaultEntry; raw: string }): JSX.Element {
  const meta = useMemo(() => parsePlan(raw).meta, [raw])

  const dotColor = STATUS_COLORS[entry.status] ?? STATUS_COLORS.todo

  return (
    <div className="topbar">
      <span className="crumb">
        {entry.folder ? (
          <>
            {entry.folder} / <b>{entry.title}</b>
          </>
        ) : (
          <b>{entry.title}</b>
        )}
      </span>

      <span className="pill">
        <span className="s" style={{ background: dotColor }} />
        {entry.status}
      </span>

      {meta.version != null && <span className="chip">v{meta.version}</span>}

      <span className="topbar-spacer" />

      {meta.repo && <span className="chip">{meta.repo}</span>}
      {meta.branch && <span className="chip">⎇ {meta.branch}</span>}
      {meta.sources && meta.sources.length > 0 && (
        <span className="chip">{meta.sources.length} sources</span>
      )}
    </div>
  )
}
```

**Verify**: `pnpm typecheck` → exit 0, no errors in `WorkspaceHeader.tsx`.

### Step 3: Render WorkspaceHeader in App.tsx

In `src/renderer/src/App.tsx`:

1. Add the import after the existing component imports (around line 7):

```tsx
import { WorkspaceHeader } from './components/WorkspaceHeader'
```

2. Derive the selected entry just before the `return` statement. The variable
   `entries` and `selectedPath` are already in scope. Insert this line after
   line 198 (`const composerMode: 'create' | 'revise' = ...`):

```tsx
const selectedEntry = selectedPath ? (entries.find((e) => e.path === selectedPath) ?? null) : null
```

3. Inside the JSX, the `<main className="stage">` currently looks like:

```tsx
<main className="stage">
  <div className="stage-scroll">
    ...
  </div>
  <Composer ... />
</main>
```

Change it to insert the header **between `<main>` and `<div className="stage-scroll">`**,
rendered only when `selectedEntry` is non-null:

```tsx
<main className="stage">
  {selectedEntry && <WorkspaceHeader entry={selectedEntry} raw={raw} />}
  <div className="stage-scroll">
    {isStreaming ? (
      <StreamingPlanView
        raw={gen.raw}
        fallback={reviseFallback}
        activities={gen.activities}
        thinking={gen.thinking}
        status={gen.status}
        model={`${streamModel} · local`}
        onCancel={stopGeneration}
      />
    ) : selectedPath ? (
      <PlanDocument raw={raw} onChange={onChange} />
    ) : (
      <div className="welcome">Describe a task below to start a new plan.</div>
    )}
  </div>
  <Composer mode={composerMode} busy={generatingPath !== null} onSubmit={submitComposer} />
</main>
```

**Verify**: `pnpm typecheck` → exit 0, no errors. Confirm no new errors in App.tsx.

### Step 4: Run the full check suite

```
pnpm typecheck && pnpm lint && pnpm test
```

All three must pass.

## Test plan

No new unit tests are required for this plan — `WorkspaceHeader` is a pure
presentational component with no logic beyond a `useMemo` that delegates to the
already-tested `parsePlan`. The component's output is fully determined by its
props.

If you want to add a smoke test, model it after the pattern in
`src/renderer/src/components/` — look for any `*.test.tsx` files to see the
Vitest + Testing Library conventions used. A minimal test would render
`<WorkspaceHeader entry={mockEntry} raw="---\nstatus: doing\n---\n"` and assert
the crumb text appears.

## Done criteria

ALL of the following must hold before marking this done:

- [ ] `pnpm typecheck` exits 0
- [ ] `pnpm lint` exits 0
- [ ] `pnpm test` exits 0 (no existing tests broken)
- [ ] `WorkspaceHeader` component exists at `src/renderer/src/components/WorkspaceHeader.tsx`
- [ ] `.topbar`, `.crumb`, `.pill`, `.chip`, `.topbar-spacer` classes exist in `src/renderer/src/theme/global.css`
- [ ] The header is visible in the running app when a plan is selected (shows folder/title breadcrumb and status pill)
- [ ] The header is NOT visible on the welcome screen (no plan selected)
- [ ] No files outside the in-scope list are modified (`git status`)
- [ ] `plans/README.md` status row updated to DONE

## STOP conditions

Stop and report back (do not improvise) if:

- The `<main className="stage">` block in `App.tsx` does not match the excerpt in Step 3 (codebase has drifted).
- `parsePlan` is not exported from `@shared/plan-format` (verify with `grep -r "export.*parsePlan" src/shared/plan-format/`).
- `pnpm typecheck` fails with errors in files outside the in-scope list.
- The app fails to launch after the changes (renderer crash on startup).

## Maintenance notes

- When `PlanMeta` gains new fields worth showing in the header, add them inside
  `WorkspaceHeader.tsx` alongside the existing `meta.repo` / `meta.branch` chips.
- The `.topbar` uses `flex-wrap: nowrap` with `overflow: hidden` — on very
  narrow stage widths the right-side chips will clip. If the stage ever becomes
  resizable below ~500 px, revisit this.
- The status dot color is driven by `entry.status` (from `VaultEntry`, not
  `meta.status`). If these ever diverge, prefer `meta.status` as the source of
  truth since it comes directly from the file.
