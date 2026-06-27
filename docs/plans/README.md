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
> audit below) — its plans were **010**, **016**, **023**, **024**, **025**
> (016 merged as PR #7). **Update 2026-06-26:** that batch's `Provider`-registry
> premise was abandoned in favour of the shipped `AgentBackend`/`backendId`
> architecture (080–083) — **023 was rewritten** as a Codex CLI backend, **085**
> added as a Codex API backend, and **024/025 marked SUPERSEDED** (see the
> "Codex backends batch" dependency note). Plans **040–052** are the **`/improve`
> audit batch** (bugs, security, tests, DX, perf, and two design spikes), all
> written against commit `c7dd24c` on 2026-06-25 and numbered stably. At audit
> time the working tree had uncommitted changes (modified `App.tsx`,
> `Composer.tsx`, `VaultTree.tsx`, `WorkspaceHeader.tsx`, `global.css`, plus
> new `settings/`, `models.ts`, `version.ts`); the drift check
> `git diff --stat c7dd24c..HEAD -- <paths>` shows committed drift only — also
> eyeball the live file against the excerpt before trusting it. **Two thematic
> overlaps need maintainer reconciliation** (see "Dependency notes" →
> "Cross-batch overlaps").

> **Reconciled 2026-06-26 (HEAD `0e3c864`).** All DONE rows confirmed against
> merged PRs (#1–#37). Only **two** plans remain actionable — **042** (P1
> security; verified live: `readPlan`/`writePlan` in `vault.ts:53-59` still call
> `fs` directly with no `assertInsideVault`), and **100** (P2; plan doc only,
> not implemented — see its ⚠ note). **010** closed by this PR — the Tailwind
> migration (`d2fa5f8`, `ee13e9b`) delivered the fix using utilities instead of
> the CSS class the plan described; outcome is equivalent. **024/025** stay
> SUPERSEDED. Nothing else is pending.

## Execution order & status

| Plan | Title                                                                                                                                                                                                               | Priority | Effort      | Depends on      | Status                                                                                                   |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----------- | --------------- | -------------------------------------------------------------------------------------------------------- |
| 001  | Add hover states to "+ New plan" / "+ New folder"                                                                                                                                                                   | P3       | S           | —               | DONE                                                                                                     |
| 002  | Add dark mode theme support                                                                                                                                                                                         | P2       | M           | —               | DONE                                                                                                     |
| 003  | Select-to-improve: floating "Ask AI" popup on selection                                                                                                                                                             | P2       | M           | —               | DONE                                                                                                     |
| 004  | Section hover: top-right "Ask AI" button on every block                                                                                                                                                             | P2       | M           | 003             | DONE                                                                                                     |
| 005  | Settings + Help icon buttons pinned to nav rail bottom                                                                                                                                                              | P3       | S           | —               | DONE                                                                                                     |
| 006  | Change a plan's status from the navigation tree                                                                                                                                                                     | P2       | S           | —               | DONE                                                                                                     |
| 007  | Workspace header: plan info (status, repo, branch, sources)                                                                                                                                                         | P2       | M           | —               | DONE                                                                                                     |
| 008  | Full-screen Settings page (left section nav + right content)                                                                                                                                                        | P2       | M           | —               | DONE                                                                                                     |
| 009  | Help dropdown menu on the nav-rail Help button                                                                                                                                                                      | P3       | S           | 005             | DONE                                                                                                     |
| 010  | New-folder input: match style to "+ New Plan" button                                                                                                                                                                | P3       | S           | —               | DONE — delivered by Tailwind migration (commits `d2fa5f8` / `ee13e9b`); tracking closed by this PR      |
| 016  | Help dropdown: Changelog item + webpage-indicator icons                                                                                                                                                             | P3       | S           | 009             | DONE — PR #7                                                                                             |
| 023  | Codex CLI backend (`codex-cli` AgentBackend) — _rewritten 2026-06-26 onto the shipped `AgentBackend`/`backendId` arch; was "Provider registry + Codex runner"_                                                        | P2       | M           | 080 (shipped)   | DONE — PR #34                                                                                                     |
| 024  | CLI status detection (installed/logged-in IPC)                                                                                                                                                                      | P2       | S           | 023             | SUPERSEDED — premised on the abandoned `src/shared/providers.ts` registry; re-scope onto `backendId`/`BACKENDS` if revived |
| 025  | Settings: providers section + Composer model picker                                                                                                                                                                 | P2       | M           | 023, 024        | SUPERSEDED — the shipped backend picker (083) replaced the providers-section design; model-picker-by-backend is a deferred follow-up of 023/085 |
| 040  | Stop tracking build artifacts and agent worktrees (repo hygiene)                                                                                                                                                    | P2       | S           | —               | DONE — PR #2                                                                                             |
| 041  | Add characterization tests for the main↔renderer IPC seam                                                                                                                                                           | P2       | M           | —               | DONE — PR #8                                                                                             |
| 042  | Validate IPC paths and arguments at the trust boundary                                                                                                                                                              | P1       | S           | 041             | DONE                                                                                                     |
| 043  | Stop the generation done-save from writing into the wrong plan                                                                                                                                                      | P1       | S           | —               | DONE — PR #6                                                                                             |
| 044  | Recover the UI when a generation fails to start (+ subscription leak)                                                                                                                                               | P1       | S           | —               | DONE — PR #4                                                                                             |
| 045  | Share settings and theme state via a single store                                                                                                                                                                   | P1       | M           | —               | DONE — PR #5                                                                                             |
| 046  | Electron lifecycle: null window on close + drain runs on quit                                                                                                                                                       | P2       | S           | 041             | DONE — PR #10                                                                                            |
| 047  | Add a React error boundary                                                                                                                                                                                          | P2       | S           | —               | DONE — PR #3                                                                                             |
| 048  | Add a README and expand CLAUDE.md                                                                                                                                                                                   | P2       | S           | —               | DONE — PR #1                                                                                             |
| 049  | Add lint, format, and CI gates                                                                                                                                                                                      | P2       | M           | 040             | DONE — PR #17                                                                                            |
| 050  | Reduce streaming render cost (memoize rail, debounce writes)                                                                                                                                                        | P3       | M           | 043, 044        | DONE — PR #21                                                                                            |
| 051  | Design spike — multi-backend agent support                                                                                                                                                                          | P3       | L (spike M) | 041             | DONE — PR #15 (design doc `docs/specs/2026-06-25-multi-backend-agent-design.md`; prototype not included) |
| 052  | Design spike — seamless app auto-update                                                                                                                                                                             | P3       | L (spike M) | 046             | DONE — PR #18 (design doc `docs/specs/2026-06-25-auto-update-design.md`; build plan separate)            |
| 061  | Single source of truth for design tokens (`@theme inline` → `global.css` vars)                                                                                                                                      | P1       | M           | —               | DONE — PR #12                                                                                            |
| 062  | `SegmentedControl` primitive + migrate Settings theme/effort                                                                                                                                                        | P2       | S-M         | —               | DONE — PR #14                                                                                            |
| 063  | `SingleSelect` primitive + migrate model/effort/status pickers                                                                                                                                                      | P2       | M           | —               | DONE — PR #13                                                                                            |
| 064  | Restore keyboard focus-visible on `all:unset` buttons (a11y)                                                                                                                                                        | P2       | S           | —               | DONE — PR #11                                                                                            |
| 065  | Migrate Composer surface to Tailwind                                                                                                                                                                                | P3       | M           | 061, 063        | DONE — PR #22                                                                                            |
| 066  | Migrate rail + VaultTree surface to Tailwind                                                                                                                                                                        | P3       | L           | 061             | DONE — PR #23                                                                                            |
| 067  | Migrate Settings surface to Tailwind                                                                                                                                                                                | P3       | M           | 061, 062        | DONE — PR #24                                                                                            |
| 068  | Replace scattered Unicode glyphs with iconoir icons                                                                                                                                                                 | P3       | S-M         | —               | DONE — PR #16                                                                                            |
| 070  | Rename plans and folders inline without layout shift                                                                                                                                                                | P2       | S-M         | —               | DONE — PR #19                                                                                            |
| 053  | Separate settings nav groups with dividers; slim nav item buttons                                                                                                                                                   | P3       | S           | —               | DONE — PR #9                                                                                             |
| 069  | Frameless window with native overlay controls (`titleBarStyle: 'hidden'` + `titleBarOverlay`)                                                                                                                       | P2       | M           | -               | DONE — PR #20 |
| 071  | Add seven new renderer block types (callout, ref, code diff, criteria, questions, matrix, sequence diagram)                                                                                                          | P3       | L           | —               | DONE — PR #25                                                                                            |
| 080  | Dispatch generation through a backend registry (behavior-preserving)                                                                                                                                                 | P2       | S           | —               | DONE — PR #27                                                                                                     |
| 081  | Store API keys encrypted via `safeStorage` (main-process only)                                                                                                                                                       | P2       | M           | —               | DONE — PR #28                                                                                       |
| 082  | Anthropic API backend (in-process agent loop + bounded tool execution)                                                                                                                                               | P2       | L           | 080, 081        | DONE — PR #29                                                                                                     |
| 083  | Settings UI — backend picker + Anthropic API-key entry                                                                                                                                                               | P2       | M           | 080, 081, 082   | DONE — PR #30                                                                                                     |
| 084  | Keyboard shortcuts + Help → "Keyboard shortcuts" dialog (registry-driven) | P3 | M | — | DONE — PR #26 |
| 085  | Codex API backend (OpenAI Responses API, in-process agent loop) | P2 | L | 080/081/082 (all shipped) | DONE — PR #35 |
| 090  | Escape quotes in fork-block attributes so questions round-trip without data loss | P2 | S | — | DONE — PR #32 |
| 091  | Read vault plan files in parallel in `listPlans` | P3 | S | — | DONE — PR #32 |
| 092  | Make `setH1` recognize CRLF frontmatter when inserting a title | P3 | S | — | DONE — PR #32 |
| 093  | Redesign draft/activity UI: docked run-status bar, correct "Revising" verb, no edit-mode layout shift, persistent activity log | P2 | M | — | DONE (PR #33) |
| 094  | Settings Repositories UI — move "Add repository…" button above the list; scrollable branch dropdown with max-height cap | P3 | S | — | DONE — PR #73 |
| 100  | Surgical, targeted plan edits — composer/section/selection asks emit SEARCH/REPLACE diffs instead of regenerating the whole plan (auto-fallback on anchor miss) | P2 | L | — | DONE — PR #40; also patched the 4th backend `codex-api-backend.ts` (plan 085, shipped after 100 was written) per Step 5's note |
| 101  | Show an animated "working" star on the nav-tree row of the plan being drafted/edited (wires `App.generatingPath` into `VaultTree`) | P3 | S | — | DONE — PR #42 |
| 102  | Reserve scrollbar gutters (`scrollbar-gutter: stable`) so scrollable areas don't shift centered/left-aligned content when the scrollbar appears | P3 | S | — | DONE — PR #41 |
| 103  | Live markdown editing in prose blocks — replace the contentEditable+ReactMarkdown+turndown editor with Tiptap (`# `+Space → H1 as you type, inline formatting, real undo/IME; tables render+round-trip but stay read-only) | P2 | M | — | DONE — PR #44 |
| 104  | Capture only the agent's final deliverable via a delivery fence (contract protocol + streaming classifier at the IPC seam; commentary → thinking, fenced block → the saved plan) | P2 | M | — | DONE — PR #43 |
| 105  | Provider-grouped model picker + transport status panel (remove the Backend dropdown; `[icon] model` grouped by provider; provider cards with CLI/API enable toggles + ready/not-configured state; backend auto-resolved CLI-then-API) | P2 | L | — | DONE — PR #46 |
| 106  | Default skills/commands prepended to every new-plan prompt (free-form chip list in Settings → Models & generation; prepended in `buildPrompt` create branch so all backends inherit; create-only) | P2 | S–M | — | DONE — PR #47 |
| 107  | Custom scrollbars — thin theme-aware floating-pill `::-webkit-scrollbar` (translucent `--ink` thumb, no arrow buttons, hover darken); single global rule in `global.css` + a fallback-list bullet in the styling convention | P3 | S | — | DONE — PR #45 |
| 108  | Block the composer only for the plan currently being generated (`Composer busy={isStreaming}` not `generatingPath !== null`) — unblocks plan B / new-plan screen while plan A streams | P2 | S | — | DONE — PR #48 |
| 110  | Statistics section in Settings — read-only vault overview: plan count by status, word-count estimate, folder distribution; renderer-only over existing `listPlans` IPC | P2 | M | — | DONE — PR #49 |
| 111  | Feedback capture — Help → Feedback dialog (category + message) + `src/main/feedback.ts` local JSON backend + `feedback:submit` IPC | P2 | M | — | IN PROGRESS — PR #53 open |
| 112  | Discover slash commands/skills from `~/.claude` on disk + Composer `/`-triggered autocomplete dropdown (`commands:list` IPC + `src/main/commands.ts` scanner) | P2 | M | — | DONE — PR #54 |
| 113  | Custom standing instructions field in Settings → Models & generation; prepended to every generation (create + revise + edit) via `buildPrompt` chokepoint; all four backends inherit | P2 | S–M | — | DONE — PR #51 |
| 114  | Quick-open palette (Cmd/Ctrl-K) — centered modal fuzzy-filter over vault plan titles; registry-driven shortcut; renderer-only, reuses `entries` + `openPlan` from `App.tsx` | P2 | M | — | DONE — PR #52 |
| 115  | Prose selection formatting toolbar — Tiptap BubbleMenu on text selection in prose blocks (bold/italic/code/H1/H2/list/quote); no plan doc committed | P3 | S | 103 | DONE — PR #50 |
| 116v2  | Marketing landing page — standalone Vite + React + TS + Tailwind v4 site under `landing/`; warm-paper/ink/indigo "Drafting Table" aesthetic, dark workshop hero, four-pillar pain→solution narrative (generate/shape/review/hand-off) around the reviewer-of-AI-plans story; decoupled from the Electron app | P2 | L | — | DONE — PR #63 (install/typecheck/build all green; deps = react+react-dom only) |
| 116 | Separate custom instructions per create/revise/edit mode | P2 | S–M | — | DONE — PR #56 |
| 117  | Hover + pressed/click states on the prose floating toolbar | P3 | S | 115 | DONE — PR #55 |
| 118  | Quick-open palette: input restyle + keyboard-nav hover-hijack fix | P2 | S | 114 | DONE — PR #57 |
| 119  | Parallel planning — starting plan B no longer cancels plan A's generation | P2 | M–L | 108 | DONE — PR #61 |
| 120  | Discover agents + project skills in command/skill scanner | P2 | S | 112 | DONE — PR #59 |
| 121  | Skill selector restyle + global soft-border default + button variant borders | P2 | S–M | — | DONE — PR #60 |
| 122 | Uniform 700px width across Settings sections (incl. analytics/statistics) | P3 | S | 110 | DONE — PR #58 |
| 130  | OpenCode CLI backend (`opencode-cli` AgentBackend) — spawns `opencode run --format json`, maps NDJSON → `AgentEvent` via `map-opencode.ts`, registers `OpenCodeCliBackend` alongside the other four backends; adds `opencode` provider to renderer | P2 | M | 080 (shipped) | IN PROGRESS |
| 131  | Nav-tree plan-row file actions (Duplicate / Copy path / Reveal in file manager / Export…) | P2 | M | — | DONE |
| 133  | Decision-log + timeline plan-format blocks (read-only v1)                                                                                                                                                           | P3       | M           | —               | DONE                                                                                                     |
| 134  | Local profile / Account settings section (local-only, seeds future sync) | P3 | M | — | DONE |
| 135  | Extra agent config — per-CLI-backend extra args + run timeout (validated charset) | P2 | M | — | DONE |
| 095  | Composer repository context selection with per-plan branch override (replaces "+ Context" folder picker) | P2 | M | 132 (shipped) | IN PROGRESS |
| 140  | Folder "New plan in this folder" context-menu item + icons on all bare dropdown items | P3 | S | — | DONE |
| 141  | Playwright Electron E2E / UI testing setup — launch built app, screenshot + DOM inspection, smoke test | P2 | S | — | DONE |
| 142  | Move Account section to top of Settings nav | P3 | S | — | DONE |
| 143  | External agent recognition — scan OpenCode/Codex skills+commands; discover OpenCode-configured models dynamically | P2 | M | — | DONE |
| 144  | Dark-mode popover input, z-index, and text-styling toolbar (AskAiPopover `bg-white` → tokens; Popover z-30 → z-50 + collisionPadding; BubbleMenu tippy theme neutralised) | P2 | S | — | DONE |
| 145  | Exclusive-open dialog coordination — opening any modal dialog/palette closes all others (QuickOpen + KeyboardShortcutsDialog mutual exclusion via `openModal` helper in App.tsx) | P3 | S | — | DONE |
| 146  | README pnpm bootstrap cleanup | P3 | S | — | DONE |
| 147  | Escape plan-format attrs for code titles and matrix questions | P2 | S | — | DONE |
| 148  | Streaming stable/pending splitter recognizes all current fenced directives so half-written newer blocks stay pending | P2 | S | — | DONE |
| 152 | Automatic model recognition (live Anthropic/OpenAI model discovery) | P2 | M | — | DONE |
| 153 | Nav-tree: delete confirmation dialog + folder Copy-path/Reveal parity | P2 | S–M | — | DONE |
| 154 | System/Auto theme option with live matchMedia listener | P2 | S | — | DONE |
| 155 | New plan-format block: Risk register (:::risks, read-only v1) | P3 | M | — | DONE |
| 156 | Honor run timeout in all backends (API + OpenCode CLI) | P2 | M | — | DONE |
| 157 | About settings section (version, description, links) | P3 | S | — | DONE |
| 160  | Backend service — standalone Hono server (auth/config/feedback/changelog) | P2 | L | — | DONE |
| 161  | Backend auth client + Account sign-in (email + one-time-code; session token encrypted in main; renderer sees email/bool only) | P2 | M | 160 | DONE |
| 162  | Server-controlled remote config client + announcement banner | P2 | M | 160 | DONE |
| 163  | Feedback forwarding to backend service (Help → Feedback dialog) | P2 | M | 160 | DONE |
| 164  | Changelog from backend service (Help → Changelog dialog) | P2 | M | 160 | DONE |
| 170  | API backends emit a terminal error on the agent-loop iteration cap (and surface corrupt stored keys via getSecretStatus) | P1 | S | — | DONE |
| 171  | Bound tool execution — toolGrep pattern-length + per-file size + line-truncation guards; toolRead size-cap before allocating | P1 | S | — | DONE |
| 172  | assertInsideVault hardening — resolve the longest existing ancestor so symlinked parents can't escape the vault for new-file writes | P1 | M | — | DONE |
| 173  | plan-format hardening — normalizeMeta status-default spread fix + serializeBlock exhaustiveness never-guard | P2 | S | — | DONE |
| 174  | Remove the dead useGeneration hook (re-point the two type-only GenStatus imports to generationStore) | P3 | S | — | DONE |
| 175  | Electron lifecycle — drain in-flight runs on window-all-closed so macOS window-close no longer orphans a generation | P2 | S | — | DONE |
| 180  | Backend request logging — console + best-effort file log at the `backendFetch` chokepoint (method/path/status/duration; no bodies) | P3 | S | — | DONE — PR (this branch) |
| 181  | Feedback dialog cohesion — shared `Button` pills, app input recipe (`bg-code`/`rounded-[9px]`/`ring-accent`), kit `Label`, tidied success state | P3 | S | — | DONE — PR (this branch) |
| 182  | Changelog dialog cohesion — version rendered as the app's accent pill (matches RunStatusBar chip); header aligned | P3 | S | — | DONE — PR (this branch) |
| 183  | Announcement banner iconography — replace raw `⚠`/`ℹ`/`✕` glyphs with iconoir (WarningTriangle/InfoCircle/Xmark) + focus ring on dismiss | P3 | S | — | DONE — PR (this branch) |
| 184  | Dialog focus-ring token — close button `ring-ring` → `ring-accent` to match the app-wide focus convention | P3 | S | — | DONE — PR (this branch) |
| 185  | Notification popover replacing the announcement banner | P2 | M | — | DONE — PR (this branch) |
| 186  | Watch the vault directory and auto-refresh on external file changes | P2 | M | — | DONE — PR (this branch) |
| 187  | Prisma + SQLite persistence for the backend Store | P2 | M | — | DONE — PR (this branch) |
| 188  | Pluggable auth provider abstraction (built-in + Clerk email-code) | P2 | M | 187 | DONE — PR (this branch) |
| 189  | Upload a custom avatar image | P3 | M | — | DONE — PR (this branch) |
| 190 | Playwright E2E foundation — seeded-vault launch harness + Playwright fixtures + env-gated fake agent backend + shared selectors + proof spec | P2 | M | 141 (shipped) | DONE — PR #107 |
| 191 | E2E tests — navigation tree (VaultTree CRUD, context menus, folders, inline rename, delete confirm) | P2 | M | 190 | DONE — PR #108 |
| 192 | E2E tests — plan document rendering (all block kinds), prose editing/persistence, Ask AI section+selection, header status | P2 | M | 190 | DONE — PR #108 |
| 193 | E2E tests — composer & generation via fake backend (create/revise, run-status, cancel, model select, generating indicator) | P2 | M | 190 | DONE — PR #111 |
| 194 | E2E tests — Settings (section nav incl. stubs, theme switch + DOM effect, statistics counts, account/about/vault) | P2 | M | 190 | DONE — PR #108 |
| 195 | E2E tests — dialogs & palettes (Quick Open, Shortcuts, Changelog, Feedback, Help menu, exclusive-modal, announcement banner) | P2 | M | 190 | DONE — PR #110 |
| 196 | E2E tests — keyboard shortcuts (all registered), theme toggle/system + DOM effect, onboarding vault-picker + empty-vault states | P2 | M | 190 | DONE — PR #113 |

Status values: TODO | IN PROGRESS | DONE | BLOCKED (with one-line reason) | REJECTED (with one-line rationale)

> Plan 146 is docs-only and follows the pnpm toolchain already declared in `package.json`; no source code changes are expected.

**Recommended starting point (audit batch)**: P1 bugs/security first —
041 (test baseline) → 042 (security, depends on 041), and 043, 044, 045 in
parallel (all independent). Then 040/046/047/048 for hygiene/resilience/docs,
then 049 (CI). 050 (perf) after 043/044 land. 051/052 are design spikes — pick
up when product direction is decided. The concurrent feature batch (plans 010, 023–025; 016 already merged) can
proceed independently but see the cross-batch overlaps below.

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

### Concurrent feature batch — NOT authored by the audit (plans 010, 016, 023, 024, 025)

- **010 (`newfolder-input-match-button`)** is independent. Renderer visual fix on
  the New-folder inline input.
- **016 (`help-changelog-item-and-webpage-icons`)** — DONE — PR #7. Required plan
  009. Extended the Help dropdown with a Changelog item and webpage-indicator icons.
- **023 (`codex-cli-backend`)** — **REWRITTEN 2026-06-26.** The original
  (`provider-registry-and-codex-runner`) introduced a `Provider` registry in
  `src/shared/providers.ts` keyed by a `provider` field. **The codebase chose a
  different abstraction:** the `AgentBackend` interface + `registry.ts` keyed by
  `backendId` (Plans 080–083, all DONE). 023 is now a **Codex CLI backend**
  (`CodexCliBackend`, id `codex-cli`) that spawns `codex exec --json` and
  normalizes it via a new `mapCodexEvent`, registered alongside `ClaudeCliBackend`
  / `AnthropicApiBackend`. It depends only on the shipped registry (080). There is
  **no** `src/shared/providers.ts` and must not be one.
- **024 (`cli-status-detection`)** — **SUPERSEDED.** It was premised on the
  abandoned `src/shared/providers.ts` / `PROVIDER_LIST` and a `provider:status`
  IPC. The "is this CLI installed/logged in?" idea still has merit, but a revival
  must re-key off `backendId` / the renderer `BACKENDS` list, not the dead
  provider registry. Not scheduled.
- **025 (`settings-providers-and-composer-picker`)** — **SUPERSEDED.** Plan 083
  (DONE) shipped a Settings **backend picker** (`SingleSelect` over `BACKENDS`) +
  Anthropic API-key entry — a different design from 025's per-provider status
  cards + enable toggles. The one surviving idea (a model dropdown filtered by the
  selected backend, so Codex/`gpt-…` ids appear when a Codex backend is picked) is
  recorded as a deferred follow-up in plans 023 and 085's Maintenance notes. Not
  scheduled.

### Codex backends batch — 023 (CLI) + 085 (API), 2026-06-26

The current Codex work, re-targeted onto the shipped `AgentBackend`/`backendId`
architecture (the `/improve plan` run that aligned the stale 023/024/025 to the
code). Both written against commit `d0a59c3`.

- **023 (Codex CLI backend)** — spawns `codex exec --json`, maps NDJSON →
  `AgentEvent` via `map-codex.ts`, registers `CodexCliBackend` and adds a
  `{ id: 'codex-cli' }` entry to the renderer `BACKENDS`. No API key (uses local
  `codex login`). Depends only on 080 (shipped). M effort.
- **085 (Codex API backend)** — an in-process agent loop against the **OpenAI
  Responses API** (`/v1/responses` via the `openai` SDK), the direct analogue of
  082's `AnthropicApiBackend`. Reuses 082's bounded `executeTool`/`assertInsideDirs`,
  adds an `openai` stored key (`OPENAI_KEY_ID`, no new IPC — the key IPC is already
  generic by id), registers `CodexApiBackend`, adds `{ id: 'codex-api' }` to
  `BACKENDS`, and adds an OpenAI key field in Settings → Developer. L effort.
- **Independent of each other** — they share only the `AgentBackend` contract (023)
  and the bounded-tool executor (085); land in either order. Neither touches
  `GenerateRequest` (the `backendId` field already exists) or `src/shared/providers.ts`
  (which does not exist).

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

### UI audit batch 061–068 (from the 2026-06-25 UI `/improve` audit)

This is a **second, UI-only audit batch** (the 040–052 batch was backend/IPC/test
focused). All written against commit `634b5de` on 2026-06-25. Headline finding:
Tailwind v4 + the Radix/cva `@ui` library exist and are shipped, but adoption
**stops at the library boundary** — the entire app surface still runs on the
428-line `global.css`, and color tokens are **duplicated** across `global.css`
and `tailwind.css`.

- **061 is the foundation** (P1). It converts `tailwind.css`'s `@theme` to
  `@theme inline` referencing the `global.css` `--*` variables and removes the
  duplicated dark-mode `--color-*` mirror, giving a single source of truth. Land
  it first; 065–067 assume the bridged tokens resolve correctly.
- **062 (`SegmentedControl`) and 063 (`SingleSelect`) are additive primitives.**
  They have no hard dependency on 061 (work either way) but benefit from it. They
  can proceed in parallel with 061 and 064. Both add a component + tests + migrate
  call sites.
- **064 (focus-visible a11y)** is independent (S). It adds `:focus-visible` rings
  to the `all:unset` buttons (rail footer, tree "more", Settings back/nav,
  segmented control). As 066/067 migrate those surfaces to `<Button>`/Tailwind
  (which carry their own focus styling), the selectors added here become dead and
  are deleted in those plans.
- **065 (Composer), 066 (rail + VaultTree), 067 (Settings)** are the surface-to-
  Tailwind migrations. **065 depends on 061 + 063** (Composer's model/effort
  pickers must already be `<SingleSelect>`). **067 depends on 061 + 062**
  (Settings theme/effort must already be `<SegmentedControl>`). **066 depends on 061.** Each is scoped to one surface so it can land/review independently; each
  leaves a small documented CSS residue (`.rstat` dots, Radix collapse keyframes)
  that genuinely needs CSS.
- **068 (iconography)** is independent; easiest to land **after** 065–067 so it
  sweeps the post-migration JSX once. Replaces `○◑✦▾▸⎇✓` glyphs with iconoir
  (`SunLight`/`Moon`/`Spark`/`NavArrowDown`/`NavArrowRight`/`Branches`/`Check`).
- **Not covered by this batch (follow-up surfaces, same migration pattern):**
  WorkspaceHeader (`.topbar`/`.pill`/`.chip`/`.crumb`), the plan blocks
  (`.fork`/`.task`/`.tstat`/`.vblock`/`.vt`/`.flow`/`.nbox`/`.arr`/`.prose`/`.doc`),
  and the streaming/activity surface (`.streaming`/`.typing-tail`/`.cursor`/
  `.draftbar`/`.modelchip`/`.ia-*`/`.inline-activity`). Each is a small later
  plan using the 065–067 recipe verbatim.
- **Cross-batch note:** the concurrent feature batch's `settings-providers-and-
composer-picker` adds provider/model UI on top of `useSettings` and the
  Composer — it should consume 063's `SingleSelect` rather than re-rolling, and
  it touches the same files as 065/067, so sequence them (run the drift checks).

### Standalone plans

- **070 (inline rename, no layout shift)** is a renderer-only UX fix, written
  against `0078a14`. It edits `VaultTree.tsx` (remove two rename early-returns
  that drop the row chrome / the whole folder subtree; swap in an inline
  `.rename-inline` input), its tests, and `global.css`. It **interacts with 066**
  (the rail+VaultTree Tailwind migration, TODO — fold `.rename-inline` into the
  migration when it lands) and **with 050** (memoization, TODO — ensure
  `renaming`/`renameText` are accounted for if `renderRow`/`renderFolder` get
  memoized). Note: the concurrent feature batch also has a `069-frameless-
  native-titlebar` plan (not in this table) — 070's slug is `inline-rename-no-
  layout-shift`; locate by slug to avoid confusion.
- **102 (scrollbar-gutter, no scroll layout shift)** is an independent renderer-
  only CSS fix (S, P3), written against `1b22dc2`. Adds `scrollbar-gutter`
  Tailwind arbitrary-property utilities to four native scroll containers
  (`App.tsx` workspace + rail, `SettingsView.tsx` content pane + nav) so the
  classic scrollbar on Windows/Linux stops shifting centered/left-aligned content
  when it appears. No `global.css`/token changes, no logic changes — className
  additions only. No-op on macOS overlay scrollbars. Unrelated to 070/093's
  layout-shift fixes (those were inline-rename and edit-mode flips); this is the
  scrollbar-gutter axis specifically.
- **107 (custom scrollbars)** is an independent renderer-only CSS change (S, P3),
  written against `bf68fd0`, and the **appearance** complement to 102's gutter
  work: a single global `::-webkit-scrollbar` rule in `global.css` (thin
  floating-pill thumb tinted via `color-mix` on `--ink`, so it's theme-aware with
  no new token / no `dark:` variant) plus one new bullet in
  `docs/conventions/styling.md`'s CSS fallback list. No JSX, no `tailwind.css`, no
  logic. It deliberately does **not** add `scrollbar-color`/`scrollbar-width`
  (those disable the `::-webkit` rules in Chromium). The 12px scrollbar width
  feeds 102's reserved gutter automatically, so the two interlock — if either the
  width here or the gutter utilities in 102 change, re-check centered columns.
- **134 (local Account profile)** is independent (P3, M, LOW risk). Replaces the
  Settings → Account "Coming soon" stub with a real **local profile**
  (`profile: { name, email, color }`) in the existing `useSettings` store — no
  auth server, no IPC, no main-process change. Adds a shared `Avatar` helper
  (`components/Avatar.tsx`) used by the Account preview and a new initials avatar
  button in the `App.tsx` rail footer. `PROFILE_COLORS` is an exported preset
  array so picker + avatar stay in sync. Touches `useSettings.ts` (data model +
  `mergeSettings` defensive merge), `SettingsView.tsx` (new `AccountSection`,
  `account` removed from `isStub`/`STUB_COPY`), `App.tsx` (footer avatar only —
  disjoint from concurrent plans that edit other App.tsx regions), plus the plan
  doc and a README row.

### Plan-format / vault correctness batch 090–092 (from the 2026-06-26 `/improve` audit)

A small, independent batch of confirmed bugs/perf in the plan-format and vault
layer — written against `c49af80` on 2026-06-26, found by re-auditing the
mature codebase for *new* pain points (most prior findings are already planned
or rejected, see below). All three are S-effort, low-risk, dependency-free, and
have their own regression test. None overlap the in-flight 080–084 multi-backend
thread.

- **090 (fork attribute escaping, P2)** is the highest-leverage of the three:
  a fork question containing a `"` is silently truncated on parse→serialize→parse
  (`serialize.ts:16` interpolates it unescaped; `parse.ts:30` `[^"]*` stops at
  the first quote). User-reachable data corruption. Fix escapes on serialize,
  unescapes on parse, locks it with a round-trip test. A literal `}`/newline in a
  question is a documented out-of-scope limitation (needs the open-fence grammar
  to change).
- **091 (parallelize `listPlans`, P3)** turns the sequential `for…await
  fs.readFile` loop (`vault.ts:33-41`) into a `Promise.all` map. `listPlans` runs
  on every `refresh()` (12 call sites in `App.tsx`), so it's paid constantly.
  Output sort is unchanged; behavior-preserving.
- **092 (`setH1` CRLF, P3)** is the narrowest: when a file has frontmatter but no
  H1 and uses CRLF line endings (Git-on-Windows default), `renamePlan` inserts
  the title *above* the frontmatter because `vault.ts:105` matches `\n` only
  while the parser (`parse.ts:4`) correctly uses `\r?\n`. One-regex fix +
  regression test.
- **Ordering**: independent; do 090 first (highest value). All three can be one
  PR each or batched — they touch disjoint regions (090: plan-format; 091/092:
  `vault.ts`, but different functions).

### Streaming/editing UI batch 093 (from the 2026-06-26 `/improve plan` run)

- **093 is independent** (P2, M). Reworks the plan generation/editing surface to fix three
  coupled issues that all touch the same files (`StreamingPlanView`, `DraftBar`,
  `InlineActivity`, `App.tsx`, `global.css`): (1) the status bar says "Drafting plan…" even when
  *revising* an existing plan — it now picks the verb from the generation mode; (2) finishing a
  draft shifts the text because the streaming (`.streaming`+`.doc` double padding, non-editable
  `.prose`) and saved (`.doc`, `.editable-inline`) views have different box metrics — unified so
  the flip is pixel-stable; (3) the two transient UIs (sticky `DraftBar` + in-flow
  `InlineActivity`) are redesigned — the run-status control docks **above the composer** (always
  visible while running) and the collapsed activity log **persists above the finished plan**.
- **Touches the not-yet-Tailwind-migrated streaming/activity surface** (README "Not covered by
  this batch" → `.streaming/.draftbar/.modelchip/.ia-*/.inline-activity`). 093 stays in
  `global.css` by design; when that surface's Tailwind migration is eventually planned, fold
  093's new classes (`.runbar`, `.run-label`, `.activity-persisted`, `.doc-with-activity`, the
  `.block-shell > .prose` box rule) into it.

### Targeted-editing batch 100 (from the 2026-06-26 `/improve plan` run)

- **100 is independent** (P2, L). Turns the single full-regenerate revise path
  (`buildPrompt` + `REVISE_CONTRACT`, _"output the FULL updated plan"_) into a
  surgical one: a new `mode: 'edit'` ships the full plan as **context** but the
  model replies with **only** anchored `SEARCH`/`REPLACE` blocks (a new
  `src/shared/plan-format/edits.ts` parses + splices them onto the raw markdown;
  empty SEARCH = append). All three current entry points route through it —
  composer message (scope `document`), per-section Ask AI (`section`),
  text-selection Ask AI (`selection`) — and **any anchor miss auto-falls back**
  to today's full-regenerate revise (the existing `buildScopedTask` becomes the
  fallback prompt), so worst case it behaves like today.
- **Touches all three contract-selecting backends** (`runner.ts`,
  `anthropic-api-backend.ts`, `codex-cli-backend.ts`) — each gets a one-line
  `mode === 'edit' ? EDIT_CONTRACT : …` arm. **No plan-format and no IPC change**
  (the `agent:start` channel passes `GenerateRequest` through; two optional
  fields `editScope`/`focus` are added to the shared type). The done-handling and
  fallback orchestration live in `App.tsx`'s existing generation `done` effect.
- **Builds on 093's streaming surface** (DONE): edit runs pass `raw=""` to
  `StreamingPlanView` so the full document stays visible and is patched on
  completion (no disappear-and-re-stream). If 093's classes are ever Tailwind-
  migrated, nothing here moves.
- **⚠ Still TODO despite a misleading commit.** Commit `e92af22`
  ("feat(plans): add surgical targeted plan edits to README **and implement edit
  mode in the application**") only added this plan doc + a `models.ts` trailing
  comma + `package.json` config — it did **not** implement edit mode. There is no
  `src/shared/plan-format/edits.ts`, no `EDIT_CONTRACT`, and no `mode === 'edit'`
  arm in any backend as of `0e3c864`. Don't mark 100 DONE on the strength of that
  commit message — verify the module exists first.
- **Deferred out of 100** (do not scope-creep): live in-place streaming of the
  changed section; a tool-call edit protocol on the API backends; stable block
  IDs in the plan format.

### Prose editing batch 103 (from the 2026-06-26 `/improve plan` run)

- **103 is independent** (P2, M). Replaces the prose-block editor
  (`ProseEditable.tsx`) — a raw `contentEditable` with `ReactMarkdown` rendered
  into it and `turndown` scraping `innerHTML`→markdown on blur — with a
  **Tiptap** (`useEditor`/`EditorContent`) instance per prose block. Goal:
  markdown shortcuts fire **as you type** (`# `+Space → H1, `* `/`- ` → bullet,
  `> ` → quote, `**x**` → bold, `` `x` `` → code, …), plus real undo/redo and
  correct IME/caret. Retires the `turndown` + `@types/turndown` deps; keeps
  `react-markdown`/`remark-gfm` (still used by the read-only `Prose.tsx` and
  `CalloutBlock.tsx`).
- **Public contract preserved**: `ProseEditable` keeps `{ markdown: string;
  onEdit: (md: string) => void }`, so `PlanDocument.tsx`, `App.tsx`, and the
  whole `src/shared/plan-format/` layer (which treats prose as an opaque
  markdown string) are **untouched**. Persistence stays commit-on-blur →
  debounced write; only the in-editor *render* becomes live.
- **No new `global.css`**: Tiptap emits the same semantic HTML as
  `react-markdown`, so the existing `.prose h1/h2/p/li/code` descendant rules
  style it for free. The plan satisfies the `.block-shell > .prose` and
  `.editable-inline` contracts purely by class placement (`prose` on the
  wrapper, `editable-inline` via `editorProps.attributes.class`).
- **Tables explicitly out of scope for editing** (decided with the maintainer):
  the table extensions are loaded only so GFM tables **render and round-trip**
  inside a prose block (editing nearby text must not destroy them). No
  table-editing UI is built; a strict-read-only or full-grid-editor follow-up
  is noted in 103's maintenance notes.
- **Load-bearing risk** (called out as a STOP condition): the whole point is
  dropping `turndown`'s lossy HTML scraping, so a Tiptap markdown bridge that
  **losslessly round-trips headings, lists, inline marks, and tables** is
  required (`tiptap-markdown` is the primary pick; fall back to the
  current-major alternative if incompatible). If none works, the executor
  stops and reports rather than hand-rolling a serializer.
- **Relates to the deferred UI-audit note**: the 2026-06-25 UI audit recorded
  "`ProseEditable` contentEditable fragility … Revisit if block editing
  expands." 103 is that revisit; supersede that rejection note when 103 lands.

### Agent-output capture batch 104 (from the 2026-06-26 `/improve plan` run)

- **104 is independent** (P2, M, MED risk). Today all four backends stream the
  agent's **entire** assistant text as `text` → `AgentEvent`s, which the renderer
  concatenates into `raw` and saves as the plan — so the agent's exploration
  narration ("Let me explore the DB…") pollutes the saved plan. 104 adds a
  **delivery-fence protocol** to the three contracts (`outputProtocolSpec()`:
  wrap the final deliverable in `<<<PLANFOLD_PLAN>>>`…`<<<END_PLANFOLD_PLAN>>>`)
  and a **streaming classifier** (`src/main/agent/plan-extractor.ts`) at the
  single IPC chokepoint (`index.ts:126-135`) that routes pre-fence text →
  `thinking` (behind the existing "Thinking" collapsible), inside-fence text →
  `text` (the captured plan), post-fence text → discarded. The plan still
  streams live inside the fence; a no-fence run falls back to today's behavior
  (flush buffer as `text`).
- **No renderer / backend / shared-type change** — the classifier is layered
  above all backends at `index.ts`. `useGeneration.ts`, `App.tsx`'s done-save
  and edit-mode `resolveEdit`, and `InlineActivity.tsx` are untouched (they
  already consume `text`/`thinking` correctly). Backend unit tests bypass
  `index.ts` and are unaffected.
- **Friendly with 100** (targeted edits, DONE): 104 keeps `raw` populated with
  only fenced edit blocks, so `resolveEdit` receives cleaner input. No
  coordination required. The "tool-call edit protocol" deferred out of 100
  overlaps with 104's deferred `deliver_plan`-tool alternative — 104 chose a
  text-level fence specifically because the CLI backends can't register custom
  tools; revisit both together if the CLI backends ever gain tool support.

### Provider/model UX batch 105 (from the 2026-06-26 `/improve plan` run)

- **105 is independent** (P2, L, MED risk). Retires the global **Backend**
  dropdown (shipped by 083) as the wrong abstraction: users think in
  **providers** (Claude, Codex) and **models**, not in CLI-vs-API transports.
  The Composer and the Settings default-model picker become a grouped
  `ModelSelect` (`[ProviderIcon] model`, one group per provider — Codex models
  `gpt-5-codex`/`gpt-5` finally reachable). The Backend dropdown is **replaced**
  by a **Providers** section: one card per provider with a Ready/Not-configured
  badge and a per-transport (CLI + API) enable toggle + live ready pill. The run
  `backendId` is now **derived** — `pickBackendId` picks the first ready+enabled
  transport (CLI before API), falling back to the first enabled transport.
- **Adds a `backends:status` IPC** (`BackendStatus` over `PlanfoldAgent`; an
  optional `status()` on `AgentBackend`). CLI readiness = `claude`/`codex`
  respond to `--version` (new `cli-detect.ts`); API readiness = key in keychain
  (`hasSecret`, already shipped by 081). **Login detection is deliberately
  deferred** (decided with the maintainer) — installed-but-not-logged-in shows
  green and fails at run time with the CLI's auth error.
- **Honors the shipped architecture**: no `src/shared/providers.ts` and no
  `provider` field on `GenerateRequest` — "provider" is a renderer-only grouping
  in `models.ts`; dispatch keeps using `backendId`. The main-side
  `DEFAULT_BACKEND_ID` (`registry.ts`) stays as the IPC fallback; only the
  renderer `BACKENDS`/`DEFAULT_BACKEND_ID`/`settings.defaultBackendId` are
  removed (the migration in `useSettings` upgrades old payloads).
- **Conventions**: all new UI is Tailwind utilities with existing tokens (green
  `text-done`, red `text-danger*`, neutral `bg-subtle`/`text-ink-soft`) — no
  `global.css` edits, no `dark:` variants, no new tokens. Brand icons are inline
  SVG (`ProviderIcon.tsx`) — simplified stand-ins that **must be swapped for the
  official brand paths** before release (a Done criterion + STOP condition).
- **Two deferred follow-ups** (do not scope-creep 105): (1) hard-blocking a run
  when no transport is ready (105 instead dispatches + surfaces the native
  backend error); (2) CLI login/auth detection beyond PATH presence.

### Default plan-commands batch 106 (from the 2026-06-26 `/improve plan` run)

- **106 is independent** (P2, S–M, LOW risk). Adds a free-form **"Default
  commands & skills"** list under Settings → Models & generation; entries (e.g.
  `/writing-plans`) are **prepended to the prompt** of every **create**
  generation via the one shared `buildPrompt` chokepoint (`runner.ts`), so all
  four backends inherit it with a single edit. No IPC change (the optional
  `commands` field rides the existing `GenerateRequest`), no filesystem
  discovery (free-form entry by decision), revise/edit prompts unchanged.
- **Overlaps 105's files** — both edit `useSettings.ts`, `SettingsView.tsx`'s
  `ModelsSection`, and `App.tsx`'s create `gen.start`. Disjoint *intent* (105
  reworks the model/backend picker; 106 adds the commands row), but sequence the
  two and run drift checks — whichever lands second carries the other's
  additions forward (105 removes `defaultBackendId`; 106 adds `defaultCommands`).

