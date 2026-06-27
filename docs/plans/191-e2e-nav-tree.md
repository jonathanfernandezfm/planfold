# Plan 191 — E2E Tests: Navigation Tree (VaultTree CRUD, context menus, folders, inline rename, delete confirm)

**Planned at:** `a68dc93`
**Status:** DONE

## Goal

Add a comprehensive Playwright E2E spec (`tests/e2e/nav-tree.spec.ts`) that
exercises the full VaultTree navigation component: plan listing, folder
expand/collapse, plan context menus (status change, duplicate, rename, delete
confirmation), folder affordances (new folder, new plan in folder), and the
rail "New plan" button.

## Context

Plan 190 (DONE — PR #107) delivered the shared E2E harness: the
`prepareVault()` utility, the `test`/`app`/`window` fixtures, the selectors
module, and a seeded vault with 6 plans (4 root + 2 in `Backend/`).

Plan 191 is one of five parallel section agents (191–195) that build feature
specs on top of that harness. It owns the VaultTree component exclusively.

## Files created / modified

### New files

| Path | Purpose |
|---|---|
| `tests/e2e/nav-tree.spec.ts` | E2E spec — 11 scenarios covering VaultTree CRUD + UX |
| `docs/plans/191-e2e-nav-tree.md` | This plan document |

### Modified files

| Path | Change |
|---|---|
| `docs/plans/README.md` | Add plan 191 row |

### data-testid additions

No new `data-testid` attributes were required. All assertions rely on:
- Existing `data-testid` attributes already in `VaultTree.tsx`:
  `plan-row`, `folder-group`, `folder-row`, `folder-count`,
  `generating-indicator`
- ARIA roles and labels (`button`, `dialog`, aria-label)
- Placeholder text (`Folder name`)
- Visible text content

## Scenarios covered

| # | Scenario | Assertion |
|---|---|---|
| 1 | Tree renders all 6 seeded plans | All 6 titles visible; `allPlanRows` count = 6 |
| 1b | Backend folder present with count 2 | `folderCountByName` text = "2"; 1 folder group |
| 2 | Clicking a plan-row opens it | H1 in document pane matches title |
| 2b | Clicking another plan switches pane | `<main>` contains new title |
| 3 | Folder expand/collapse | Backend plans hidden after collapse; localStorage `planfold.collapsedFolders` contains "Backend"; plans reappear after expand |
| 4 | Plan context menu items present | Status, Duplicate, Copy path, Reveal in file manager, Export…, Rename, Delete all visible |
| 4b | Status submenu options | To do, Doing, Done visible in submenu |
| 5 | Set status via context menu | `[aria-label="done"]` span appears on row after selecting Done |
| 6 | Duplicate | `"<title> copy"` row appears; plan count = 7 |
| 7 | Inline rename | Input appears inside `plan-row`; Enter commits; row title updates; old title gone |
| 8 | Delete → cancel | Dialog appears; Cancel keeps the row |
| 8b | Delete → confirm | Delete button in dialog removes the row; count back to 6 |
| 9 | New folder button | Inline input with placeholder "Folder name"; Enter creates the folder row |
| 10 | Folder ctx → "New plan in this folder" | Backend count badge increments to 3; "Untitled plan" row appears; plan opens in pane |
| 11 | Rail "New plan" button | New-plan placeholder text visible; previously opened plan's H1 gone |

### Drag-and-drop (onMove) — deliberately omitted

HTML5 `dragTo()` in Playwright/Electron is unreliable for `dataTransfer.getData()`-based drop targets. The `onMove` handler is exercised by VaultTree's Vitest unit tests. This omission is documented in a comment in the spec file.

## Verification

```
pnpm install
pnpm typecheck
pnpm build
pnpm exec playwright test --list   # must enumerate nav-tree.spec.ts
pnpm test:e2e                      # exits 0 (SKIP on Windows PW≤1.61)
pnpm test                          # Vitest — must stay green
```

## Done criteria

- [x] `pnpm typecheck` exits 0
- [x] `pnpm build` exits 0
- [x] `pnpm exec playwright test --list` enumerates `nav-tree.spec.ts`
- [x] `pnpm test:e2e` exits 0 (SKIP on Windows, passes on CI)
- [x] `pnpm test` (Vitest) exits 0 — no unit tests broken
- [x] No new data-testid attributes added (all assertions use existing stable selectors)
- [x] Spec imports only from `./support/fixtures`, `./support/selectors`, `./support/vault`, and `@playwright/test`
- [x] No edits to `tests/e2e/support/**` or `tests/e2e/workspace.spec.ts`
- [x] PR opened against `advisor/190-e2e-foundation`

## Maintenance notes

- If the VaultTree "New folder" button aria-label changes, update the
  `page().getByRole('button', { name: 'New folder' })` selector.
- If the delete-confirmation dialog title format changes (currently
  `Delete "${title}"?`), update the `getByText` assertion in scenario 8.
- If plan 153 (confirmation dialog) is ever changed to a toast/undo pattern,
  replace scenarios 8/8b with the new interaction.
- Status indicator: the `rstat` span carries `aria-label={e.status}`. If this
  attribute is removed or renamed, update scenario 5's `[aria-label="done"]`
  assertion to whatever the new stable selector becomes.
- When the Windows/Playwright incompatibility is resolved (Playwright ≥1.62
  or compatible Electron), remove the `SKIP_WINDOWS_INCOMPAT` block and the
  `test.skip()` call at the top of the spec.
