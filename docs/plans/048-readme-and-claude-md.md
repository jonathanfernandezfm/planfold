# Plan 048: Add a README and expand CLAUDE.md for onboarding

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**: `git diff --stat c7dd24c..HEAD -- README.md CLAUDE.md`
> If either file was added/changed since this plan was written, reconcile
> before proceeding (someone may have started this work).

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: docs
- **Planned at**: commit `c7dd24c`, 2026-06-25

## Why this matters

A product that markets itself as "A planner for developers" and shells out
to an external CLI (`claude`) has no README at the repo root and no setup
instructions anywhere. A new contributor (or agent executor) clones, runs
`npm install && npm run dev`, and hits a silent failure at the first
plan-generation because `claude` is not on `PATH` and that prerequisite is
documented nowhere. Separately, `CLAUDE.md` is 10 lines covering only the
plans-directory convention; the stack, the IPC boundary, the path aliases,
the CLI prerequisite, and the "npm, not pnpm" gotcha all exist but are
scattered across plan docs an agent will not auto-discover. Both gaps
create avoidable friction on a repo explicitly designed to be operated by
coding agents.

## Current state

- Root directory listing has NO `README.md` (confirmed by glob).
- `CLAUDE.md` is 10 lines, single section "## Plans" — points plans to `docs/plans/`, warns against a top-level `/plans/`. Nothing else.
- `docs/plans/README.md:62-76` documents the verification commands and the "npm, not pnpm" correction.
- `docs/to-do.md` lists future intent (auto-update, settings, auth, integrations) — useful context for a README "Roadmap" pointer.
- `docs/specs/2026-06-24-planfold-planning-tool-design.md` and `docs/specs/2026-06-25-ui-component-library-design.md` are current design specs.
- `src/main/agent/runner.ts:77` spawns `claude` (must be on `PATH`).
- `package.json:3` version `0.0.1`; `package.json:7-13` scripts: `dev`, `build`, `start`, `test`, `test:watch`, `typecheck`.
- Stack: Electron 31 + electron-vite + React 18 + TypeScript + Vitest + Tailwind v4 + Radix UI.

## Commands you will need

| Purpose        | Command                                          | Expected on success |
| -------------- | ------------------------------------------------ | ------------------- |
| Verify scripts | `npm run typecheck && npm test && npm run build` | all exit 0          |
| Markdown lint  | (none configured)                                | n/a                 |

## Scope

**In scope**:

- `README.md` (create at repo root).
- `CLAUDE.md` (expand in place; keep the existing "## Plans" section verbatim).

**Out of scope**:

