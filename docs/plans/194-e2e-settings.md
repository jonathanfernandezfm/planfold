# Plan 194 — E2E tests: Settings view

**Planned at**: `a68dc93`  
**Priority**: P2  
**Effort**: M  
**Depends on**: 190 (E2E foundation — PR #107)

## Goal

Add `tests/e2e/settings.spec.ts` covering the full Settings view on top of the
foundation harness shipped in Plan 190. All tests use the same static-skip
pattern for the Windows/Playwright 1.61 incompatibility so `pnpm test:e2e`
exits 0 on all platforms; tests run green on CI (Linux + compatible Playwright).

## Scenarios covered

| # | Scenario | Key assertion |
|---|----------|---------------|
| 1 | Open Settings via `settingsButton` / `openSettings()` | Back button visible; clicking it reveals plan tree |
| 2 | Section nav — 10 non-stub items (General, Account, About, Appearance, Providers, Models & generation, Default context, Repositories, Statistics, Developer) | Each `<h2>` heading renders after clicking the nav label |
| 3 | Section nav — 2 stub items (Integrations, Experimentals) | `<h3>Coming soon</h3>` renders + "This section is planned…" copy |
| 4 | Appearance / theme toggle | Open the Theme `SingleSelect` dropdown → "Dark" → `document.documentElement.dataset.theme === 'dark'`; switch to "Light" → `dataset.theme === ''` |
| 5 | Statistics counts | Navigate to Statistics; wait for "Total plans" card; assert 6/todo=2/doing=2/done=2 from seed vault |
| 6 | Account controls | Profile name + email textboxes and avatar color radiogroup are visible |
| 7 | About — version | `v0.0.1` visible |
| 8 | General — vault path / Change button | "Change…" button visible; "No vault selected." is absent (app booted with seed vault) |

## Implementation notes

- File: `tests/e2e/settings.spec.ts`
- Follows the `workspace.spec.ts` pattern exactly: static Windows-incompat skip
  guard + `beforeAll`/`afterAll` around a single shared app instance.
- No new `data-testid` attributes added; all selectors use ARIA roles, labels,
  and visible text per the selector policy.
- `SingleSelect` renders as a Radix `DropdownMenu` (not radio buttons), so the
  theme test opens the dropdown and picks a `menuitem`.
- Theme DOM effect is verified by `page.evaluate(() => document.documentElement.dataset.theme)`.
- Statistics counts rely on `orderedStatuses` capitalizing labels: "Todo", "Doing", "Done".
- The `goBackToWorkspace()` helper navigates back between tests so each test
  starts from the workspace.

## Verification

```
pnpm typecheck   # pass (no errors)
pnpm build       # pass (all bundles built)
pnpm exec playwright test --list  # shows 18 settings tests
pnpm test:e2e    # 27 skipped (Windows incompat), exit 0
pnpm test        # 98 passed (no regressions)
```
