# Plan 195 — E2E tests: dialogs & palettes

**Status:** DONE — PR #<pending>
**Priority:** P2
**Effort:** M
**Depends on:** 190 (E2E foundation — PR #107)
**Planned at:** a68dc93 (HEAD of `advisor/190-e2e-foundation` at branch creation)

---

## Goal

Add a Playwright E2E spec (`tests/e2e/dialogs-palettes.spec.ts`) covering all
interactive dialogs and palettes in the Planfold workspace:

- Help dropdown menu
- Quick Open palette (Cmd/Ctrl-K)
- Keyboard Shortcuts dialog
- Changelog dialog (offline state)
- Feedback dialog (form rendering + submit-blocked-when-empty)
- Exclusive modal coordination (plan 145 behavior)
- Announcement banner absent in offline/default state

---

## Spec file

`tests/e2e/dialogs-palettes.spec.ts`

---

## Scenarios covered

| # | Scenario | Key assertion |
|---|----------|---------------|
| 1a | Help dropdown opens | menu has "Keyboard shortcuts", "Documentation", "Changelog", "Feedback" items |
| 1b | Help dropdown has version footer | text matching `/Planfold v/` visible in menu |
| 2a | Quick Open opens on Ctrl/Cmd-K | `getByPlaceholder('Search plans…')` visible; listbox present |
| 2b | Quick Open filters results | typing "dark mode" reduces options to < 6 seed titles |
| 2c | Quick Open navigates on Enter | palette closes; `main` contains plan title |
| 2d | Quick Open closes on Escape | input not visible |
| 2e | Quick Open result clickable | clicking first option closes palette + navigates |
| 3a | Keyboard Shortcuts opens via Help | dialog visible; heading + shortcut rows + `<kbd>` elements present |
| 3b | Keyboard Shortcuts opens via shortcut | Ctrl/Cmd+/ opens dialog |
| 4  | Changelog opens; shows offline state | heading "Changelog" visible; "No changelog available offline" or loading text |
| 5  | Feedback form renders + empty submit blocked | category select, message textarea, Submit disabled when empty; enabled after filling |
| 6a | Exclusive modal: Quick Open → Shortcuts | Quick Open closes when Shortcuts is opened |
| 6b | Exclusive modal: Shortcuts → Quick Open | Shortcuts closes when Quick Open is opened |
| 7  | Announcement banner absent offline | `[role="status"][aria-live="polite"]` not visible |

---

## Selector strategy

All selectors use ARIA roles, labels, placeholder text, or visible text — no
Tailwind class assertions. No new `data-testid` attributes were added; the
existing `[role="status"][aria-live="polite"]` on `AnnouncementBanner` suffices
for scenario 7.

---

## Windows skip

All tests in this file use the same static Windows/Playwright-1.61 incompatibility
detection as `workspace.spec.ts`. The file skips cleanly on Windows with Playwright
≤1.61; CI runners with Playwright ≥1.62 or non-Windows runners run the full suite.

---

## Drift check

Before trusting this plan, verify the branch is still based on `advisor/190-e2e-foundation`:

```sh
git log --oneline advisor/190-e2e-foundation..HEAD
```

Key files read during plan authoring:
- `src/renderer/src/App.tsx` — `openModal`, `quickOpen`/`shortcutsOpen`/`changelogOpen`/`feedbackOpen` state, `useKeyboardShortcuts` wiring, Help dropdown structure
- `src/renderer/src/components/QuickOpen.tsx` — placeholder text, listbox aria-label
- `src/renderer/src/components/KeyboardShortcutsDialog.tsx` — DialogTitle "Keyboard shortcuts"
- `src/renderer/src/components/ChangelogDialog.tsx` — DialogTitle "Changelog", offline empty message
- `src/renderer/src/components/FeedbackDialog.tsx` — DialogTitle "Send feedback", field ids, disabled logic
- `src/renderer/src/config/AnnouncementBanner.tsx` — `role="status"` `aria-live="polite"`
- `src/renderer/src/config/useRemoteConfig.ts` — default state `announcement: null`
- `src/renderer/src/shortcuts/registry.ts` — shortcut bindings (Ctrl/Cmd+K, Ctrl/Cmd+/)
- `tests/e2e/support/fixtures.ts`, `selectors.ts`, `vault.ts` — harness contracts
- `tests/e2e/workspace.spec.ts` — structural template
