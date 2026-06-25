# Project conventions

## Plans

Implementation plans live in `docs/plans/`. The index/status table is
`docs/plans/README.md`. Completed and historical plans are archived under
`docs/plans/old/`.

Do not create or recreate a top-level `/plans/` directory — that is a legacy
location and is no longer used.

When executing plan, create a worktree and a branch for the plan execution changes.
Then create a PR in github with the changes.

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