- Do NOT create a `CONTRIBUTING.md`, `CHANGELOG.md`, or `.env.example` in this plan (a future plan can add them; the README can mention "to be added"). Add `.env.example` ONLY if you find env vars actually used at runtime — currently `runner.ts` uses none, so skip it.
- Do NOT add a license file (separate decision).
- Do NOT alter the design specs or existing plan docs.
- Do NOT write user-facing app documentation (the Help dropdown's Documentation link wiring is a separate plan/deferred item).

## Git workflow

- Branch: `advisor/048-readme-claude-md`
- One commit. Conventional message: `docs: add README and expand CLAUDE.md`.
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Create `README.md`

Create `E:\development\projects\planfold\README.md` covering, in this order:

1. **Title + one-line tagline** from `package.json` description: "Planfold — A planner for developers: beautiful, shapeable AI plans."
2. **What it is** — 2–3 sentences: an Electron desktop app that generates and revises Markdown plan documents in a user-chosen vault folder by orchestrating the `claude` CLI. Mention it is early (`v0.0.1`).
3. **Prerequisites** — explicitly call out:
   - Node.js (version matching `@types/node` `^20.14.0` — state "Node 20+").
   - npm (the repo uses `package-lock.json`; **do not use pnpm** — see `docs/plans/README.md` tooling note).
   - **The `claude` CLI must be installed and on `PATH`** (Planfold spawns it; generation will fail silently otherwise). Link to the CLI's install docs if known, else say "see the Claude CLI documentation."
4. **Getting started** — the exact commands:
   ```
   npm install
   npm run dev
   ```
5. **Scripts** table — copy the four verification commands + dev/build/start from `package.json`:
   | Command | Purpose |
   |---|---|
   | `npm run dev` | Start Electron + Vite dev |
   | `npm run build` | Build main/preload/renderer |
   | `npm start` | Preview a production build |
   | `npm test` | Run the Vitest suite |
   | `npm run typecheck` | Typecheck web + node projects |
6. **Architecture overview** — a short "three-process" diagram in text:
   - **Main** (`src/main/`) — Node/Electron; IPC handlers, vault filesystem (`vault.ts`), config (`config.ts`), agent runner that spawns `claude` (`agent/runner.ts`).
   - **Preload** (`src/preload/index.ts`) — `contextBridge` bridge; exposes the typed `window.planfold` API.
   - **Renderer** (`src/renderer/`) — React 18 app; UI kit in `src/renderer/src/ui/`, plan components in `src/renderer/src/components/`.
   - **Shared** (`src/shared/`) — typed contracts (`ipc.ts`, `agent.ts`) and the plan format (`plan-format/`).
   - Note the `@shared` and `@ui` path aliases (configured in `electron.vite.config.ts` and `vitest.config.ts`).
7. **Where things live** — one line each pointing at `docs/plans/` (implementation plans), `docs/specs/` (design docs), `docs/to-do.md` (informal roadmap).
8. **Contributing / agents** — a short paragraph: this repo is operated by coding agents; see `CLAUDE.md` for conventions; verification commands above are the source of truth.

Keep it factual and brief; do not invent features. Verify every command matches `package.json:7-13`.

**Verify**: the file exists; all script names match `package.json` exactly; the `claude` prerequisite is stated.

### Step 2: Expand `CLAUDE.md`

Append new sections AFTER the existing "## Plans" section (keep that section byte-for-byte unchanged — it is a load-bearing convention warning). Add:

```markdown
## Stack

Electron 31 + electron-vite + React 18 + TypeScript + Vitest + Tailwind v4

- Radix UI. The main process spawns the `claude` CLI to generate/revise
  plan documents; the renderer (React) talks to main over a typed IPC bridge.

## Verification commands

Run from the repo root with **npm** (there is a `package-lock.json`; do not
use pnpm):

| Command             | Purpose                                     |
| ------------------- | ------------------------------------------- |
| `npm run typecheck` | `tsc --noEmit` on web + node projects       |
| `npm test`          | Vitest suite                                |
| `npm run build`     | electron-vite build (main/preload/renderer) |
| `npm run dev`       | dev session                                 |

## Layout

- `src/main/` — Electron main: IPC (`index.ts`), vault fs (`vault.ts`),
  config (`config.ts`), agent runner (`agent/runner.ts`).
- `src/preload/index.ts` — contextBridge; exposes `window.planfold`.
- `src/renderer/src/` — React app. UI kit: `ui/` (Radix-based, aliased `@ui`).
- `src/shared/` — typed IPC + agent contracts and the plan format. Aliased
  `@shared`.

## Conventions

- Path aliases: `@shared` → `src/shared`, `@ui` → `src/renderer/src/ui`
  (see `electron.vite.config.ts`, `vitest.config.ts`).
- Tests are co-located as `*.test.ts(x)` next to source; jsdom env for `.tsx`.
- Commit style: conventional prefixes (`feat:`, `fix:`, `chore:`, `test:`,
  `docs:`, `style:`) — see `git log --oneline`.
- The `claude` CLI must be on `PATH` for agent features to work.
```

Do not duplicate the plans-convention warning already present at the top.

**Verify**: `CLAUDE.md` retains the original "## Plans" section verbatim; new sections appended below.

### Step 3: Cross-check

Re-read both files and confirm:

- Every script name in both files exists in `package.json:7-13`.
- No claim of a lint/format/CI command (those do not exist yet — Plan 049).
- The "npm, not pnpm" statement matches `docs/plans/README.md:62-76`.

**Verify**: `npm run typecheck && npm test` still exit 0 (docs-only change must not affect them).

## Done criteria

ALL must hold:

- [ ] `README.md` exists at the repo root.
- [ ] README states the `claude` CLI prerequisite and all four+ scripts matching `package.json`.
- [ ] `CLAUDE.md` original "## Plans" section is unchanged; new Stack/Verification/Layout/Conventions sections appended.
- [ ] No invented features or commands; every command matches `package.json`.
- [ ] `npm run typecheck` and `npm test` still exit 0.
- [ ] `docs/plans/README.md` status row updated.

## STOP conditions

Stop and report back (do not improvise) if:

- A `README.md` already exists at the root (drifted — reconcile instead of overwriting).
- The scripts in `package.json` differ from `dev`/`build`/`start`/`test`/`test:watch`/`typecheck` (do not invent commands).
- A lint/CI step appears to have been added since this plan was written (do not contradict it in README).

## Maintenance notes

- When Plan 049 (lint/format/CI) lands, UPDATE the README scripts table and the CLAUDE.md verification section to include `npm run lint`.
- If the `claude` CLI dependency is later abstracted behind a multi-backend adapter (Direction DIR-01), update the Prerequisites section accordingly.
- Keep the README scripts table and the `docs/plans/README.md` tooling note in sync — they describe the same commands.
