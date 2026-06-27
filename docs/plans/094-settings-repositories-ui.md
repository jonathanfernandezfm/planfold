# Plan 094 — Settings Repositories UI fixes

## Context

The Settings → Repositories section has two small UX issues:

1. The "Add repository…" button sits in a right-hand side column next to the
   repository list, which is inconsistent with other sections that always lead
   with a primary action above the content area.

2. The branch picker (`SingleSelect`) inside each `RepoCard` has no height cap.
   A repo with many branches (e.g. a large monorepo) causes the dropdown to
   overflow off-screen.

## Changes

### Change 1 — Move "Add repository…" button above the list

Restructure `RepositoriesSection` in
`src/renderer/src/components/settings/SettingsView.tsx` so the "Add repository…"
`Button` appears **above** the repository list (or empty-state message), not in a
side column. The heading and paragraph remain unchanged.

Before (two-column flex with button on the right):
```tsx
<div className="flex items-stretch gap-7 border-b ...">
  <div className="min-w-0 flex-1">{/* list or empty state */}</div>
  <div className="shrink-0"><Button>Add repository…</Button></div>
</div>
```

After (vertical stack with button first):
```tsx
<div className="flex flex-col gap-3 border-b ...">
  <div><Button>Add repository…</Button></div>
  {repos.length === 0 ? <EmptyState /> : <RepoList />}
</div>
```

### Change 2 — Scrollable branch dropdown

1. Add an optional `contentClassName?: string` prop to `SingleSelectProps` in
   `src/renderer/src/ui/SingleSelect.tsx` and forward it to `DropdownMenuContent`.

2. In `RepoCard`'s branch `SingleSelect` (SettingsView.tsx), pass
   `contentClassName="max-h-[280px] overflow-y-auto"` so the branch list scrolls
   within a fixed maximum height.

## Files in scope

- `src/renderer/src/components/settings/SettingsView.tsx`
- `src/renderer/src/ui/SingleSelect.tsx`
- `src/renderer/src/ui/SingleSelect.test.tsx` (new test for `contentClassName`)
- `docs/plans/094-settings-repositories-ui.md` (this file)
- `docs/plans/README.md` (one row added)

## Verification steps

From the worktree root:
```
pnpm typecheck
pnpm test
pnpm build
```

All three must pass with no errors.

## Scope constraints

Out of scope: Composer, App.tsx, WorkspaceHeader, repos data model, useSettings
internals, any other settings sections.
