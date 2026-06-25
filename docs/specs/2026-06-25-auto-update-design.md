# Auto-update design spike

> **Status:** spike complete · **Date:** 2026-06-25 · **Plan:** 052
> **Scope:** design doc only — mechanism, hosting, code-signing, update UX, and
> open questions for the maintainer.
> Integrating `electron-updater`, adding a packaging tool, purchasing
> certificates, and shipping an update UI are all **deferred to a follow-on
> build plan**. No source, config, or dependency is changed by this spike.

---

## 0. Context and grounding

Planfold is a distributable Electron desktop app shipped at `v0.0.1`
(`package.json:3`) with **no update mechanism** today. `docs/to-do.md:1` leads
the maintainer's own roadmap with *"Updating the app. Sysstem to deliver
updates seamlessly"* (sic). There is no `electron-updater`, no
`electron-builder`/`electron-forge` publish config, and no `autoUpdater`
code anywhere in `src/main/`. Every user who installs a build today is
stuck on it unless they manually re-download.

Confirmed facts (read in the worktree at `HEAD` on branch
`advisor/052-auto-update-spike`):

| Fact                                          | Evidence                                                                                                  |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| App version                                   | `package.json:3` — `"version": "0.0.1"`                                                                   |
| No updater/packaging dependency               | `package.json:19-37` (deps), `package.json:38-63` (devDeps) — only Radix/React/tooling; no updater/builder |
| Build is compile-only, no installer step      | `package.json:9` — `"build": "electron-vite build"`                                                       |
| Lifecycle wiring, no autoUpdater              | `src/main/index.ts:152-166` (`whenReady`, `before-quit`, `activate`, `window-all-closed`)                 |
| `before-quit` drains in-flight agent runs     | `src/main/index.ts:155-158` — `for (const handle of runs.values()) handle.cancel(); runs.clear()`         |
| Window is context-isolated                    | `src/main/index.ts:33-51` — `contextIsolation: true`, `nodeIntegration: false`; `:43-45` nulls `mainWindow` |
| Renderer-bound sends are destroyed-guarded    | `src/main/index.ts:88-89` — `if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(...)` |
| IPC channel set (18 channels, no `update:*`)  | `src/shared/ipc.ts:33-52` — `IPC` const                                                                   |
| Renderer API surface                          | `src/shared/ipc.ts:12-31` — `PlanfoldApi`; bridged in `src/preload/index.ts:6-31` via `contextBridge`     |
| Renderer version constant                     | `src/renderer/src/version.ts:1-3` — imports `pkg.version` from `package.json` (build-time)                |
| Rail footer / Help dropdown (update UX site)  | `src/renderer/src/App.tsx:341-391`; version footer at `:386-388`                                          |

This spike supplies the design decisions so a build plan can execute without
re-litigating the tradeoffs. The highest-leverage unknown is code-signing
cost/complexity on Windows/macOS, which gates the whole feature.

> **Web-access note:** live verification of `electron-updater` /
> `electron-builder` / `electron-forge` docs and current (2026) certificate
> pricing was attempted but the documentation endpoints were unreachable from
> the execution environment. Library facts and cost figures below are per the
> plan's reconciled content and are marked **verify-current**; they must be
> re-confirmed before the build plan ships.

---

## 1. Hosting target and repo context (gating consideration)

**Confirmed by the executor (not just the reviewer):**

```
$ gh repo view --json visibility,name,owner
{"name":"planfold","owner":{"login":"jonathanfernandezfm"},"visibility":"PRIVATE"}
```

The repo is hosted on GitHub at `jonathanfernandezfm/planfold`
(`git remote -v` → `https://github.com/jonathanfernandezfm/planfold.git`) and
is **PRIVATE**.

**Implication — this is the central gating consideration, not a blocker:**

- GitHub Releases is the natural, zero-cost hosting target and the default
  `electron-updater` `provider: github` backend. It works for private repos.
- **However**, release assets on a *private* repo are only fetchable by
  *authenticated* requests (a token with `repo` scope). External end users
  installing Planfold cannot authenticate against a private repo, so they
  could not pull `latest.yml` or the installer. Therefore, before auto-update
  can serve real external users, **one** of the following must hold:
  1. The repo (or at least its Releases) is made **public** at distribution
     time, or
  2. Release artifacts are published to a **separate public channel** — e.g.
     a public static host (Cloudflare R2 / S3 + CloudFront / GitHub Pages)
     with `electron-updater` configured to a generic `provider: generic` URL,
     or
  3. A separate **public** distribution repo mirrors the release assets.

