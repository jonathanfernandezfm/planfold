# Project conventions

## Plans

Implementation plans live in `docs/plans/`. The index/status table is
`docs/plans/README.md`. Completed and historical plans are archived under
`docs/plans/old/`.

Do not create or recreate a top-level `/plans/` directory — that is a legacy
location and is no longer used.

When executing plan, create a worktree and a branch for the plan execution changes,
then open a PR. Established conventions (observe across all existing worktrees):

- **Worktree location**: `.claude/worktrees/<branch>` (this dir is gitignored).
- **Branch naming**: `advisor/<NNN>-<slug>` for `/improve` plan execution
  (e.g. `advisor/042-ipc-path-validation`); use `feat/...` or `fix/...` for
  non-plan feature/bug work.
- **PRs**: use the `gh` CLI (installed) to push the branch and open the PR.

## Stack

Electron 31 + electron-vite + React 18 + TypeScript + Vitest + Tailwind v4

- Radix UI. The main process spawns the `claude` CLI to generate/revise
  plan documents; the renderer (React) talks to main over a typed IPC bridge.

## Verification commands

Run from the repo root with **pnpm**:

| Command              | Purpose                                     |
| -------------------- | ------------------------------------------- |
| `pnpm typecheck`     | `tsc --noEmit` on web + node projects       |
| `pnpm test`          | Vitest suite                                |
| `pnpm build`         | electron-vite build (main/preload/renderer) |
| `pnpm dev`           | dev session                                 |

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

## Styling (mandatory)

**All styling MUST use Tailwind utilities in JSX.** Do not add new component
selectors to `global.css`. Theme tokens (color/font/shadow/animation) are mapped
from CSS variables in `src/renderer/src/theme/tailwind.css`; dark mode is handled
entirely by the token layer, so **never use `dark:` variants**. CSS is permitted
only for the narrow fallback set (keyframes, pseudo-element `content` animation,
`-webkit-app-region`, base reset, rendered-markdown prose, token definitions).
Full rules, token list, and how to add a token: `docs/conventions/styling.md`.
