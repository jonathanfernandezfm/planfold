# Implementation Plans

Migrated on 2026-06-25 from the prior superpowers / writing-plans format to the
`/improve` handoff-plan format. Execute in the order below unless dependencies
say otherwise. Each executor: read the plan fully before starting, run its
**Drift check** first, honor its STOP conditions, and update your row when done.

Each plan stamps the commit it was written against (its "Planned at" SHA) — the
excerpts reflect the code at that commit, so run the drift check against it
before trusting the "Current state" sections.

> **⚠ Two concurrent planning sessions share this directory.** A **multi-
> provider / Codex feature batch** was written by a separate session (not the
> audit below) — its plans are identifiable by slug: `*-newfolder-input-match-
> button`, `*-help-changelog-item-and-webpage-icons`, `*-provider-registry-
> and-codex-runner`, `*-cli-status-detection`, `*-settings-providers-and-
> composer-picker`. **That batch's numbers are in flux** (the other session
> renumbered them several times during this audit: 010→011→023…); locate those
> plans by slug, and the audit did NOT vet their internals — confirm details
> with that session before executing. Plans **040–052** are the **`/improve`
> audit batch** (bugs, security, tests, DX, perf, and two design spikes), all
> written against commit `c7dd24c` on 2026-06-25 and numbered stably. At audit
> time the working tree had uncommitted changes (modified `App.tsx`,
> `Composer.tsx`, `VaultTree.tsx`, `WorkspaceHeader.tsx`, `global.css`, plus
> new `settings/`, `models.ts`, `version.ts`); the drift check
> `git diff --stat c7dd24c..HEAD -- <paths>` shows committed drift only — also
> eyeball the live file against the excerpt before trusting it. **Two thematic
> overlaps need maintainer reconciliation** (see "Dependency notes" →
> "Cross-batch overlaps").

## Execution order & status

| Plan | Title | Priority | Effort | Depends on | Status |
|------|-------|----------|--------|------------|--------|
| 001  | Add hover states to "+ New plan" / "+ New folder" | P3 | S | — | DONE |
| 002  | Add dark mode theme support | P2 | M | — | DONE |
| 003  | Select-to-improve: floating "Ask AI" popup on selection | P2 | M | — | DONE |
| 004  | Section hover: top-right "Ask AI" button on every block | P2 | M | 003 | DONE |
| 005  | Settings + Help icon buttons pinned to nav rail bottom | P3 | S | — | DONE |
| 006  | Change a plan's status from the navigation tree | P2 | S | — | DONE |
| 007  | Workspace header: plan info (status, repo, branch, sources) | P2 | M | — | DONE |
| 008  | Full-screen Settings page (left section nav + right content) | P2 | M | — | DONE |
| 009  | Help dropdown menu on the nav-rail Help button | P3 | S | 005 | DONE |
| —    | *(concurrent feature batch — 5 plans by slug: newfolder-input, help-changelog, provider-registry-and-codex-runner, cli-status-detection, settings-providers-and-composer-picker; numbers in flux — locate by slug)* | P1–P3 | S–L | see those plans | TODO |
| 040  | Stop tracking build artifacts and agent worktrees (repo hygiene) | P2 | S | — | TODO |
| 041  | Add characterization tests for the main↔renderer IPC seam | P2 | M | — | TODO |
| 042  | Validate IPC paths and arguments at the trust boundary | P1 | S | 041 | TODO |
| 043  | Stop the generation done-save from writing into the wrong plan | P1 | S | — | TODO |
| 044  | Recover the UI when a generation fails to start (+ subscription leak) | P1 | S | — | TODO |
| 045  | Share settings and theme state via a single store | P1 | M | — | TODO |
| 046  | Electron lifecycle: null window on close + drain runs on quit | P2 | S | 041 | TODO |
| 047  | Add a React error boundary | P2 | S | — | TODO |
| 048  | Add a README and expand CLAUDE.md | P2 | S | — | TODO |
| 049  | Add lint, format, and CI gates | P2 | M | 040 | TODO |
| 050  | Reduce streaming render cost (memoize rail, debounce writes) | P3 | M | 043, 044 | TODO |
| 051  | Design spike — multi-backend agent support | P3 | L (spike M) | 041 | TODO |
| 052  | Design spike — seamless app auto-update | P3 | L (spike M) | 046 | TODO |

Status values: TODO | IN PROGRESS | DONE | BLOCKED (with one-line reason) | REJECTED (with one-line rationale)

**Recommended starting point (audit batch)**: P1 bugs/security first —
041 (test baseline) → 042 (security, depends on 041), and 043, 044, 045 in
parallel (all independent). Then 040/046/047/048 for hygiene/resilience/docs,
then 049 (CI). 050 (perf) after 043/044 land. 051/052 are design spikes — pick
up when product direction is decided. The concurrent feature batch (locate by
slug — numbers in flux) can proceed independently but see the cross-batch
overlaps below.

## Dependency notes