### Per-plan composer blocking 108 (from the 2026-06-27 `/improve plan` run on the approved spec)

- **108 is independent** (P2, S, LOW risk). Single-prop renderer fix from the
  approved spec `docs/specs/2026-06-27-per-plan-composer-blocking-design.md`:
  `App.tsx:644` wires the `<Composer>` `busy` prop to the global generation flag
  (`generatingPath !== null`), so the composer is blocked on **every** view while
  any plan generates. Re-route it to the already-computed per-view flag
  `isStreaming` (`App.tsx:472`, already gating `RunStatusBar`) so only the
  on-screen generating plan blocks its composer; plan B and the new-plan screen
  stay usable. Adds one `App.test.tsx` regression test modeled on the existing
  "navigating to another plan during generation" test. The dropped-subscription
  edge case (starting plan B while A is in-flight) is documented-accepted, not
  in scope.

### Landing page 116 (from the 2026-06-27 `/improve plan` run)

- **116 is fully independent** (P2, L, LOW risk) and **touches nothing in the
  shipping app**. It creates a new top-level `landing/` directory holding a
  self-contained **Vite + React + TS + Tailwind v4** marketing site with its own
  `package.json`/build (run with `pnpm -C landing <cmd>`); the only edit outside
  `landing/` is this index's status row. Verification is the build + typecheck
  gates plus a manual visual checklist (no unit-test harness in the standalone
  project, by design).
