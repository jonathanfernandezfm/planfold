# Plan 192 — E2E tests: plan document rendering, prose editing, Ask AI

**Planned at:** `a68dc93`
**Status:** DONE — PR #108

## Goal

Write Playwright E2E tests (spec file `tests/e2e/plan-document.spec.ts`) that
cover plan document rendering (all block kinds), prose editing and persistence,
markdown shortcuts via Tiptap, task checkbox states, and both Ask AI entry
points (section scope and selection scope). Builds on the foundation from
plan 190 (PR #107).

## Motivation

Plan 190 delivered the E2E harness and a workspace proof spec. The document
rendering and editing surface — `PlanDocument`, `BlockShell`, `ProseEditable`,
`AskAiPopover`, `SelectionAsk`, `WorkspaceHeader` — has no automated E2E
coverage. This plan closes that gap before the component API stabilizes further.

## Spec file

`tests/e2e/plan-document.spec.ts`

## Scenarios covered

| # | Scenario | Key assertions |
|---|---|---|
| 1 | Block rendering — richest seed plan | All block kinds (fork, diagram, callout, tasks, code, prose) visible with exact seed strings |
| 2 | WorkspaceHeader — title + status pill | `<b>` title in topbar; status button contains "Doing"; change to Done updates pill |
| 3 | Prose editing persistence | Type unique marker; blur; wait >400 ms; navigate away + back; text still present |
| 4 | Markdown shortcut (Tiptap) | Type `# ` at line start → `<h1>` rendered inside ProseMirror; persists after re-open |
| 5a | Tasks block — checkbox states | `data-state="checked"` / `"indeterminate"` / `"unchecked"` match seed data |
| 5b | Tasks block — toggle | Click unchecked → indeterminate |
| 6a | Ask AI section — reveal | Hover block-shell → Ask AI button visible |
| 6b | Ask AI section — submit | Click button → popover opens; fill textarea; Send → popover closes; fake run resolves |
| 7a | Ask AI selection — appear | Triple-click prose → floating "Ask AI to change selection" button appears |
| 7b | Ask AI selection — submit | Click button → popover opens; fill + Send → popover closes; fake run resolves |

## Files created

| Path | Purpose |
|---|---|
| `tests/e2e/plan-document.spec.ts` | Spec — 9 tests covering all scenarios |
| `docs/plans/192-e2e-plan-document.md` | This plan document |

## Files modified

| Path | Change |
|---|---|
| `docs/plans/README.md` | Added plan 192 row |

## data-testid additions

None. All selectors use ARIA roles, labels, class names stable under
the selector policy (`article.doc`, `.block-shell`, `.prose .editable-inline`,
`.topbar`, `.streaming-plan-view`, `getByRole`, `getByPlaceholder`).

## Selector strategy

- `article.doc` — the `<article>` in `PlanDocument` (has `className="doc …"`)
- `.block-shell` — the wrapper div in `BlockShell` (has `className="block-shell …"`)
- `.prose .editable-inline` — `div.prose` wrapper + `editorProps.attributes.class="editable-inline"` on the Tiptap ProseMirror div
- `.topbar` — the `WorkspaceHeader` outer div (has `className="topbar …"`)
- `.streaming-plan-view` — present when a run is in-flight (used as an OR fallback in Ask AI tests)
- ARIA: `getByRole('button', { name: /Status:.*Change status/i })`, `getByRole('checkbox', { name: '…' })`, `getByRole('option', { name: '…' })`, `getByPlaceholder('Ask AI to change this…')`

## Windows skip

Same static-detection pattern as `workspace.spec.ts` — Playwright ≤1.61 +
Electron 31 on Windows skips the entire file. CI runners with Playwright ≥1.62
run all tests green.

## Verification commands

```
pnpm install
pnpm typecheck
pnpm build
pnpm exec playwright test --list   # must show plan-document.spec.ts
pnpm test:e2e                      # SKIP on Windows, exit 0
pnpm test                          # Vitest unit tests unaffected
```

## Done criteria

- [x] `pnpm typecheck` exits 0
- [x] `pnpm test` (Vitest) exits 0
- [x] `pnpm build` exits 0
- [x] `pnpm exec playwright test --list` enumerates plan-document.spec.ts
- [x] `pnpm test:e2e` exits 0 (SKIP on Windows is accepted)
- [x] All 9 scenarios written with real assertions
- [x] No existing `tests/e2e/support/**` files modified
- [x] No `workspace.spec.ts` modified
- [x] PR opened against `advisor/190-e2e-foundation` (base) — PR #108

## Maintenance notes

- If `ProseEditable` changes its DOM structure (`.prose` wrapper or `editable-inline`
  class), update the `.prose .editable-inline` selector in this spec.
- If `BlockShell` changes the hover-reveal CSS (currently Tailwind `group-hover`),
  the `hover()` + `getByRole('button', { name: 'Ask AI to change this section' })`
  chain still works as long as the `aria-label` is preserved.
- If `WorkspaceHeader`'s `SingleSelect` changes the status dropdown from `role="option"`
  to another role, update the option locator in scenario 2.
- The prose-editing persistence test (scenario 3) relies on the 400 ms debounced
  write in `App.tsx:scheduleWrite`. If that delay changes, adjust the `waitForTimeout`
  call accordingly (current: 700 ms to give 300 ms margin).
- The Tiptap `# ` heading shortcut is provided by `StarterKit`'s heading input rule.
  If the prose extensions change, verify the shortcut still fires before H1 assertion.