### Original 001–009 (shipped)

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
- **009 requires 005** — it wraps the inert Help icon button that 005 created
  (`<Button className="rail-foot-btn" aria-label="Help">` in the rail footer)
  in a Radix `DropdownMenu`. It is UI scaffolding only: three inert items
  (Keyboard shortcuts / Documentation / Feedback) and a "Planfold v…" footer;
  no `onSelect` handlers, no IPC. Introduces a `src/renderer/src/version.ts`
  module as the version source. It does NOT touch the Settings button.
- **008 is independent** (no dependencies). It wires up the inert Settings
  button that 005 added. It introduces a renderer-only `useSettings` store
  (`localStorage['planfold.settings']`) that absorbs the old
  `planfold.genDefaults` default model/effort/context-dirs (read once for
  migration); theme stays in `useTheme` (`planfold.theme`) and the vault path
  stays in main-process config (`planfold.json` via existing IPC). The four
  "Advanced" sections (Developer / Integrations / Account / Experimentals) are
  "Coming soon" stubs — future plans replace them and will need new IPC +
  keychain for API keys / CLIs.

### Concurrent feature batch — NOT authored by the audit (numbers in flux; locate by slug)

- **`*-newfolder-input-match-button`** is independent. Renderer visual fix on
  the New-folder inline input.
- **`*-help-changelog-item-and-webpage-icons`** requires plan 009. Extends the
  Help dropdown 009 created: adds a fourth item (Changelog) and trailing
  webpage-indicator icons. Stays inert.
- **`*-provider-registry-and-codex-runner`** is independent and is the backend
  half of multi-provider support: introduces a `Provider` registry in
  `src/shared`, threads `provider` through `GenerateRequest`, refactors the
  runner to dispatch by provider, and adds Codex as a second provider alongside
  Claude.
- **`*-cli-status-detection`** requires the provider-registry plan — adds IPC
  for "is this CLI installed/logged in?".
- **`*-settings-providers-and-composer-picker`** requires the provider-registry
  and cli-status plans — the renderer UI: a Providers section in Settings, a
  Models & generation picker, and a Composer model dropdown across providers.

### Audit batch 040–052 (from the 2026-06-25 `/improve` audit)

- **040 is independent** and should land early — it gitignores `*.tsbuildinfo`
  and `.claude/`, so every subsequent PR diff is clean.
- **041 is independent** and is the **characterization-test baseline** for the
  IPC seam. It MUST land before 042 and 046 (they change handler behavior and
  rely on its test net), and before a future Electron major bump.
- **042 requires 041** — the security fix (unconditional `readPlan`/`writePlan`
  path validation, async `assertInsideVault`, agent-arg validation) updates the
  `// SEE PLAN 042` characterization assertions that 041 plants.
- **043 is independent** (P1). Fixes cross-plan data corruption in the
  generation done-save effect via a `selectedPathRef`. No dependency.
- **044 is independent** (P1). Wraps `gen.start` call sites in try/catch and
  makes `useGeneration` dispose-on-restart + unmount-safe.
- **045 is independent** (P1). Rewrites `useSettings`/`useTheme` as shared
  `useSyncExternalStore` stores so Settings changes propagate live; also
  de-duplicates the `claude-opus-4-8` literal into `DEFAULT_MODEL`.
- **046 requires 041** — adds `mainWindow.on('closed')` nulling + a
  `before-quit` runs drain + a destroyed-window guard on the agent-event send.
- **047 is independent** — a top-level React `ErrorBoundary` wrapping `<App />`.
- **048 is independent** — adds a root `README.md` (with the `claude`-CLI
  prerequisite) and expands `CLAUDE.md`.
- **049 should land after 040** — adds ESLint (flat) + Prettier + a GitHub
  Actions workflow running `typecheck`/`lint`/`test`/`build`. Seeds lenient
  rules so it goes green immediately. Its `react-hooks/exhaustive-deps` rule
  may interact with 043's ref-based effect — coordinate.
- **050 requires 043 and 044** (both touch the streaming/effect code; land
  first to avoid rebase churn). Memoizes the vault tree + its props, stabilizes
  `PlanDocument` callbacks, debounces writes/coalesces refresh. A render-count
  test is the regression guard.
- **051 requires 041** (design spike). Extracts an `AgentBackend` interface and
  prototypes a second (API) adapter without shipping it. Output is a design
  doc + open questions; the build plan is separate.
- **052 benefits from 046** (design spike). The auto-updater's install-on-quit
  must coexist with 046's `before-quit` run drain. Output is a design doc +
  open questions; the build plan is separate.

### Cross-batch overlaps (maintainer: reconcile before executing both)

- **`provider-registry-and-codex-runner` (theirs) vs 051 (my multi-backend spike):**
  their plan is a concrete CLI-provider build plan that ALREADY introduces the
  `Provider` registry / dispatch-by-provider abstraction 051 proposed to
  design. 051 is now partly superseded — its remaining unique value is the
  **API adapter** dimension (Anthropic/OpenAI HTTP, not just CLIs) and
  keychain storage for keys. Recommendation: execute their provider plan
  first; re-scope 051 to "API-adapter spike that builds on their registry"
  rather than a standalone, or REJECT 051 if CLI-only multi-provider is
  sufficient for now.
