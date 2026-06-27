# Plan 132 — Repositories as context + branch selection

**Planned at:** commit `4d6edbc`, 2026-06-27 · **Priority:** P2 · **Effort:** L · **Risk:** MED · **Depends on:** —

## Why

Planfold generates plan documents from whatever context is attached to a run, but
the only way to point it at a codebase today is the generic "Default context"
folders list. Developers think in **repositories** and **branches**, not folders.
This plan makes repositories a first-class context source: add git repositories
by name, **select a branch per repo**, attach them as generation context, and
**record them in the generated plan's frontmatter**, surfaced as chips in the
workspace header. Multiple repositories are supported.

### Honesty note (load-bearing)

Planfold reads each repository at its **current working-tree state on disk**. The
selected branch is a **recorded / intended branch label** — Planfold does **NOT**
check out, switch, or otherwise mutate branches on disk. This is stated plainly in
the Settings copy and reproduced here so it is never mis-implemented as a
checkout. The branch label is metadata that travels with the plan (and a reminder
to the human of which branch the plan was authored against); the actual code read
by the agent is whatever is currently checked out in that repository.

## Stack / conventions (match these)

- Electron 31 + React 18 + TypeScript + Tailwind v4 + Vitest. Package manager is **pnpm**.
- **All styling MUST be Tailwind utilities in JSX.** Do NOT edit `global.css`, do
  NOT add `dark:` variants (dark mode is handled by the token layer). Reuse tokens
  only: `text-ink`, `text-ink-soft`, `text-accent`, `text-danger`, `bg-card`,
  `bg-subtle`, `bg-accent-soft`, `bg-hover`, `border-line`, `font-read`,
  `font-ui`, `font-mono`. Icons from `iconoir-react` (`GitBranch` is already used
  in `WorkspaceHeader.tsx`).
- Path aliases: `@shared` → `src/shared`, `@ui` → `src/renderer/src/ui`.
- Tests are co-located `*.test.ts(x)`; `.tsx` uses jsdom.
- IPC pattern: add channel to the `IPC` map + `PlanfoldApi` in `src/shared/ipc.ts`,
  expose in `src/preload/index.ts`, handle in `src/main/index.ts`.

## Current state (at `4d6edbc`)

- `src/shared/ipc.ts` defines `PlanfoldApi` + the `IPC` channel map. `pickDirectory`
  exists and is used by the Default-context section.
- `src/main/index.ts` validates `contextDirs` as absolute paths (`index.ts:127-130`).
  `assertString` + `requireVault` helpers live there.
- `src/renderer/src/settings/useSettings.ts` — `Settings` store
  (`useSyncExternalStore` + `localStorage['planfold.settings']`). `mergeSettings`
  deep-merges `providers`; other fields default on `?? []`.
- `src/renderer/src/components/settings/SettingsView.tsx` — `SectionId` union +
  `NAV` groups (General / Preferences / Advanced); each section is a local
  function component. The Providers cards use `rounded-2xl border border-line
  bg-card p-4`. `SingleSelect` is imported from `@ui`.
- `src/renderer/src/components/WorkspaceHeader.tsx` — renders `meta.repo` (string
  chip) and `meta.branch` (chip with `GitBranch`). `chip` is a shared className.
- `src/renderer/src/App.tsx` — `submitComposer` (~321) builds `contextDirs`
  (vault-dir fallback when empty); the done-save effect (~162–230) writes
  `gen.raw` to `generatingPath`. Edit/revise runs go through `pendingEditRef`.
- `src/shared/plan-format/parse.ts` — **`parseFrontmatter` only parses flat
  `key: value` lines** (no YAML arrays); `serialize.ts`'s `stringifyFrontmatter`
  emits `key: ${v}` per entry. An array value would NOT round-trip. See the
  Deviations section for the chosen storage shape.

## Data model

- `RepoRef = { id: string; path: string; alias: string; branch: string | null }`,
  defined in `src/renderer/src/repos.ts` and imported by `useSettings.ts` and the
  Settings section. (`useSettings` re-exports `RepoRef` for consumers.)
- `useSettings.ts`: add `repositories: RepoRef[]` to `Settings`;
  `DEFAULT_SETTINGS.repositories = []`; `mergeSettings` →
  `repositories: Array.isArray(stored.repositories) ? stored.repositories : []`.

## Main process — branch listing

**`src/main/repos.ts`** (+ `repos.test.ts`):

