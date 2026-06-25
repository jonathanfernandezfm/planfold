# Implementation Plans

Migrated on 2026-06-25 from the prior superpowers / writing-plans format to the
`/improve` handoff-plan format. Execute in the order below unless dependencies
say otherwise. Each executor: read the plan fully before starting, run its
**Drift check** first, honor its STOP conditions, and update your row when done.

Each plan stamps the commit it was written against (its "Planned at" SHA) — the
excerpts reflect the code at that commit, so run the drift check against it
before trusting the "Current state" sections.

## Execution order & status

| Plan | Title | Priority | Effort | Depends on | Status |
|------|-------|----------|--------|------------|--------|
| 001  | Add hover states to "+ New plan" / "+ New folder" | P3 | S | — | DONE |
| 002  | Add dark mode theme support | P2 | M | — | DONE |
| 003  | Select-to-improve: floating "Ask AI" popup on selection | P2 | M | — | DONE |
| 004  | Section hover: top-right "Ask AI" button on every block | P2 | M | 003 | TODO |
| 005  | Settings + Help icon buttons pinned to nav rail bottom | P3 | S | — | DONE |
| 006  | Change a plan's status from the navigation tree | P2 | S | — | DONE |
| 007  | Workspace header: plan info (status, repo, branch, sources) | P2 | M | — | DONE |

Status values: TODO | IN PROGRESS | DONE | BLOCKED (with one-line reason) | REJECTED (with one-line rationale)

## Dependency notes

- **004 requires 003** — it reuses the `AskAiPopover` component, `PlanDocument`'s
  `onAskAi` prop (wired to the App-level `askAi` handler), and the `.block-ask-btn`
  CSS, all of which 003 creates. Do not start 004 until 003 has landed.
- 001 and 002 are independent and can be done in any order (both are low-risk).
  001 introduces no token; 002 introduces a `--hover-bg` token — if 002 lands
  first, 001's `:hover` rules can optionally use `var(--hover-bg)` instead of the
  literal `#F1EEE8` (see 001's maintenance note).
- **005 is independent** (no dependencies). It is UI scaffolding only — two inert
  icon buttons, no behavior wired. It restructures `.rail` into a flex column
  (scroll moves to a new `.rail-body`); if 002 (dark mode) lands first, 005's
  `.rail-foot-btn:hover` can use `var(--hover-bg)` instead of the literal
  `#F1EEE8`. Shares the same `#F1EEE8` hover value as 001's buttons.
- **006 is independent** (no dependencies). Renderer-only: adds a "Status"
  submenu (To do / Doing / Done) to the plan-row context menu in `VaultTree`,
  wired to an `onSetStatus` handler in `App.tsx` that reuses the existing
  `withStatus` mutation + `writePlan` — no IPC/main-process changes.

## Tooling

This project uses **npm** (the lockfile is `package-lock.json`; there is no
`pnpm-lock.yaml`). Verification commands across all plans:
`npm run typecheck`, `npm test`, `npm run build`, `npm run dev`. Run from the
repo root `E:\development\projects\planfold`. (Earlier revisions of this file
said "pnpm" — that was incorrect; plans 001–005 that mention `pnpm` should be
read as the `npm` equivalents.)

## Completed (archive)

These plans were executed before this index existed. Their bodies remain in
`docs/plans/old/` in their original format for historical reference — they were
**not** rewritten into the handoff template (already shipped).

| Date | Plan | Status |
|------|------|--------|
| 2026-06-24 | Core plan format and vault (`old/2026-06-24-planfold-core-plan-format-and-vault.md`) | DONE |
| 2026-06-24 | App shell and renderer (`old/2026-06-24-planfold-app-shell-and-renderer.md`) | DONE |
| 2026-06-24 | Agent streaming and live activity (`old/2026-06-24-planfold-agent-streaming-and-live-activity.md`) | DONE |
| 2026-06-24 | Polish: config editing & organize (`old/2026-06-24-planfold-polish-config-editing-organize.md`) | DONE |
| 2026-06-25 | UI polish: composer, editing, tree (`old/2026-06-25-planfold-ui-polish-composer-editing-tree.md`) | DONE |
| 2026-06-25 | Fixes: cancel idempotency, runId filter, double-save, stderr, vault guards (`old/2026-06-25-fix-cancel-idempotency-runid-filter-double-save-stderr-vault-guards.md`) | DONE |
| 2026-06-25 | UI component library (`old/2026-06-25-ui-component-library.md`) | DONE |
| 2026-06-25 | Radix primitives migration (`old/2026-06-25-radix-primitives-migration.md`) | DONE |
| 2026-06-25 | Renderer scroll and hover block (`old/2026-06-25-renderer-scroll-and-hover-block.md`) | DONE |
| 2026-06-25 | Vault tree view redesign (`old/2026-06-25-vault-tree-view-redesign.md`) | DONE |
| 2026-06-25 | UI sans font: Inter → Hanken Grotesk (`old/2026-06-25-ui-sans-font-hanken-grotesk.md`) | DONE |

## Findings considered and rejected

None — this index was migrated from existing hand-written plans, not produced by
a fresh `/improve` audit. A future `/improve` run that audits the codebase should
record rejected findings here so they aren't re-audited.