For the spike, GitHub Releases is the recommendation, with the public-channel
decision recorded as **open question Q1**. While the repo is private and there
is no external distribution yet, the updater can still be developed and tested
against authenticated fetches (e.g. a `GH_TOKEN` in the dev environment).

---

## 2. Mechanism trade-off matrix

Three realistic options for an Electron app in 2026. **Default recommendation:
`electron-builder` + `electron-updater`, hosted on GitHub Releases, with the
custom-check as a fallback if code-signing is deferred (see §3).**

### 2a. `electron-builder` + `electron-updater` (RECOMMENDED)

| Attribute            | Value                                                                                                                                                                                   |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Packaging tool       | `electron-builder` (produces NSIS/DMG/AppImage/deb + `latest.yml`)                                                                                                                      |
| Update runtime       | `electron-updater` checks a hosted `latest.yml` against `app.getVersion()`, downloads delta/full installer, **verifies signature**, and swaps on quit via `autoUpdater.quitAndInstall()` |
| Hosting              | GitHub Releases (`provider: 'github'`) or generic static (`provider: 'generic'`)                                                                                                        |
| macOS signing        | Required (notarization mandatory for Gatekeeper; see §3)                                                                                                                                |
| Windows signing      | Not required to function, but unsigned builds trip SmartScreen (see §3)                                                                                                                 |
| Effort               | **M** — add deps, packaging config, `autoUpdater` wiring, IPC + toast                                                                                                                   |
| User UX              | Best — background download, signature-verified, restart-on-quit swap                                                                                                                    |
| Signature verification | Yes (built-in; requires signing configured)                                                                                                                                           |

This is the dominant Electron update stack and the path of least resistance
for a single-maintainer app. `electron-updater` is purpose-built for this and
handles the `latest.yml` ↔ `app.getVersion()` comparison, the staged download,
and the quit-time install. The `before-quit` swap interoperability concern is
addressed in §4.

### 2b. `electron/forge` with the auto-update maker

| Attribute            | Value                                                                                                                                          |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Packaging tool       | `electron-forge` (makers + publishers; `@electron-forge/maker-*`, `publisher-*`)                                                              |
| Update runtime       | Forge's auto-update flow via `electron-squirrel` (Squirrel.Mac / Squirrel.Windows) or its `autoUpdate` integration                            |
| Hosting              | Forge publishers (GitHub, S3, etc.)                                                                                                            |
| macOS signing        | Required (same Gatekeeper reality)                                                                                                             |
| Windows signing      | Same SmartScreen tradeoff                                                                                                                      |
| Effort               | **M–L** — Forge's config-over-code is ergonomic but its update story is less commonly documented than `electron-updater`'s                    |
| User UX              | Good — comparable to `electron-updater` when fully wired                                                                                       |
| Signature verification | Via Squirrel's native checks                                                                                                                 |

Viable if the maintainer already prefers Forge's config style. **Not the
recommendation**, because (a) the `electron-updater` ecosystem has more
community documentation and troubleshooting coverage for a single maintainer,
and (b) Planfold already builds with `electron-vite`, which pairs naturally
with `electron-builder`. Forge would also re-introduce a build-tooling
decision (replacing the `electron-vite build` flow at `package.json:9`).

### 2c. Custom update-check (FALLBACK if signing is deferred)

| Attribute            | Value                                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Packaging tool       | None required (or any)                                                                                                                      |
| Update runtime       | Hand-rolled: fetch a hosted `version.json`, compare to `app.getVersion()` (semver), surface a toast + "open download page in browser" link |
| Hosting              | Any static host (raw GitHub, Pages, S3)                                                                                                    |
| Signing              | None — no in-place swap, so signing is moot for the update loop                                                                            |
| Effort               | **S** — a few dozen lines of main-process code + one IPC channel + a toast                                                                 |
| User UX              | Worst — user must manually download and reinstall; no staged background swap                                                               |
| Signature verification | None                                                                                                                                     |

This is the **cheapest path to "the app tells you a new version exists"** and
is the recommended fallback **only if** the maintainer decides to defer the
full in-place updater until code-signing is sorted. It exercises none of the
signature-verified swap machinery, so it can ship at `v0.0.x` with zero
signing and zero packaging-tool commitment.

### 2d. Recommendation summary

| Option                                | Effort | UX            | Ships without signing? | Default?                |
| ------------------------------------- | ------ | ------------- | ---------------------- | ----------------------- |
| `electron-builder` + `electron-updater` | M      | Best          | Yes (with caveats)     | **YES (target)**        |
| `electron/forge` auto-update          | M–L    | Good          | Yes (with caveats)     | No                      |
| Custom check                          | S      | Manual reinstall | Yes (natively)        | Fallback only           |

