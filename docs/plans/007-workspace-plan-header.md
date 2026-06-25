# Plan 007: Add a workspace header showing plan info (status, repo, branch, sources)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat deb0914..HEAD -- src/renderer/src/App.tsx src/renderer/src/theme/global.css src/shared/plan-format/types.ts src/shared/plan-format/parse.ts src/shared/ipc.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: LOW
- **Depends on**: none
- **Category**: direction (feature)
- **Planned at**: commit `deb0914`, 2026-06-25

## Why this matters

When a plan is open, the document column shows the plan body but no at-a-glance
context: which folder/plan you're in, its status, which repo/branch it targets,
and how many sources informed it. The original design mockup
(`docs/specs/mockups/plan-surface-v2.html`, the `.topbar` element, lines
199–207) specifies exactly this header — a breadcrumb, a status pill, a version
chip, and right-aligned repo / branch / sources chips. The data model already
carries every field this needs (`PlanMeta` in
`src/shared/plan-format/types.ts` has `status`, `version`, `repo`, `branch`,
`sources`), so this is a pure renderer/presentation feature: parse the plan's
frontmatter and render a header bar pinned above the scrolling document. No
Electron/IPC/main-process changes are required.

Note up front (so it isn't mistaken for a bug): nothing in the app currently
_writes_ `repo`, `branch`, `version`, or `sources` into a plan's frontmatter, so
for today's plans the header will show only the breadcrumb and the status pill.
The optional chips render **only when their field is present**. Populating those
fields (e.g. a git-detection step, or having the agent emit them) is explicitly
out of scope here and noted under "Maintenance notes". This plan builds the
consumer; a test plan with full frontmatter proves all chips work.

## Current state

### File roles

| File                                | Role                                                                                                                                                                                                                                   |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/renderer/src/App.tsx`          | Root component. Renders the `.stage` (lines 215–234): a `.stage-scroll` scroll area holding `PlanDocument` / `StreamingPlanView` / welcome, plus a pinned `Composer`. The header will be added as a sibling **above** `.stage-scroll`. |
| `src/renderer/src/theme/global.css` | All design tokens (`:root`, lines 3–8) and every CSS class. The header's CSS rules get appended here.                                                                                                                                  |
| `src/shared/plan-format/types.ts`   | `PlanMeta` interface — already declares `status`, `version?`, `repo?`, `branch?`, `sources?`.                                                                                                                                          |
| `src/shared/plan-format/parse.ts`   | `parsePlan(raw)` → `{ meta, blocks }`. Frontmatter is parsed **line-by-line as scalars** (see note below).                                                                                                                             |
| `src/shared/ipc.ts`                 | `VaultEntry { path; relPath; folder; title; status }` — the per-plan list entry the rail already has; supplies the breadcrumb's folder + title.                                                                                        |

### Key excerpts (verify these match the live code before proceeding)

**`PlanMeta` (`src/shared/plan-format/types.ts:1-8`):**

```ts
export interface PlanMeta {
  status: string
  version?: number
  repo?: string
  branch?: string
  sources?: string[]
  [key: string]: unknown
}
```

**`VaultEntry` (`src/shared/ipc.ts:4-10`):**

```ts
export interface VaultEntry {
  path: string
  relPath: string
  folder: string
  title: string
  status: string
}
```

**App `.stage` render block (`src/renderer/src/App.tsx:188-234`)** — note the
already-computed `isStreaming` flag and the structure to insert into:

```tsx
  const isStreaming = selectedPath !== null && selectedPath === generatingPath
  const composerMode: 'create' | 'revise' = selectedPath ? 'revise' : 'create'

  return (
    <div className="app">
      <aside className="rail" style={{ width: railWidth }}>
        ...
      </aside>
      <div className="rail-resizer" ... />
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
    </div>
  )
```

**Reference: the design mockup header (`docs/specs/mockups/plan-surface-v2.html:199-207`)** —
this is the visual target. Reproduce its structure with the app's existing
tokens (do NOT copy its hardcoded hex; use `var(--…)`):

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

### Conventions to match

- **Components** live in `src/renderer/src/components/` as named-export
  functions returning `JSX.Element`, props typed via an inline object type.
  Model the new component's shape after
  `src/renderer/src/components/DraftBar.tsx` (small presentational component).
- **Parsing** the plan from `raw` is done with `parsePlan` from
  `@shared/plan-format`, memoized with `useMemo` — exactly as
  `src/renderer/src/components/PlanDocument.tsx:25` does:
  `const doc = useMemo(() => parsePlan(raw), [raw])`.
- **Icons** come from `iconoir-react` (already a dependency). The codebase
  imports them by name, e.g. `import { Plus } from 'iconoir-react'`
  (`App.tsx:9`). `GitBranch` is a valid export (verified).
- **CSS** uses the design tokens in `:root` (`--paper`, `--ink`, `--ink-soft`,
  `--line`, `--todo`, `--doing`, `--done`, `--accent`, `--mono`). Use these via
  `var(--…)` so the header inherits dark-mode support if/when plan 002 lands —
  never hardcode hex.
- **Tests** use Vitest + `@testing-library/react`; model after
  `src/renderer/src/components/DraftBar.test.tsx`.

### Frontmatter-parsing limitation (important for the `sources` field)

`parseFrontmatter` in `parse.ts:3-18` parses each `key: value` line as a
**scalar**: numbers become numbers, `true`/`false` become booleans, everything
else stays a **string**. It does NOT parse YAML arrays. So a frontmatter line
like `sources: portal, mainframe, vdk` arrives as the string
`"portal, mainframe, vdk"`, and `sources: ["a","b"]` arrives as the literal
string `["a","b"]` — **not** as a JS array, despite `PlanMeta.sources` being
typed `string[]`. The header must therefore treat `meta.sources` as
`unknown` and derive a count defensively (handle both array and
comma-separated string). Do **not** change `parse.ts` to add array parsing —
that is out of scope and would risk the existing parser tests.

## Commands you will need

| Purpose      | Command          | Expected on success         |
| ------------ | ---------------- | --------------------------- |
| Typecheck    | `pnpm typecheck` | exit 0, no errors           |
| Tests        | `pnpm test`      | all pass                    |
| Dev (manual) | `pnpm dev`       | app opens, no console error |

(`pnpm typecheck` runs `tsc --noEmit` over both tsconfigs; `pnpm test` runs
`vitest run`. Both are defined in `package.json`.)

## Scope

**In scope** (the only files you should modify or create):

- `src/renderer/src/components/WorkspaceHeader.tsx` (create)
- `src/renderer/src/components/WorkspaceHeader.test.tsx` (create)
- `src/renderer/src/App.tsx` (wire the header in)
- `src/renderer/src/theme/global.css` (append header CSS)

**Out of scope** (do NOT touch, even though they look related):

- `src/shared/plan-format/parse.ts` and `types.ts` — the data model already has
  every field. Do not add YAML-array parsing or new meta fields.
- `src/main/**`, `src/preload/**`, `src/shared/ipc.ts` — no IPC/main changes.
  The header reads data already available in the renderer.
- `PlanDocument.tsx` / `StreamingPlanView.tsx` — the header sits _outside_ these,
  above the scroll area. Do not move the H1 or status out of them.
- Anything that _writes_ `repo`/`branch`/`version`/`sources` into frontmatter —
  a separate feature (see Maintenance notes).
- Making the status pill editable / clickable — read-only display only.

## Git workflow

- Branch: `feat/workspace-plan-header`
- Commit per logical unit, conventional-commit style (matches repo history, e.g.
  `feat(vault): …`, `fix(ui): …`):
  - `feat(ui): add WorkspaceHeader component and styles`
  - `feat(ui): render WorkspaceHeader above the plan document`
- Do NOT push or open a PR unless instructed.

---

## Steps

### Step 1: Create the `WorkspaceHeader` component

Create `src/renderer/src/components/WorkspaceHeader.tsx` with the following
content. It is a pure presenter: it parses `raw` for meta, takes the optional
`VaultEntry` for the breadcrumb's folder + title, and renders chips only for
fields that are present.

```tsx
import { useMemo } from 'react'
import type { VaultEntry } from '@shared/ipc'
import { parsePlan } from '@shared/plan-format'
import { GitBranch } from 'iconoir-react'

const STATUS_DOT: Record<string, string> = {
  todo: 'var(--todo)',
  doing: 'var(--doing)',
  done: 'var(--done)'
}

/** `sources` is typed string[] but the frontmatter parser yields a string. Handle both. */
function sourceCount(sources: unknown): number {
  if (Array.isArray(sources)) return sources.filter((s) => String(s).trim()).length
  if (typeof sources === 'string') {
    return sources
      .replace(/^\[|\]$/g, '')
      .split(',')
      .map((s) => s.trim().replace(/^["']|["']$/g, ''))
      .filter(Boolean).length
  }
  return 0
}

function titleFromRaw(raw: string): string {
  const m = /^#\s+(.+)$/m.exec(raw)
  return m ? m[1].trim() : 'Untitled plan'
}

export function WorkspaceHeader({ entry, raw }: { entry?: VaultEntry; raw: string }): JSX.Element {
  const meta = useMemo(() => parsePlan(raw).meta, [raw])

  const title = entry?.title?.trim() || titleFromRaw(raw)
  const folder = entry?.folder ?? ''
  const status = (typeof meta.status === 'string' && meta.status.trim()) || 'todo'
  const dot = STATUS_DOT[status] ?? 'var(--todo)'
  const version = typeof meta.version === 'number' ? meta.version : undefined
  const repo = typeof meta.repo === 'string' && meta.repo.trim() ? meta.repo.trim() : undefined
  const branch =
    typeof meta.branch === 'string' && meta.branch.trim() ? meta.branch.trim() : undefined
  const sources = sourceCount(meta.sources)

  return (
    <header className="wsheader">
      <span className="ws-crumb">
        {folder && <span className="ws-crumb-folder">{folder} / </span>}
        <b>{title}</b>
      </span>
      <span className="ws-pill">
        <span className="ws-dot" style={{ background: dot }} />
        {status}
      </span>
      {version !== undefined && <span className="ws-chip">v{version}</span>}
      <span className="ws-spacer" />
      {repo && <span className="ws-chip">{repo}</span>}
      {branch && (
        <span className="ws-chip ws-chip-branch">
          <GitBranch width={12} height={12} aria-hidden />
          {branch}
        </span>
      )}
      {sources > 0 && (
        <span className="ws-chip">
          {sources} {sources === 1 ? 'source' : 'sources'}
        </span>
      )}
    </header>
  )
}
```

**Verify**: `pnpm typecheck` → exit 0. (The component is referenced nowhere yet,
but it must compile. If `GitBranch` is reported as not exported by
`iconoir-react`, STOP — see STOP conditions.)

---

### Step 2: Append the header CSS to `global.css`

Open `src/renderer/src/theme/global.css`. Append the following block at the END
of the file (after the `.editable-inline` rules, which currently end the file).
The header is a flex sibling **above** `.stage-scroll`, so it is naturally
pinned (it lives outside the scroll container) — no `position:sticky` needed.

```css
/* ===== Workspace header (plan topbar) ===== */
.wsheader {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 0 0 auto;
  padding: 11px 24px;
  border-bottom: 1px solid var(--line);
  font-size: 12.5px;
  color: var(--ink-soft);
  background: var(--paper);
}
.ws-crumb {
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ws-crumb b {
  color: var(--ink);
  font-weight: 500;
}
.ws-crumb-folder {
  color: var(--ink-soft);
}
.ws-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: 0 0 auto;
  font-size: 11.5px;
  font-weight: 500;
  padding: 3px 9px;
  border-radius: 20px;
  border: 1px solid var(--line);
  text-transform: capitalize;
}
.ws-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: 0 0 auto;
}
.ws-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex: 0 0 auto;
  font-family: var(--mono);
  font-size: 11.5px;
  color: var(--ink-soft);
  border: 1px solid var(--line);
  border-radius: 7px;
  padding: 3px 8px;
}
.ws-chip-branch svg {
  flex: 0 0 auto;
}
.ws-spacer {
  flex: 1;
}
```

**Verify**: `pnpm typecheck` → exit 0 (CSS-only change; this confirms the build
chain is healthy).

---

### Step 3: Render the header in `App.tsx`

#### 3a. Import the component

In `src/renderer/src/App.tsx`, add this import alongside the other component
imports near the top (after the `StreamingPlanView` import on line 6):

```tsx
import { WorkspaceHeader } from './components/WorkspaceHeader'
```

#### 3b. Compute the entry and the raw to display

Find these two lines (currently `App.tsx:188-189`):

```tsx
const isStreaming = selectedPath !== null && selectedPath === generatingPath
const composerMode: 'create' | 'revise' = selectedPath ? 'revise' : 'create'
```

Immediately **after** them, add:

```tsx
const currentEntry = entries.find((e) => e.path === selectedPath)
const headerRaw = isStreaming ? (gen.raw.trim() ? gen.raw : reviseFallback) : raw
```

`currentEntry` is `VaultEntry | undefined` (matches the component's optional
`entry` prop). `headerRaw` mirrors what the scroll area shows: during streaming
prefer the live `gen.raw`, falling back to `reviseFallback` (the prior content)
while the stream is still empty; otherwise the saved `raw`.

#### 3c. Render the header above `.stage-scroll`

Find the `<main className="stage">` block (currently `App.tsx:215-216`):

```tsx
      <main className="stage">
        <div className="stage-scroll">
```

Insert the header as the first child of `.stage`, shown only when a plan is open
or streaming (i.e. `selectedPath` is set):

```tsx
      <main className="stage">
        {selectedPath && <WorkspaceHeader entry={currentEntry} raw={headerRaw} />}
        <div className="stage-scroll">
```

Leave the rest of the `.stage` block (the scroll area and `Composer`) unchanged.

**Verify**: `pnpm typecheck` → exit 0

---

### Step 4: Write the component test

Create `src/renderer/src/components/WorkspaceHeader.test.tsx`. Model it after
`DraftBar.test.tsx` (render + `screen` queries). Cover: breadcrumb folder+title,
status pill, all optional chips when present, omission when absent, sources
pluralization, and the H1 title fallback when no `entry` is supplied.

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { VaultEntry } from '@shared/ipc'
import { WorkspaceHeader } from './WorkspaceHeader'

const entry: VaultEntry = {
  path: '/v/portal/auth.md',
  relPath: 'portal/auth.md',
  folder: 'Portal',
  title: 'Auth → Context',
  status: 'doing'
}

const fullRaw = [
  '---',
  'status: doing',
  'version: 3',
  'repo: valannia/portal',
  'branch: feat/auth-context',
  'sources: portal, mainframe, vdk',
  '---',
  '',
  '# Auth → Context',
  '',
  'body'
].join('\n')

describe('WorkspaceHeader', () => {
  it('renders the folder breadcrumb, title, and status pill', () => {
    render(<WorkspaceHeader entry={entry} raw={fullRaw} />)
    expect(screen.getByText('Auth → Context')).toBeInTheDocument()
    expect(screen.getByText(/Portal/)).toBeInTheDocument()
    expect(screen.getByText('doing')).toBeInTheDocument()
  })

  it('renders version, repo, branch, and a pluralized sources chip from frontmatter', () => {
    render(<WorkspaceHeader entry={entry} raw={fullRaw} />)
    expect(screen.getByText('v3')).toBeInTheDocument()
    expect(screen.getByText('valannia/portal')).toBeInTheDocument()
    expect(screen.getByText('feat/auth-context')).toBeInTheDocument()
    expect(screen.getByText('3 sources')).toBeInTheDocument()
  })

  it('omits optional chips when their frontmatter fields are absent', () => {
    const minimal = '---\nstatus: todo\n---\n\n# Just a plan\n'
    render(<WorkspaceHeader entry={undefined} raw={minimal} />)
    expect(screen.getByText('Just a plan')).toBeInTheDocument() // title falls back to the H1
    expect(screen.getByText('todo')).toBeInTheDocument()
    expect(screen.queryByText(/source/)).toBeNull()
    expect(screen.queryByText(/^v\d/)).toBeNull()
  })

  it('uses the singular "source" label for a single source', () => {
    const oneSource = '---\nstatus: todo\nsources: portal\n---\n\n# X\n'
    render(<WorkspaceHeader entry={undefined} raw={oneSource} />)
    expect(screen.getByText('1 source')).toBeInTheDocument()
  })
})
```

**Verify**: `pnpm test` → all pass, including the 4 new `WorkspaceHeader` tests.

---

## Test plan

- **New file**: `src/renderer/src/components/WorkspaceHeader.test.tsx` (Step 4),
  4 cases: full frontmatter → all chips; minimal → chips omitted + H1 title
  fallback; singular vs plural `sources`; status pill text. Structural pattern:
  `src/renderer/src/components/DraftBar.test.tsx`.
- **Existing `App.test.tsx` must still pass unchanged.** The breadcrumb title is
  a `<b>`, not a heading, so the existing `getByRole('heading', { level: 1 })`
  queries are unaffected. The App tests select plans via the mocked VaultTree
  button names (`'Plan A todo'`) and assert on the H1 heading — none of which
  the header touches. Do **not** edit `App.test.tsx`; if it fails, that is a
  STOP condition (it means the header changed behavior it shouldn't).
- **Verification**: `pnpm test` → all pass (new + existing).

**Manual check** (recommended before marking DONE):

1. `pnpm dev`.
2. Open an existing plan → a header bar appears above the document with the
   breadcrumb (folder / title) and a status pill. Optional chips appear only if
   that plan's frontmatter has `version`/`repo`/`branch`/`sources`.
3. To see all chips, add this frontmatter to one plan file in your vault and
   reopen it:
   `---\nstatus: doing\nversion: 3\nrepo: valannia/portal\nbranch: feat/auth-context\nsources: a, b, c\n---`
   → header shows `v3`, `valannia/portal`, a branch chip with the git-branch
   icon, and `3 sources`.
4. Start a brand-new plan from the composer → header appears while streaming.
5. Click "New plan" (no plan selected) → header is hidden, welcome text shows.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `pnpm typecheck` exits 0
- [ ] `pnpm test` exits 0; the 4 new `WorkspaceHeader` tests pass and all
      pre-existing tests still pass
- [ ] `src/renderer/src/components/WorkspaceHeader.tsx` exists and is imported
      in `App.tsx` (`grep -n "WorkspaceHeader" src/renderer/src/App.tsx` →
      ≥2 matches: import + render)
- [ ] `grep -n "wsheader" src/renderer/src/theme/global.css` → returns a match
- [ ] No hardcoded hex was added to `global.css` outside `:root` (the header
      rules use `var(--…)` only) — `grep -n "#[0-9A-Fa-f]\{3,6\}" src/renderer/src/theme/global.css`
      shows no new matches beyond the pre-existing `:root` tokens
- [ ] No files outside the in-scope list are modified (`git status`)
- [ ] `docs/plans/README.md` status row for plan 007 updated to DONE

## STOP conditions

Stop and report back (do not improvise) if:

- The `.stage` render block in `App.tsx` doesn't match the "Current state"
  excerpt (the file drifted — line numbers or structure differ materially).
- `GitBranch` is not an exported member of `iconoir-react` in this repo's
  installed version. (Fallback if you must proceed: replace the `<GitBranch …/>`
  element with the text glyph `⎇` and drop the icon import — but report that you
  did so.)
- `PlanMeta` in `types.ts` no longer has the `repo`/`branch`/`version`/`sources`
  fields (data model changed since this plan).
- Any existing test in `App.test.tsx` fails after Step 3 — the header is meant
  to be additive and must not change existing behavior.
- A verification command fails twice after a reasonable fix attempt.

## Maintenance notes

For whoever owns this after it lands:

- **Populating the chips is the natural follow-up.** Today nothing writes
  `repo`/`branch`/`version`/`sources` to frontmatter, so most plans show only
  the breadcrumb + status. A future plan could (a) detect the vault's git
  repo/branch and stamp them, or (b) have the generation agent emit them, or
  (c) bump `version` on each revise. The header already consumes all four the
  moment they appear.
- **`sources` parsing is intentionally lenient.** `sourceCount` handles both a
  comma-separated string and a real array because `parse.ts` yields a string
  today. If `parse.ts` is ever upgraded to parse YAML arrays, `sourceCount`
  still works — but revisit the `[`/`]`/quote stripping then.
- **Reviewer focus**: confirm the header sits _outside_ `.stage-scroll` (so it
  stays pinned and doesn't scroll with the document), that it's hidden on the
  welcome/no-plan state, and that the breadcrumb title is not a second `<h1>`
  (it must remain a `<b>` to avoid duplicate-heading a11y issues with the
  document's real H1).
- **Status pill is read-only by design.** If a future change makes it a
  status-changing control, it must write through `onChange`/`writePlan` like
  the task/fork toggles in `PlanDocument` do — don't mutate frontmatter ad hoc.
