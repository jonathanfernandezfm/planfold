---
id: 095
title: Composer repository context selection with per-plan branches
status: in-progress
planned-at: 3eb62b3
---

# Plan 095 — Composer repository context selection with per-plan branches

## Context

Plan 132 landed repository management (the `RepoRef` type, settings store,
`useSettings().settings.repositories`, and the `listBranches` IPC). This plan
builds the composer-side UX on top of that foundation:

1. **Part A — Composer**: replace the generic "+ Context" folder picker with a
   "Repositories" dropdown that toggles `settings.repositories` into a
   `selectedRepos` list. Selected repos appear as inline chips to the right of
   the effort `SingleSelect`; each chip lets the user override the branch for
   this planning session only. The `ComposerConfig` type switches from
   `contextDirs: string[]` to `repos: RepoRef[]`.

2. **Part B — App.tsx wiring**: `attachedReposRef` becomes a per-path `Map` so
   create and revise don't cross-talk. The persist effect now writes `meta.repos`
   for both `create` and `edit` modes. `submitComposer` derives `contextDirs`
   from the selected repos' paths and records the selection per-path for both
   modes. A `composerInitialRepos` memo seeds the composer from the open plan's
   `meta.repos` on first load.

3. **Part C — WorkspaceHeader chips**: the alias and branch in each repo chip are
   rendered as two visually distinct tokens separated by a thin divider, while
   plain-alias chips stay compact.

## Steps

1. Create worktree and branch `advisor/095-composer-repo-context`.
2. Write plan doc (`docs/plans/095-composer-repo-context.md`) and append row to
   `docs/plans/README.md`.
3. Implement Part A — `src/renderer/src/components/Composer.tsx`.
4. Implement Part B — `src/renderer/src/App.tsx`.
5. Implement Part C — `src/renderer/src/components/WorkspaceHeader.tsx`.
6. Update tests:
   - `src/renderer/src/components/Composer.test.tsx`
   - `src/renderer/src/components/WorkspaceHeader.test.tsx`
7. Run `pnpm typecheck && pnpm test && pnpm build`.
8. Commit, push, open PR.

## Verification

```
pnpm typecheck   # must pass with 0 errors
pnpm test        # all tests green
pnpm build       # electron-vite build must succeed
```

## Files in scope

- `src/renderer/src/components/Composer.tsx`
- `src/renderer/src/App.tsx`
- `src/renderer/src/components/WorkspaceHeader.tsx`
- `src/renderer/src/components/Composer.test.tsx`
- `src/renderer/src/components/WorkspaceHeader.test.tsx`
- `docs/plans/095-composer-repo-context.md` (this file)
- `docs/plans/README.md` (one row added)

## Out of scope

`useSettings.ts`, `repos.ts`, SettingsView, UI primitives, main/preload.
