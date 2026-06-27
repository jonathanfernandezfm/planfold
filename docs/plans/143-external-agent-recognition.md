# Plan 143 — External Agent Recognition

**Goal:** Recognize skills/commands from other agent tools (OpenCode, Codex) in
addition to Claude, and discover OpenCode-configured models dynamically.

**Planned at:** `3eb62b3`

**Priority / Effort:** P2 / M

---

## Files in scope

- `src/main/commands.ts`
- `src/main/agent/opencode-models.ts` _(new)_
- `src/main/agent/opencode-models.test.ts` _(new)_
- `src/shared/ipc.ts`
- `src/main/index.ts`
- `src/preload/index.ts`
- `src/renderer/src/components/ModelSelect.tsx`
- `src/renderer/src/components/settings/SettingsView.tsx`
- `src/renderer/src/components/CommandAutocomplete.tsx`
- `src/main/commands.test.ts`

---

## Assumptions

- OpenCode config format: `{ provider: { [name]: { models: [] } } }`.
- Codex commands live under `~/.codex/` (root dir or `commands/` subdir).
- Missing dirs are silently skipped (never throw).
- The `agent` field defaults to `'claude'` for all pre-existing entries.

---

## Part A — Multi-agent command/skill discovery in commands.ts

### Current state

`src/main/commands.ts` only scans Claude dirs (`~/.claude/commands/`, skills, agents).
`CommandInfo` has `{ name, description, source }`.

### Change

1. Export `CommandInfo` from `commands.ts` (re-exports from `@shared/ipc`).
2. Add `agent: 'claude' | 'opencode' | 'codex'` to `CommandInfo` in both
   `src/shared/ipc.ts` and `src/main/commands.ts`.
3. Extend `scanCommandDir` and `scanSkillsDir` to accept an `agent` parameter.
4. Add a `scanMultipleDirs` helper (try multiple dirs, return flat results).
5. Extend `listCommands()` to also scan:
   - OpenCode user: `~/.config/opencode/command/` and `~/.config/opencode/commands/`
   - OpenCode project: `<cwd>/.opencode/command/` and `<cwd>/.opencode/commands/`
   - Codex user: `~/.codex/` and `~/.codex/commands/`
   - Codex project: `<cwd>/.codex/` and `<cwd>/.codex/commands/`
6. Merging: project shadows user, same name = last write wins (existing behavior).

---

## Part B — OpenCode model discovery

### New module: `src/main/agent/opencode-models.ts`

- `parseOpenCodeConfig(content: string): string[]` — pure function, parses
  JSON/JSONC config, extracts model IDs as `providerName/modelId`. Returns `[]`
  on any parse error.
- `discoverOpenCodeModels(home: string, cwd?: string): Promise<string[]>` — tries
  reading `~/.config/opencode/opencode.json`, `opencode.jsonc`, `config.json`,
  and `<cwd>/opencode.json`, `opencode.jsonc`. Merges + deduplicates. Returns `[]`
  if nothing found.

### IPC

- Add `listOpenCodeModels: 'commands:listOpenCodeModels'` to `IPC` const.
- Add `listOpenCodeModels(): Promise<string[]>` to `PlanfoldApi` interface.
- Wire handler in `src/main/index.ts`.
- Add to preload bridge `src/preload/index.ts`.

### Renderer

- `ModelSelect.tsx`: accept optional `openCodeModels?: string[]` prop; when
  provided and non-empty, replace static OpenCode placeholder model with dynamic
  list.
- `SettingsView.tsx` → `ModelsSection`: call `window.planfold.listOpenCodeModels()`
  in a `useEffect` and pass results to `ModelSelect`.

---

## Part C — UI badge for agent source in CommandsRow

- `CommandAutocomplete.tsx`: show `agent` badge (colored `bg-accent-soft
  text-accent`) alongside the existing `source` badge for non-Claude agents.
- `SettingsView.tsx` → `CommandsRow`: add "Discovered on disk" read-only list
  below the "Add command" input (calls `window.planfold.listCommands()` on mount);
  each row shows: name, description (truncated), source badge, agent badge.

---

## Drift check

```
git diff 3eb62b3..HEAD -- src/main/commands.ts src/shared/ipc.ts src/main/index.ts src/preload/index.ts src/renderer/src/components/ModelSelect.tsx src/renderer/src/components/settings/SettingsView.tsx src/renderer/src/components/CommandAutocomplete.tsx
```

---

## STOP conditions

- Existing tests in `src/main/commands.test.ts` must still pass unchanged.
- `pnpm typecheck`, `pnpm test`, `pnpm build` must all pass.

---

## Maintenance notes

- OpenCode config parsing is intentionally minimal (no full JSONC lexer). If
  OpenCode's config format evolves, extend `parseOpenCodeConfig` and add tests.
- The Codex scanner only looks for `.md` files (same as Claude). If Codex adopts
  a different format, a dedicated scanner will be needed.
- Agent badge is hidden for `claude` in `CommandAutocomplete` (no badge = Claude,
  since that was the only prior agent). Add it back if the UI needs it.
