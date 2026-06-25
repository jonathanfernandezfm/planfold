# Plan 052: Design spike — seamless app auto-update

> **Executor instructions**: This is a **design/spike plan**, not a
> build-everything plan. Investigate options, decide the update mechanism
>
> - hosting + code-signing scope, and produce a grounded design doc with
>   open questions for the maintainer. Do NOT integrate `electron-updater`,
>   set up code-signing, or publish a release in this plan. Run the
>   verification commands at each milestone. If anything in "STOP conditions"
>   occurs, stop and report. Update the status row in `docs/plans/README.md`.

> **Drift check (run first)**: `git diff --stat c7dd24c..HEAD -- package.json src/main/index.ts docs/specs/2026-06-24-planfold-planning-tool-design.md`
>
> **Already reconciled (2026-06-25):** Plan 046 has landed, so
> `src/main/index.ts` now contains the `before-quit` run-drain handler, the
> `mainWindow.on('closed')` nulling, and the `isDestroyed()` guard on the
> agent-event send. `package.json` gained lint/format scripts (Plan 049) but
> still has NO updater/packaging dependency. The excerpts below reflect HEAD.

## Status

- **Priority**: P3
- **Effort**: L (spike scope: M; full implementation deferred)
- **Risk**: MED
- **Depends on**: none (but benefits from Plan 046's Electron lifecycle work landing first, since update prompts interact with quit)
- **Category**: direction
- **Planned at**: commit `c7dd24c`, 2026-06-25

## Why this matters

Planfold is a distributable Electron desktop app at `v0.0.1` with no
update mechanism. `docs/to-do.md` leads with "Updating the app. System to
deliver updates seamlessly" — the maintainer's own #1 roadmap item. There
is no `electron-updater`, no `electron-builder`/`electron-forge` publish
config, and no `autoUpdater` code in `src/main/index.ts`. Every user who
ever installs a build is stuck on it forever unless they manually
re-download. This spike produces the design decisions (mechanism, hosting,
code-signing scope, update UX) so a build plan can execute without
re-litigating the tradeoffs — the highest-leverage unknown is code-signing
cost/complexity on Windows/macOS, which gates the whole feature.

This is direction work: the release-infrastructure choices (where to host
releases, whether to pay for code-signing certificates) are business
decisions for the maintainer. This plan supplies grounded options.

## Current state

- `package.json:3` — `"version": "0.0.1"`.
- `package.json:19-37` (dependencies) and `:38-63` (devDependencies) — NO `electron-updater`, NO `electron-builder`, NO `electron-forge`. There is no packaging/publish configuration. (Plan 049 added `eslint`/`prettier`/`typescript-eslint` only.)
- `package.json:7-18` (scripts) — `build` is `electron-vite build` (compiles main/preload/renderer to `out/`); there is no installer/packaging step.
- `src/main/index.ts:152-166` — the app lifecycle wiring: `app.whenReady()` → `registerIpc()` + `createWindow()` + a `before-quit` handler (drains `runs` — added by Plan 046), plus `activate` and `window-all-closed` handlers. **No `autoUpdater` import or check.** The existing `before-quit` handler is where an `electron-updater` quit-time swap would need to coexist.
- `src/main/index.ts:33-51` — single `BrowserWindow`, `contextIsolation: true`, `nodeIntegration: false`, with a `mainWindow.on('closed')` listener that nulls the reference (Plan 046). These constraints mean an update-check UI must surface through the preload IPC bridge.
- `src/main/index.ts:87-90` — the agent-event send is guarded by `mainWindow && !mainWindow.isDestroyed()` (Plan 046). New update channels should follow the same destroyed-window discipline.
- `src/shared/ipc.ts` — the `IPC` const enumerates 18 channels (`config:*`, `vault:*`, `agent:*`, `dialog:*`). There are NO `update:*` channels today; the design doc must specify the new channel names (e.g. `update:available`, `update:apply`) this spike proposes.
- `docs/to-do.md:1` — explicit #1 roadmap item.
- `docs/specs/2026-06-24-planfold-planning-tool-design.md` — notes Planfold as a distributable desktop app; update mechanism is not specified in the spec (this spike fills that gap).
- **Repo context (confirmed by the reviewer during reconciliation):** the project is hosted on GitHub at `jonathanfernandezfm/planfold` and the repo is **PRIVATE**. This matters for the hosting recommendation: GitHub Releases works for private repos, but distributing updates to *external* end users requires a public release channel — flag this as a gating consideration in the doc (Step 1 / open questions).
- **Structural exemplar:** `docs/specs/2026-06-25-multi-backend-agent-design.md` (Plan 051's spike output) is the established format for a Planfold design spec — header block (`> Status / Date / Plan`), numbered sections, grounded `file:line` references, explicit "deferred to build plan" scope. Match its shape.

## Commands you will need

| Purpose | Command                                                 | Expected on success |
| ------- | ------------------------------------------------------- | ------------------- |
| Verify  | `npm run typecheck`                                     | exit 0              |
| Verify  | `npm test`                                              | all pass            |
| Inspect | `gh repo view --json visibility,name` (if gh available) | JSON output         |

## Scope

**In scope (spike deliverables)**:

- A design doc at `docs/specs/2026-06-25-auto-update-design.md` (new) covering: the chosen update mechanism, the hosting target, the packaging tool decision, the code-signing scope per OS, the update-UX flow, and the open questions.
- A trade-off matrix in the doc comparing at minimum: `electron-updater` (electron-builder) vs. `electron/forge` auto-update vs. a custom update-check.
- A cost/effort breakdown for code-signing on Windows (cert cost) and macOS (Apple Developer ID + notarization), since that is the gating decision.

**Out of scope**:

- Do NOT integrate any updater library or add a packaging tool as a dependency in this plan.
- Do NOT purchase certificates or create signing identities.
- Do NOT publish a release or draft a GitHub Release.
- Do NOT implement the update-check UI in the renderer.

## Git workflow

- Branch: `advisor/052-auto-update-spike`
- One commit adding the design doc. Conventional message:
  `docs(specs): auto-update design spike`
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Confirm the hosting + repo context

**Already confirmed by the reviewer** (do not re-run unless you doubt it): the repo is hosted on GitHub at `jonathanfernandezfm/planfold` and is **PRIVATE** (verified via `gh repo view --json visibility,name,owner`). Record this fact in the design doc, and call out the implication: GitHub Releases is the natural hosting target, but because the repo is private, updates can only be served to *authenticated* fetches unless releases are published to a public channel (e.g. a separate public release artifact bucket, or making the repo/releases public at distribution time). This is a gating consideration, not a blocker for the spike.

If you want to re-verify and `gh` is unavailable in the worktree, record "confirmed by reviewer 2026-06-25: GitHub, private" and flag the assumption.

**Verify**: the fact and its private-repo implication are recorded in the design doc's hosting section.

### Step 2: Mechanism trade-off matrix

In the design doc, compare the realistic options for an Electron app in 2026:

1. **`electron-builder` + `electron-updater`** — the dominant combo. `electron-updater` checks a hosted `latest.yml` against `app.getVersion()`, downloads the delta/full installer, verifies signature, and swaps on quit. Requires code-signing on macOS (notarization mandatory for Gatekeeper) and benefits from it on Windows (SmartScreen reputation).
2. **`electron/forge` with the auto-update maker** — Forge's newer publishing + update flow; integrates with its own makers. Viable if the team prefers Forge's config-over-code.
3. **Custom update-check** — a lightweight "is there a new version?" IPC + a download link, no in-place swap. Cheapest to build, worst UX (manual reinstall). Useful as a fallback if code-signing is deferred.

For each: what it requires (packaging tool, hosting, signing), rough effort (S/M/L), and the user UX (background download + restart-on-quit vs. manual).

**Verify**: the matrix is in the doc with a clear recommendation (default recommendation: `electron-builder` + `electron-updater` hosted on GitHub Releases, with the custom-check fallback if signing is deferred).

### Step 3: Code-signing decision (the gate)

Document, per OS:

- **macOS**: Apple Developer ID Application certificate ($99/yr) + notarization (altool/notarytool) is effectively mandatory for users to open a downloaded build without manual Gatekeeper bypass. Without it, `electron-updater` on macOS still works but the updated app will be quarantined.
- **Windows**: code-signing certificate (OV ~$200/yr, EV more) is NOT strictly required for `electron-updater` to function, but unsigned builds trigger SmartScreen warnings that erode trust. State the tradeoff: ship unsigned-with-SmartScreen-warning now, or gate the feature on a cert.
- **Linux**: AppImage/dpkg with no signing by default; lowest friction.

Recommend a phased path: ship the auto-update mechanism unsigned first (with the SmartScreen/macOS-quarantine caveat documented) so the update loop is exercised, then add signing as a follow-on once a cert is procured. Flag this as the key open question for the maintainer.

**Verify**: the per-OS signing section is in the doc with a phased recommendation.

### Step 4: Update-UX flow + lifecycle integration

Describe the end-to-end flow without implementing it:

- On `app.whenReady()`, after `createWindow()`, run an update check (throttled — at most once per app launch / once per day).
- Surface availability through the EXISTING IPC bridge (`src/shared/ipc.ts`) — add a new channel in the design (e.g. `IPC.updateAvailable`) rather than calling renderer directly, preserving `contextIsolation`.
- UX: a non-blocking toast/badge in the rail (consistent with the Settings/Help rail-footer pattern in `App.tsx:292-336`) with "Update available — restart to install." Defer the actual swap to `before-quit` (coordinate with Plan 046's `before-quit` handler — quit-time is when `electron-updater` performs the swap).
- The `Help` dropdown's version footer (`App.tsx:331-333` `Planfold v{APP_VERSION}`) becomes the natural "Check for updates" affordance.

Record the new IPC channel name(s) and the `preload`/`shared/ipc.ts` additions the build plan will need.

**Verify**: the UX flow + IPC additions are specified in the doc.

### Step 5: Open questions for the maintainer

Record explicitly (do not decide unilaterally):

1. Hosting target — GitHub Releases (default) vs. a custom static host.
2. Packaging tool — `electron-builder` (default recommendation) vs. `electron-forge`.
3. Code-signing budget/timeline — sign immediately or ship unsigned-with-warning first.
4. Update channel strategy — stable only, or stable+beta?
5. Whether to ship the updater only after the app has a real distribution (is there any installed user base today at v0.0.1?).

**Verify**: questions documented; no code shipped that depends on the answers.

## Test plan

- This spike ships only a design doc — no code tests apply.
- If the maintainer later approves a build plan, that plan is responsible for: a unit test of the version-comparison logic, an IPC characterization test (extending Plan 041's harness) for the new update channels, and a manual smoke of the full update round-trip on each target OS.

## Done criteria

ALL must hold for the SPIKE to be considered complete:

- [ ] `docs/specs/2026-06-25-auto-update-design.md` exists with: the repo/hosting context, the mechanism trade-off matrix + recommendation, the per-OS code-signing decision + phased path, the update-UX flow + the new IPC channels, and the open-questions list.
- [ ] No updater or packaging dependency was added.
- [ ] No certificate or signing identity was created or purchased.
- [ ] `npm run typecheck` and `npm test` still exit 0 (docs-only).
- [ ] `docs/plans/README.md` status row updated (mark DONE when the design lands; the build plan is a separate future plan).

## STOP conditions

Stop and report back (do not improvise) if:

- The repo is not hosted on GitHub (so GitHub Releases is not the default) — report where it IS hosted before recommending a hosting target.
- Code-signing cost/scope is the maintainer's decision and they are unavailable — record the options and the recommendation, do not pick a path.
- The app has no current distribution (no installer pipeline exists at all) — flag that the spike's value depends on whether/when a distributable build is produced; the maintainer may defer the whole feature.

## Maintenance notes

- This spike's design doc is the input to a future build plan. When that plan runs, it will add `electron-builder`/`electron-updater` (or the chosen alternative), a packaging script, the new update IPC channels, and the renderer toast.
- Coordinate the `before-quit` swap with Plan 046's lifecycle handler — the updater's install-on-quit must coexist with the run-drain added there.
- The `APP_VERSION` source (`src/renderer/src/version.ts`, per the plan-009 README notes) and `package.json:3` must stay in sync once auto-update lands — `app.getVersion()` reads `package.json` at runtime in the main process, while `version.ts` is a renderer-side constant; a build step (or generating `version.ts` from `package.json`) will be needed in the build plan.
- Re-audit the chosen updater library's security posture (signature verification, the `latest.yml` transport) before the build plan ships — `electron-updater` verifies signatures only if signing is configured, which ties back to the code-signing decision.