- **Brand-derived design** ("The Drafting Table"): warm paper `#fcfbf9` + ink
  `#1e1b17` + indigo accent `#5b53e0`, with the product's To-do/Doing/Done
  status triad (grey/amber/green) as the recurring motif and a dark "workshop"
  hero/CTA. Fonts: Instrument Serif (display) + Hanken Grotesk (brand body) +
  JetBrains Mono. Tokens are **copied** from the app's `global.css`/`models.ts`
  (not imported) — if the app rebrands or the model lineup changes, update
  `landing/`'s tokens/copy to match.
- **Intentionally dependency-free** beyond `react`/`react-dom`: all motion is
  CSS + IntersectionObserver, all respecting `prefers-reduced-motion`. A Done
  criterion forbids adding an animation/UI library; a WebGL shader hero, real
  screenshots, email-capture wiring, and a deploy/CI target are explicitly
  **deferred follow-ups**, not part of 116.

### Direction batch 071 — new renderer block types (from the 2026-06-25 block-types direction pass)

- **071 is independent** (P3, L). Adds seven new plan-format block shapes through
  the identical 8-touch pipeline the existing `fork`/`diagram`/`tasks` blocks use.
  It is structured as **seven independent phases**, each shippable as its own
  commit: callout (static) → ref/file-chips (static) → code diff (static) →
  criteria (interactive) → questions (interactive) → matrix (interactive) →
  sequence diagram (extends the existing `DiagramBlock`, no new kind).