**Phased stance:** build the `electron-updater` loop and exercise it; if
code-signing cannot be procured in time, the `electron-updater` path can still
ship unsigned (with the SmartScreen/macOS-quarantine caveats in §3) and the
custom check is always available as a smaller interim option.

---

## 3. Code-signing decision (the gate)

Code-signing is the gating decision because it is the only piece that costs
real money and time, and because it determines whether updated builds open
cleanly on the target OS. Per OS (cost figures are **verify-current** — see
web-access note in §0):

### 3a. macOS

- **Apple Developer ID Application certificate** — membership in the Apple
  Developer Program, on the order of **USD 99/year** *(verify-current)*.
- **Notarization is effectively mandatory.** A downloaded, unsigned/non-notarized
  `.app` is blocked by Gatekeeper; users must right-click → Open or run
  `xattr -cr`, which is a severe trust/UX hit. Notarization is done via
  Apple's `notarytool` (formerly `altool`) as a post-build step.
- `electron-updater` on macOS will still *perform* the update without signing,
  but the **updated app will be quarantined** and prompt the Gatekeeper
  warning on first launch — defeating the point of seamless update.

### 3b. Windows

- **Code-signing certificate** — OV (Organization Validation) on the order of
  **USD ~200/year**; EV (Extended Validation) more, and requires a hardware
  token *(verify-current)*.
- **Not strictly required for `electron-updater` to function.** Unsigned
  builds update and install fine, but trigger **SmartScreen** warnings
  ("Windows protected your PC") that erode trust, especially for a new app
  with no established reputation. SmartScreen reputation accrues over time and
  faster for signed binaries.
- **Tradeoff statement:** ship unsigned-with-SmartScreen-warning now to
  exercise the update loop early, **or** gate the feature on procuring a cert.
  For a private app at `v0.0.1` with no current external distribution (see
  §5, Q5), the unsigned-early path is defensible.

### 3c. Linux

- AppImage / deb with **no signing by default**; lowest friction. Users on
  Linux are accustomed to checksum/manual verification. No gating cost.

### 3d. Phased recommendation

1. **Phase 1 (mechanism, no signing):** add `electron-updater` + packaging,
   exercise the update loop end-to-end on all three OSes. Document the
   SmartScreen (Windows) and Gatekeeper-quarantine (macOS) caveats in the
   release notes. This de-risks the IPC, lifecycle, and `latest.yml`
   plumbing while the cert decision is open.
2. **Phase 2 (signing):** once an Apple Developer ID and (optionally) a
   Windows OV cert are procured, wire notarization (macOS) and
   `signtool`/`electron-builder` signing (Windows) into the packaging
   config. Signature verification in `electron-updater` then becomes
   meaningful.

**Flagged as the key open question (Q3).** This spike does not procure, pick,
or commit to any certificate; it only scopes the decision.

---

## 4. Update-UX flow and lifecycle integration

This section describes the end-to-end flow **without implementing it**. The
build plan owns the code; the contracts here are what it must honour.

### 4a. When the check runs

- On `app.whenReady()`, **after** `createWindow()` (i.e. after the existing
  `src/main/index.ts:152-154` sequence), run an update check.
- **Throttle:** at most once per app launch and/or once per 24h, persisted in
  `userData` (alongside `planfold.json` at `src/main/index.ts:29-31`'s
  `configPath()` pattern). Never block startup on the check — fire it
  asynchronously after the window is shown.

### 4b. Surfacing availability — through the existing IPC bridge

Planfold isolates the renderer behind a preload bridge
(`src/main/index.ts:37-42` — `contextIsolation: true`, `nodeIntegration:
false`). **The update check must not bypass this.** New channels thread
through the same path as the existing 18 channels:

- the `IPC` const at `src/shared/ipc.ts:33-52`,
- the `PlanfoldApi` interface at `src/shared/ipc.ts:12-31`,
- the `api` object at `src/preload/index.ts:6-29` (each `ipcRenderer.invoke` /
  `ipcRenderer.on` mapping),
- the `ipcMain.handle` registrations in `src/main/index.ts:53-150`, and
- the destroyed-window discipline already used for `agentEvent` at
  `src/main/index.ts:88-89`.

**Proposed new channels** (names are the build plan's to finalize; these are
the recommended shapes):