- **`settings-providers-and-composer-picker` (theirs) vs 045 (my shared settings store):**
  both touch `src/renderer/src/settings/useSettings.ts`. 045 fixes the
  per-instance-state bug (Settings changes don't propagate today); their plan
  adds provider fields/UI on top of `useSettings`. Their UI will likely
  exhibit the same propagation bug until 045 lands. Recommendation: land 045
  before/with their settings-providers plan so provider settings propagate live.
- **042 (my IPC path validation) vs their `provider-registry` / `cli-status` plans:**
  both modify `src/main/index.ts` and `src/shared/agent.ts`/`ipc.ts`. Sequence
  them; run the respective drift checks. 041's characterization tests are the
  safety net for both.

## Tooling

This project uses **npm** (the lockfile is `package-lock.json`; there is no
`pnpm-lock.yaml`). Verification commands across all plans:
`npm run typecheck`, `npm test`, `npm run build`, `npm run dev`. Run from the
repo root `E:\development\projects\planfold`. (Earlier revisions of this file
said "pnpm" — that was incorrect; plans that mention `pnpm` should be read as
the `npm` equivalents.)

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
| 2026-06-25 | Workspace header — early draft (superseded by plan 007) (`old/001-workspace-header.md`) | DONE |

## Findings considered and rejected

From the 2026-06-25 `/improve` audit (recorded so they aren't re-audited):

- **BUG-02 — `cancel()` emits no terminal event**: not worth a standalone
  plan. The renderer-driven cancel self-resets via `useGeneration.cancel`
  (`useGeneration.ts:60-68`), so there is no user-visible hang; the contract
  cleanliness is folded into plan 046 as part of the quit/lifecycle work. The
  existing `runner.test.ts:109-117` locks the current no-emit behavior.
- **SEC-03 — `assertInsideVault` bypassable via in-vault symlinks**: real but
  low-likelihood for a local single-user tool. Folded into plan 042 as an
  optional `fs.realpath` hardening step rather than its own plan.
- **SEC-05 — `contextDirs` unvalidated (become child `cwd`/`--add-dir`)**:
  by-design for a local tool (the user picks the dirs). Plan 042 adds a
  lightweight absolute-path + existence check; an approval/allow-list UX is a
  product decision deferred to the integrations direction.
- **SEC-04 — general IPC schema validation**: only the high-risk path-bearing
  and agent-argv handlers are validated in plan 042. A zod-style schema across
  all 17 handlers is a larger follow-up, deferred.
- **BUG-04 — agent stderr accumulated/logged verbatim**: real data-minimization
  nit, low impact (`claude` stderr is bounded). Revisit when logging expands;
  not planned now.
- **TECHDEBT-02 — `App.tsx`/`VaultTree.tsx` god components**: real (L effort,
  high risk without tests). Partially addressed by plan 050 (memoization) and
  plan 041 (tests). A full hook extraction is deferred until those land.
- **TECHDEBT-03 — `DEFAULT_MODEL` literal duplicated**: folded into plan 045
  as a related cleanup step (both touch the model-defaults area).
- **TESTCOV-02 — agent runner has no real-subprocess tests**: the mocked
  `deps.spawn` tests cover event mapping adequately for now; the ENOENT /
  partial-last-line / kill-branch gaps are the residual risk. Deferred —
  revisit alongside plan 051's backend work (and the concurrent batch's
  provider runner).
- **TESTCOV-03 — plan-format roundtrip only asserts a fixed point**: low-MED
  confidence "investigate" item, not a build plan. Add a byte-equality
  assertion (`serializePlan(parsePlan(fixture)) === fixture`) as a small
  follow-up; if it fails, that becomes "fix serialize", a separate plan.
- **DEPS-02 — vitest (critical) / vite (high) dev advisories**: dev-only and
  opt-in attack surface (this repo runs `vitest run`, no UI server; the Vite
  path-traversal is dev-server-only on Windows). Can ride along with plan 049's
  toolchain refresh; not planned standalone.
- **DIR-03 — integrations / export to ADO/Confluence/Jira**: well-grounded
  (stub in SettingsView + `to-do.md`) but "which tracker first" is a product-
  strategy call. Deferred until the maintainer picks a target; the Markdown
  serialization layer makes any single one cheap once chosen.
- **DIR-04 — inert Help dropdown items (Keyboard shortcuts / Documentation /
  Feedback)**: small win, but `Documentation` depends on plan 048 (README) and
  the other two need product input. Deferred; wire after 048 lands and the
  maintainer supplies targets (docs URL, feedback channel). (The concurrent
  batch's 016 adds a Changelog item but leaves these inert.)
- **Direction — more block types / plugin system**: the three documented
  plan-format block types (fork/diagram/tasks) are all already rendered with
  components and tests, so that angle is weak. Not pursued.