- **No dependency on the Tailwind work** (061/065–067): the block surface is not
  yet migrated to Tailwind (see README 204-208), so 071 adds new classes to
  `global.css` using existing tokens; when the block-surface Tailwind migration
  lands, 071's classes migrate alongside `.fork`/`.tasks` with the same recipe.
- **Two follow-ups are explicitly deferred out of 071** (do not scope-creep):
  (1) open-in-editor for file chips needs new IPC + path validation — territory
  of plan 042; (2) full Mermaid rendering needs a heavy bundle decision — 071
  ships a dependency-free `sequence` kind instead.
- **Supersedes the prior rejection** of "more block types" (see Findings below):
  that note was about the *existing* three blocks already being rendered, not a
  verdict against *new* ones. 071 pursues new ones.

### Direction batch 133 — decision-log + timeline blocks (read-only v1)

- **133 is independent** (P3, M, LOW risk). Follows the **identical 071 pipeline**
  (type → parse → serialize → component → `PlanDocument` switch) to add two more
  plan-format block kinds: `decisions` (a `DecisionItem` log with id + status
  `proposed`/`accepted`/`rejected`) and `timeline` (a `TimelinePhase` list with
  label, optional `date`, and a `done` flag). **v1 is intentionally static /
  read-only** — no interactive toggling, no write-back mutation, and the agent
  contract (`plan-contract.md`) is **not** updated (a follow-up owns agent adoption
  + interactive editing). The timeline grammar emits `done` as a post-paren token
  (regex group2) rather than inside `phase(done)` so `parse → serialize → parse` is
  a clean fixed point; the round-trip test locks it. No `global.css`/token/IPC
  changes — pure Tailwind-in-JSX on existing tokens.