- `listLocalBranches(repoPath: string, runner?: GitRunner): Promise<string[]>`:
  - validate `repoPath` is absolute (`path.isAbsolute`) and exists (`fs.existsSync`);
    throw a clear `Error` otherwise.
  - verify it is a git repo via `git -C <path> rev-parse --git-dir` (rejects →
    throw `Not a git repository: <path>`).
  - run `git -C <path> branch --list` and parse the output.
- `parseBranchList(output: string): string[]` — pure helper: split on newlines,
  strip a leading `*` (current-branch marker) and surrounding whitespace, drop
  empty lines and detached-HEAD lines (`(HEAD detached …)`).
- `currentBranch(repoPath: string, runner?: GitRunner): Promise<string | null>` —
  `git -C <path> branch --show-current` (empty/detached → `null`).
- `GitRunner = { run(repoPath: string, args: string[]): Promise<string> }` is the
  injectable seam (default impl uses `child_process.execFile('git', ...)` **without**
  a shell, mirroring how `runner.ts`/`cli-detect.ts` inject the spawn seam). Tests
  pass a fake runner.

IPC: `repos:listBranches` → `listBranches(path: string): Promise<string[]>`. Add
to the `IPC` map + `PlanfoldApi` + preload + `src/main/index.ts` handler.
**Validate**: `assertString(path)` and `path.isAbsolute(path)` (matches the
`contextDirs` absolute check at `index.ts:127-130`). Do NOT require inside-vault
(repositories are external by design).

## Renderer — Settings → Repositories section

`SettingsView.tsx`:

- Add `'repositories'` to `SectionId`; add a nav item in the **Preferences**
  group (after Default context) using the `GitBranch` icon (already importable).
- New `RepositoriesSection` local component:
  - Empty state: "Add git repositories to use as planning context. Selecting a
    branch is recorded with generated plans."
  - Sub-note (honesty copy): "Planfold reads the working tree as-is; the branch
    is recorded for reference and is not checked out."
  - For each `RepoRef`: a card (`rounded-2xl border border-line bg-card p-4`)
    showing the alias, the path (mono, `break-all`), a **branch `SingleSelect`**
    populated from `await window.planfold.listBranches(path)` (fetch on mount;
    show "Checking…" while loading; show "Not a git repository" text on error),
    and a remove `Button variant="ghost"`. Editing the branch updates
    `settings.repositories` via `update`.
  - "Add repository…" `Button` → `window.planfold.pickDirectory()` → on pick,
    `await listBranches(dir)` → push a new `RepoRef` `{ id: crypto.randomUUID(),
    path: dir, alias: basename(dir), branch: branches[0] ?? null }` via `update`.

## Renderer — generation wiring + frontmatter

`App.tsx`:

- On starting a **create** generation (`submitComposer`, ~321), include repo paths
  in `contextDirs`: the selected repos' `path`s appended to the existing context
  dirs (vault dir remains the fallback when no dirs at all). Record the
  `RepoRef[]` used for the in-flight create run in a ref
  (`attachedReposRef.current`).
- In the **done-save effect** (~162–230), for a **create** run only: before
  `writePlan(target, gen.raw)`, if `attachedReposRef.current` is non-empty, set
  `meta.repos` on the parsed plan and re-serialize via `parsePlan`/`serializePlan`
  (the same round-trip `onSetStatus` already performs). Use the rewritten string
  for **both** `writePlan` and `setRaw` so the header shows the chips. Clear the
  ref after writing.
- **Revise / edit runs**: repos are still attached as `contextDirs` (read access)
  but do **NOT** rewrite frontmatter (out of scope).

### Frontmatter storage shape (deviation from a naive YAML array)

Because `parseFrontmatter` only parses flat `key: value` lines (no YAML arrays),
`meta.repos` is stored as a **single comma-separated string**, e.g.
`repos: api@main, web@staging`. `WorkspaceHeader` normalizes the value at the
read boundary: an array is used as-is; a non-empty string is split on `,` and
trimmed; otherwise no chips. This round-trips cleanly through `parsePlan`/
`serializePlan` with no plan-format grammar change.

## Renderer — WorkspaceHeader chips

`WorkspaceHeader.tsx`: extend the existing `meta.repo`/`meta.branch` chips to also
render multiple repo chips from `meta.repos` (normalized as above). Each entry is
either `alias` (plain chip) or `alias@branch` (chip with the `GitBranch` icon,
splitting alias/branch). Keep the header `overflow-hidden`. The single-repo
`meta.repo`/`meta.branch` path stays as-is.

## Files in scope