| `IPC` key              | Channel name            | Direction        | Purpose                                                                              |
| ---------------------- | ----------------------- | ---------------- | ------------------------------------------------------------------------------------ |
| `updateCheck`          | `update:check`          | renderer → main  | Manually trigger a check (e.g. from the Help dropdown)                               |
| `updateAvailable`      | `update:available`      | main → renderer  | Push `{ version, releaseNotes? }` when a newer version is found                      |
| `updateDownloadState`  | `update:downloadState`  | main → renderer  | Push download progress / `downloaded` / `error` so the toast can reflect state       |
| `updateApply`          | `update:apply`          | renderer → main  | User clicked "restart to install" → main calls `autoUpdater.quitAndInstall()`        |

`updateAvailable` and `updateDownloadState` are main→renderer sends, mirroring
the existing `agentEvent` send at `src/main/index.ts:88-90` and its preload
`on*` subscription pattern at `src/preload/index.ts:14-18`. The build plan
must guard every main→renderer send with the same
`mainWindow && !mainWindow.isDestroyed()` check used at `index.ts:88`.

`PlanfoldApi` gains:
```ts
// to be added by the build plan (sketch — not implemented in this spike)
updateCheck(): Promise<void>
onUpdateAvailable(cb: (info: { version: string; releaseNotes?: string }) => void): () => void
onUpdateDownloadState(cb: (s: UpdateDownloadState) => void): () => void
updateApply(): Promise<void>
```

### 4c. UX placement — rail footer / Help dropdown

The non-blocking update affordance belongs in the **rail footer**, consistent
with the Settings/Help pattern already there:

- The rail footer lives at `src/renderer/src/App.tsx:341-391`.
- The Settings rail-foot button is at `:342-352`; the Help dropdown is at
  `:353-390`.
- The **version footer** `Planfold v{APP_VERSION}` is at `:386-388`, inside a
  `<div className="px-2.5 pt-1 text-[11px] text-[var(--ink-soft)]">` after the
  `DropdownMenuSeparator` at `:385`. `APP_VERSION` is imported at `:30` from
  `./version`.

This version footer is the **natural "Check for updates" affordance** — the
build plan should turn it into a clickable item (e.g. a new
`DropdownMenuItem` "Check for updates…" above the separator, and/or a badge on
the Help icon when `updateAvailable` has fired). The toast/badge text should
be non-blocking: *"Update available — restart to install."* with the actual
swap deferred to quit-time (see §4d).

> **Drift note:** the originating plan referenced `App.tsx:292-336` /
> `:331-333` for the rail footer and version footer. Those line numbers have
> drifted. The live line numbers (verified by reading the file in the
**worktree at HEAD**) are **`341-391` (rail footer) and `386-388` (version
footer)**, cited above.

### 4d. `before-quit` coexistence (critical sequencing note)

The existing `before-quit` handler drains in-flight agent runs
(`src/main/index.ts:155-158`):

```ts
app.on('before-quit', () => {
  for (const handle of runs.values()) handle.cancel()
  runs.clear()
})
```

`electron-updater`'s `autoUpdater.quitAndInstall()` performs the **quit-time
swap at the same lifecycle event**. The build plan **must sequence these** to
avoid quitting mid-agent-run or racing the installer:

1. On `updateApply` (user accepted), remember intent + call
   `autoUpdater.downloadUpdate()` if not already downloaded; do **not** quit
   yet.
2. On `update-downloaded`, if the user has accepted, trigger
   `autoUpdater.quitAndInstall()` — but **only after** the run-drain has
   completed. Recommended ordering in the `before-quit` handler:
   - first drain `runs` (existing logic),
   - then, **if a downloaded update is pending and the user accepted**, call
     `quitAndInstall()` (or set a flag the existing handler checks).
3. Safer alternative: only install on a **clean quit** (no active runs at
   quit time). If runs were active, defer the install to the next launch
   (the downloaded update persists in `userData`).

The build plan owns this sequencing; this spike only flags it as a required
coordination point with Plan 046's lifecycle handler.

### 4e. Version-source synchronization

Two version sources exist today and must agree once auto-update lands:

- **Main process:** `app.getVersion()` reads the **packaged** `package.json`
  at runtime. `electron-updater` compares `latest.yml` against this.
- **Renderer:** `src/renderer/src/version.ts:1-3` imports `pkg.version` from
  `package.json` **at build time** (Vite bundles it into the renderer).

Today both read the same `package.json:3`, so they stay in sync at build time
without a codegen step — **better than the originating plan assumed** (no
hand-maintained `version.ts` constant). The build plan should keep it this
way: bumping `package.json:3` is the single source of truth, and
`version.ts`'s import propagates it. The only caveat is that
`version.ts` is a **build-time** snapshot while `app.getVersion()` is
**runtime** — both resolve to the same value as long as the app is packaged
from the same `package.json`, which the build pipeline guarantees.

---

## 5. Open questions for the maintainer