### Multi-backend / Anthropic-API build batch 080–083 (from the 2026-06-26 `/improve plan` run on the 051 spike)

This batch turns the **completed design spike** (`docs/specs/2026-06-25-multi-
backend-agent-design.md`, Plan 051 DONE) into a shippable second backend. All
written against commit `c49af80` on 2026-06-26. The spike's interface extraction
(`AgentBackend` + `ClaudeCliBackend`) already landed in the repo; what was
missing — and what this batch builds — is the registry wiring, encrypted key
storage, the Anthropic API agent loop, and the settings UI.

- **Execution order: 080 → 081 (parallel) → 082 → 083.** 080 and 081 are
  independent and can land in either order / in parallel. 082 needs both. 083
  needs all three.
- **080** (S, behavior-preserving) inserts `getBackend(req.backendId ?? 'claude-cli')`
  dispatch and adds the `backendId` field. `claude-cli` stays the only registered
  backend and the default, so nothing changes for users until 082/083 land. The
  Plan 041 IPC characterization tests are the behavior-preservation guard.
- **081** (M, security) adds `safeStorage`-encrypted key storage + `setApiKey`/
  `hasApiKey`/`deleteApiKey` IPC. **There is deliberately no key-read path to the
  renderer** — `getSecret` is main-process only (consumed by 082). Spike §5 Q2
  makes keychain storage a hard requirement.
