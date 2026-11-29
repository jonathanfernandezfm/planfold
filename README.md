# Planfold

![Desktop app](https://img.shields.io/badge/Desktop_app-8250df?style=flat-square)
![2026](https://img.shields.io/badge/2026-6e7781?style=flat-square)

**A planner for developers: beautiful, shapeable AI plans.**

Planfold is an early-stage (`v0.0.1`) Electron desktop app that generates and
revises Markdown plan documents in a user-chosen vault folder. It does this by
orchestrating the `claude` CLI — every plan generation or revision request is
handled by spawning `claude` in your local environment. The renderer (React)
communicates with the Electron main process over a typed IPC bridge.

## Prerequisites

- **Node.js 20+** (matches `@types/node ^20.14.0`).
- **pnpm** — the repo is pinned to `pnpm@10.15.0` in `package.json` and uses
  `pnpm-lock.yaml`. **Do not use npm/package-lock.json**.
- **The `claude` CLI must be installed and on `PATH`.** Planfold spawns it to
  generate and revise plan documents; if it is missing, plan generation will
  fail silently. See the [Claude CLI documentation](https://docs.anthropic.com/en/docs/claude-code) for installation instructions.

## Getting started

```bash
pnpm install
pnpm dev
```

## Scripts

Run the package scripts with pnpm:

| Command           | Purpose                                         |
| ----------------- | ----------------------------------------------- |
| `pnpm dev`        | Start Electron + Vite dev session               |
| `pnpm build`      | Build main / preload / renderer (electron-vite) |
| `pnpm start`      | Preview a production build                      |
| `pnpm test`       | Run the Vitest suite                            |
| `pnpm test:watch` | Run Vitest in watch mode                        |
| `pnpm typecheck`  | Typecheck web + node projects (`tsc --noEmit`)  |

## Architecture overview

Planfold follows Electron's three-process model:

- **Main** (`src/main/`) — Node/Electron process. IPC handlers (`index.ts`),
  vault filesystem operations (`vault.ts`), app config (`config.ts`), and the
  agent runner that spawns `claude` (`agent/runner.ts`).
- **Preload** (`src/preload/index.ts`) — `contextBridge` bridge; exposes the
  typed `window.planfold` API to the renderer.
- **Renderer** (`src/renderer/`) — React 18 app. UI kit lives in
  `src/renderer/src/ui/` (Radix UI-based, aliased as `@ui`). Plan components
  are in `src/renderer/src/components/`.
- **Shared** (`src/shared/`) — typed contracts (`ipc.ts`, `agent.ts`) and the
  plan format (`plan-format/`). Aliased as `@shared`.

Path aliases `@shared` and `@ui` are configured in `electron.vite.config.ts`
and `vitest.config.ts`.

## Where things live

| Path            | Contents                                               |
| --------------- | ------------------------------------------------------ |
| `docs/plans/`   | Implementation plans (index in `docs/plans/README.md`) |
| `docs/specs/`   | Design specification documents                         |
| `docs/to-do.md` | Informal roadmap and future intent                     |

## Contributing / agents

This repo is primarily operated by coding agents. See `CLAUDE.md` for
project conventions (stack, verification commands, layout, commit style). The
scripts table above is the source of truth for runnable commands — do not
invent commands that are not listed there.

A `CONTRIBUTING.md` and `.env.example` are to be added in a future plan.