These are decisions for the product owner. **This spike does not decide them
unilaterally**; it records options and a default recommendation each.

### Q1: Hosting target — GitHub Releases vs. custom static host?

**Default recommendation: GitHub Releases (`provider: 'github'`).** Zero cost,
native `electron-updater` support. **Gated by the private-repo reality (§1):**
until the repo/releases are public or assets are mirrored to a public channel,
auto-update can only serve authenticated fetches. Decision needed: make
public at distribution time, or stand up a public static host
(`provider: 'generic'`)?

### Q2: Packaging tool — `electron-builder` vs. `electron-forge`?

**Default recommendation: `electron-builder`.** Pairs naturally with the
existing `electron-vite build` flow (`package.json:9`), best-documented
`electron-updater` integration, lowest risk for a single maintainer. (See §2.)

### Q3: Code-signing budget/timeline — sign immediately or ship unsigned first?

**Default recommendation: phased** — ship the updater unsigned in Phase 1 to
exercise the loop, add signing in Phase 2 once an Apple Developer ID (~USD
99/yr) and optionally a Windows OV cert (~USD 200/yr) are procured. All cost
figures **verify-current**. This is the single biggest gate on the feature's
user-facing quality. (See §3.)

### Q4: Update channel strategy — stable only, or stable + beta?

Defer until there is a distribution. `electron-updater` supports
`allowPrerelease` and multiple `latest.yml` channels. For `v0.0.x` with no
external users, **stable-only** is the default; revisit when a beta audience
exists.

### Q5: Is there any installed user base today?

The repo is private and there is **no installer pipeline at all** today
(`package.json:9` is compile-only; no packaging step). The spike's value
depends on whether/when a distributable build is produced. If distribution is
far off, the maintainer may defer the whole feature — the STOP-condition flag
in the originating plan. **Recommendation:** still land the design decisions
(this doc) so the build plan is ready when distribution is decided.

---

## 6. Summary and inputs to the follow-on build plan

### What this spike established

1. **Hosting:** GitHub Releases is the default, **gated** by the private-repo
   → public-channel decision (Q1). Confirmed private via `gh`.
2. **Mechanism:** `electron-builder` + `electron-updater` is the recommended
   target; custom check is the deferred-signing fallback (§2).
3. **Signing:** phased — unsigned Phase 1 to exercise the loop, signed Phase 2
   once certs are procured (§3). Code-signing is the real gate.
4. **UX + lifecycle:** the update check runs after `createWindow()` on
   `whenReady`, throttled; surfaces via 4 new IPC channels (§4b) routed
   through the existing preload bridge; the affordance lives in the rail
   footer / Help dropdown at `App.tsx:341-391` (version footer `:386-388`).
5. **`before-quit` sequencing:** the updater's `quitAndInstall()` must
   coordinate with Plan 046's run-drain at `src/main/index.ts:155-158`
   (§4d) — drain first, then install on a clean quit.
6. **Version source:** `package.json:3` is the single source of truth;
   `version.ts:1-3` already imports it at build time, so no codegen step is
   needed (§4e).

### Inputs to the build plan (out of scope for this spike)

- Add `electron-builder` + `electron-updater` (or chosen alternative) as
  devDeps; add a packaging/publish script alongside `package.json:9`'s
  `build`.
- Add the 4 new update IPC channels (`update:check`, `update:available`,
  `update:downloadState`, `update:apply`) across `src/shared/ipc.ts`,
  `src/preload/index.ts`, and `src/main/index.ts` (§4b).
- Wire `autoUpdater` after `createWindow()` in the `whenReady` block
  (`src/main/index.ts:152-154`); sequence `quitAndInstall()` with the
  `before-quit` run-drain at `:155-158` (§4d).
- Add the renderer toast/badge + "Check for updates…" item in the rail footer
  / Help dropdown (`src/renderer/src/App.tsx:341-391`, version footer
  `:386-388`) (§4c).
- Resolve Q1–Q5 (hosting publicness, packaging tool, signing budget, channels,
  distribution timing).
- **Re-audit the chosen updater's security posture** before the build plan
  ships: signature verification only activates if signing is configured (ties
  to Q3), and the `latest.yml` transport should be HTTPS + pinned to the
  chosen host. *(verify-current — library docs were unreachable during this
  spike.)*

### Test responsibilities deferred to the build plan

This spike ships only a design doc — no code tests apply. The build plan is
responsible for: a unit test of the version-comparison (semver) logic, an IPC
characterization test extending Plan 041's harness
(`src/main/ipc.test.ts`) for the new `update:*` channels, and a manual smoke
of the full update round-trip on each target OS.