- **082** (L) is the real work: an in-process agent loop against the Anthropic
  Messages API (stream a turn → execute `Read`/`Grep`/`Glob` bounded to
  `contextDirs` → feed `tool_result` back → repeat). Reuses `mapClaudeEvent`
  (text/thinking deltas) and `activityKind`/`describeTool` (tool activity)
  unchanged — the spike (§4) proved the `AgentEvent` vocabulary already covers
  the API stream. Adds `@anthropic-ai/sdk` + `fast-glob`.
- **083** (M, renderer-only) adds the Backend dropdown (Models section) and the
  API-key field (Developer section), and threads `backendId` into the three
  `gen.start` calls in `App.tsx`.

**Reconciliation with the Codex plans — RESOLVED 2026-06-26.** The conflict this
note used to flag (a *parallel* `Provider` registry in `src/shared/providers.ts`
vs this batch's `AgentBackend`/`backendId` registry) is settled: **the
`AgentBackend` registry won.** It is the committed, shipped code
(`src/main/agent/backend.ts` + `registry.ts`, Plans 080–083 all DONE). The Codex
plans were rewritten to build on it — 023 is now a Codex **CLI** backend
(`codex-cli`) and 085 a Codex **API** backend (`codex-api`, OpenAI Responses).
There is no `src/shared/providers.ts` and there will not be. The old 080 STOP
condition about "two registries to merge" is therefore moot.

### Cross-batch overlaps (maintainer: reconcile before executing both)

- **~~`provider-registry-and-codex-runner` vs 051~~ / ~~`settings-providers-and-
  composer-picker` vs 045~~ — RESOLVED 2026-06-26.** These overlaps existed because
  the old Codex plans (023/024/025) introduced a parallel `Provider` registry and a
  parallel settings store. Both are moot now: the `AgentBackend`/`backendId`
  architecture shipped (080–083, 045 all DONE), 023 was rewritten onto it, and
  024/025 are SUPERSEDED. The rewritten 023 and the new 085 touch
  `src/main/agent/`, `src/main/index.ts`, `src/renderer/src/models.ts`, and (085)
  `SettingsView.tsx` — none touch `useSettings.ts` or `src/shared/agent.ts`/`ipc.ts`,
  so the 045/051 overlaps no longer apply.
- **042 (IPC path validation, TODO) vs 023/085:** 042 and the rewritten Codex
  plans both modify `src/main/index.ts` (042 hardens handlers; 023/085 add one
  `registerBackend` line each). Disjoint regions, but sequence them and run the
  respective drift checks; 041's characterization tests are the safety net.
- **053 (their Settings-nav dividers/slim-buttons) vs 067 (my Settings→Tailwind
  migration) and 064 (my focus-visible a11y):** all three touch
  `src/renderer/src/components/settings/SettingsView.tsx` and the `.settings-nav*`
  rules in `global.css`. 053 is a small, CSS-only polish (group dividers via a new
  `.settings-nav-group` class + slightly slimmer `.settings-nav-item` padding) and
  keeps `all:unset`. **Recommended sequence:** land 053 first (quick visual win),
  then 064 (adds `.settings-nav-item:focus-visible` to the still-`all:unset`
  button), then 067 (migrates the whole Settings surface — including 053's nav
  work — to Tailwind and folds the divider/slimming into utility classes; 067's
  drift check (`634b5de..HEAD`) will surface 053's edits so the executor carries
  them forward rather than reverting them). If 067 lands first, re-apply 053's
  divider+slimming as utilities during 067. Either way only one should "own" the
  final nav styling.

### Extra agent config 135 (from the 2026-06-27 `/improve plan` run)

- **135 is independent** (P2, M, LOW risk). Lets advanced users append
  **extra CLI args** and set a **run timeout** per CLI backend (`claude-cli`,
  `codex-cli`), persisted in `Settings.backendConfig` (Developer section) and
  threaded into all three `gen.start` call sites in `App.tsx`. Two new optional
  `GenerateRequest` fields (`extraArgs`, `timeoutMs`) ride the existing `agent:start`
  IPC — no IPC/shared-transport change. **API backends are out of scope** (they
  don't shell out). The load-bearing piece is the **shell-injection guard**: every
  extra arg is validated against `/^[\w./:=-]+$/` (no spaces/quotes/`&`/`|`/`;`);
  args that fail are **dropped + logged**, never passed to the shell. Tighten the
  charset further if a bypass is ever found — never relax it.

## Tooling

This project uses **pnpm** (the lockfile is `pnpm-lock.yaml`; `package-lock.json`
was removed in commit `eb6f9e3`). Verification commands across all plans:
`pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm dev`. Run from the
repo root `E:\development\projects\planfold`.

> **`main` is GREEN.** 212 tests pass as of commit `bf9eac6`. The earlier
> warning about a failing roundtrip test was a stale hypothesis from the audit
> — `src/shared/plan-format/roundtrip.test.ts` was added in `bf9eac6` and
> passes (parse → serialize → parse is a fixed point, including `- [/]` doing
> items). Plan 049 is unblocked.

## Completed (archive)

These plans were executed before this index existed. Their bodies remain in
`docs/plans/old/` in their original format for historical reference — they were
**not** rewritten into the handoff template (already shipped).

| Date       | Plan                                                                                                                                                                 | Status |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 2026-06-24 | Core plan format and vault (`old/2026-06-24-planfold-core-plan-format-and-vault.md`)                                                                                 | DONE   |
| 2026-06-24 | App shell and renderer (`old/2026-06-24-planfold-app-shell-and-renderer.md`)                                                                                         | DONE   |
| 2026-06-24 | Agent streaming and live activity (`old/2026-06-24-planfold-agent-streaming-and-live-activity.md`)                                                                   | DONE   |
| 2026-06-24 | Polish: config editing & organize (`old/2026-06-24-planfold-polish-config-editing-organize.md`)                                                                      | DONE   |
| 2026-06-25 | UI polish: composer, editing, tree (`old/2026-06-25-planfold-ui-polish-composer-editing-tree.md`)                                                                    | DONE   |
| 2026-06-25 | Fixes: cancel idempotency, runId filter, double-save, stderr, vault guards (`old/2026-06-25-fix-cancel-idempotency-runid-filter-double-save-stderr-vault-guards.md`) | DONE   |
| 2026-06-25 | UI component library (`old/2026-06-25-ui-component-library.md`)                                                                                                      | DONE   |
| 2026-06-25 | Radix primitives migration (`old/2026-06-25-radix-primitives-migration.md`)                                                                                          | DONE   |
| 2026-06-25 | Renderer scroll and hover block (`old/2026-06-25-renderer-scroll-and-hover-block.md`)                                                                                | DONE   |
| 2026-06-25 | Vault tree view redesign (`old/2026-06-25-vault-tree-view-redesign.md`)                                                                                              | DONE   |
| 2026-06-25 | UI sans font: Inter → Hanken Grotesk (`old/2026-06-25-ui-sans-font-hanken-grotesk.md`)                                                                               | DONE   |
| 2026-06-25 | Workspace header — early draft (superseded by plan 007) (`old/001-workspace-header.md`)                                                                              | DONE   |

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
- **Direction — more block types / plugin system**: ~~the three documented
  plan-format block types (fork/diagram/tasks) are all already rendered with
  components and tests, so that angle is weak. Not pursued.~~ **SUPERSEDED by
  plan 071** — that rejection was about the *existing* blocks already being
  rendered, not new ones. 071 adds seven new block kinds (callout, ref, code,
  criteria, questions, matrix, sequence).

From the 2026-06-25 **UI** `/improve` audit (061–068 batch):

- **UI-03 — `<Button>` variants undermined by override classes**
  (`newplan`, `rail-foot-btn`, `composer-send`, `ctl`, `btn stop`): real, but
  not a standalone plan — each override class is _removed_ by the surface that
  owns it (Composer's in 065, rail/tree's in 066, Settings back in 067). The
  migrations are the fix.
- **UI-06 — Settings + header raw `<button>`s bypass `<Button>`**: folded into
  067 (`.settings-back` → `<Button>`) and 063 (header status → `<SingleSelect>`
  with a custom `.pill` trigger). Not standalone.
- **"Purge `global.css` entirely"**: deferred. 065–067 intentionally leave a
  small documented residue (`.rstat` `::before` status dots shared across
  surfaces; Radix collapse/expand keyframes + `prefers-reduced-motion`) that
  genuinely needs CSS. A future "StatusDot component + `@theme` animations" plan
  could finish the purge; low value vs. the surface migrations.
- **`ProseEditable` contentEditable fragility**: investigated, not worth a plan.
  It commits on `onBlur` only (not per keystroke) and ReactMarkdown re-renders
  only on `markdown` change, so there is no perf or reconciliation bug today.
  Revisit if block editing expands.
- **Direction D1 — system/auto theme**: `getInitialTheme` reads
  `prefers-color-scheme` once but adds no `matchMedia` listener; Settings copy
  says "System theme is coming later." Adding a `system` option + listener is a
  clean small win but is a product call — deferred. (Would extend 062's
  `SegmentedControl` options, not a new component.)
- **Direction D2 — semantic token scale (`--surface-1/2`, `--content-muted`,
  radii/spacing scales)**: would professionalize the 065–067 migrations but is
  not required — the existing token set is adequate and the migrations reference
  it directly. Deferred as a separate design pass after the migrations land.

From the 2026-06-26 `/improve` audit (090–092 batch — recorded so they aren't
re-audited):

- **SEC (readPlan/writePlan skip `assertInsideVault` when no vault is
  configured)**: real defense-in-depth gap, but **already owned by plan 042**
  ("unconditional `readPlan`/`writePlan` path validation"). Not a new plan — do
  not duplicate; 042 covers it.
- **TECHDEBT — array index as React key in `PlanDocument` (`key={i}`)**: blocks
  are append-only during streaming (no reorder/insert/delete), so position keys
  are safe today. A stable `id` would require threading IDs through the whole
  plan-format type/parse/serialize layer (invasive, MED risk) for no current
  payoff. Deferred; revisit only if block reordering/insertion is added.
- **TECHDEBT — `parseBlocks`/`serializeBlock` fence-parsing duplication / extract
  a block-handler registry**: premature. Only four block kinds exist on `main`
  (`prose`/`fork`/`diagram`/`tasks`); the duplication is modest. This becomes
  worth a factory only **after** plan 071 actually lands the seven new kinds —
  fold the registry refactor into 071 (or a 071 follow-up), not now. (Note:
  commit `95b6cc7` is `feat(plans):` — it added the 071 *plan doc*, not the
  block implementation; `parse.ts`/`serialize.ts` still handle four kinds.)
- **BUG — `PlanDocument` `switch(block.kind)` has no `default` / `never`
  exhaustiveness check**: low value today (TypeScript already enforces the union;
  no unknown kind can reach it). Worth adding a `default: assertNever(block)`
  arm *as part of* plan 071 when new kinds land, not standalone.
- **PERF/TECHDEBT — `PlanDocument` callback arrays re-allocate per parse**:
  overlaps plan **050** (stabilize `PlanDocument` callbacks, render-count
  regression test). Fold into 050; not a separate plan.
- **TESTCOV/DX — per-block round-trip fixtures, exhaustiveness test, un-memoized
  block lint rule, mutations API doc**: all forward-looking artifacts tied to the
  unbuilt 071 block work. Address them inside 071's phases; nothing to plan on
  `main` today.

### Backend service 160 — client plans 161–164 consume this contract

Plan 160 delivers the standalone Hono backend (`backend/`) with a stable HTTP API
contract covering auth (`/auth/*`), feature flags (`/config`), feedback
(`/feedback`), and changelog (`/changelog`). **Plans 161–164 are the Electron-side
client implementations** that call these endpoints: 161 wires the magic-link auth
flow (request/verify code, store token in `safeStorage`); 162 polls `/config` for
flags and renders the announcement banner; 163 replaces the local `feedback.ts`
JSON backend with an HTTP POST to `/feedback`; 164 pulls the changelog from
`/changelog` instead of static data. All four depend on the exact JSON shapes
documented in `docs/plans/160-backend-service.md` — do not change endpoint
response shapes without coordinating with 161–164 executors.