- `src/main/repos.ts` (+ `repos.test.ts`) — **new**.
- `src/shared/ipc.ts` — `listBranches` on `PlanfoldApi` + `IPC`.
- `src/preload/index.ts` — expose `listBranches`.
- `src/main/index.ts` — `repos:listBranches` handler.
- `src/renderer/src/repos.ts` — **new**, `RepoRef` type.
- `src/renderer/src/settings/useSettings.ts` (+ existing test) —
  `repositories` field + round-trip; update the legacy-migration `toEqual`.
- `src/renderer/src/components/settings/SettingsView.tsx` (+ test) —
  `RepositoriesSection` + nav item.
- `src/renderer/src/components/WorkspaceHeader.tsx` (+ test) — multi-repo chips.
- `src/renderer/src/App.tsx` — create-run repo attachment + frontmatter write.

## Files explicitly OUT of scope

- `src/shared/plan-format/**` — no grammar changes (see deviation note).
- `global.css`, `tailwind.css`, tokens — no CSS/token changes.
- Checking out / switching branches on disk. Remote branch listing. Per-plan repo
  overrides. Auth for private remotes. Removing the existing "Default context"
  folders section.

## Steps

1. **Main: `src/main/repos.ts`** + unit tests (inject runner; pure
   `parseBranchList`; non-repo throws; missing path throws).
2. **IPC**: `src/shared/ipc.ts` (`listBranches`), `src/preload/index.ts`,
   `src/main/index.ts` handler with absolute-path validation.
3. **Settings store**: `src/renderer/src/repos.ts` (`RepoRef`);
   `useSettings.ts` `repositories` field + merge; update the existing legacy
   migration test's full-object expectation.
4. **Settings UI**: `RepositoriesSection` + nav item in `SettingsView.tsx`;
   extend `SettingsView.test.tsx`.
5. **Generation wiring**: `App.tsx` `attachedReposRef`, context-dir append in
   `submitComposer`, frontmatter write in the done-save effect.
6. **Header chips**: `WorkspaceHeader.tsx` normalization + chips; new
   `WorkspaceHeader.test.tsx`.
7. Update `docs/plans/README.md` (one row + one dependency note).

## Verification (run from the worktree root with pnpm)

1. `pnpm install --frozen-lockfile`.
2. `pnpm typecheck` → no errors.
3. `pnpm test` → all green, including the new tests.
4. `pnpm lint` → clean.
5. `pnpm build` → succeeds.

## Done criteria (machine-checkable)

- `parseBranchList('* main\n  develop\n')` → `['main', 'develop']`.
- `listLocalBranches('/does/not/exist')` rejects; a non-repo dir rejects with
  "Not a git repository".
- Settings → Repositories renders the empty state, adds a repo via
  `pickDirectory` + `listBranches`, persists to `settings.repositories`.
- A create run with attached repos writes `repos: …` into the plan's frontmatter
  and the header renders one chip per repo.
- `pnpm typecheck`, `pnpm test`, `pnpm lint` all pass.

## Test plan

- `src/main/repos.test.ts` — `parseBranchList` cases; injected-runner happy path;
  non-repo throws; missing path throws.
- `src/renderer/src/settings/useSettings.test.tsx` — `repositories` default +
  round-trip (and update the legacy-migration full-object assertion).
- `src/renderer/src/components/settings/SettingsView.test.tsx` — Repositories
  empty state; Add triggers `pickDirectory` + `listBranches`; branch `SingleSelect`
  reflects fetched branches; remove updates settings.
- `src/renderer/src/components/WorkspaceHeader.test.tsx` — renders multiple repo
  chips from `meta.repos`.

## Deviations / maintenance notes

- **Frontmatter storage shape**: stored as a comma-separated string
  (`repos: a@main, b@dev`), not a YAML array, because `parseFrontmatter` does not
  parse YAML lists and an array would not round-trip. If a future plan teaches
  `parseFrontmatter` real YAML list parsing, migrate `meta.repos` to a real array
  and drop the string-split normalization in `WorkspaceHeader` (keep the array
  branch as a no-op compat path for one release).
- Branch is a label only — never checked out. If real branch switching becomes a
  product goal, it is a separate, larger plan (main-process git mutation + safety).
- Repositories are validated as absolute paths but are NOT required to be inside
  the vault — they are external context by design.

## STOP conditions

- Cited code doesn't match reality (drift since `4d6edbc`).
- `git branch --list` parsing proves inconsistent across platforms (it is stable;
  if an injected test contradicts, reconsider parsing, don't improvise wildly).
- A verification command fails twice after a reasonable fix.
- The change requires touching out-of-scope files.
