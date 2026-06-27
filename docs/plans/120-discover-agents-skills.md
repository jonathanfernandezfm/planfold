# Plan 120 — Discover agents and project skills in command/skill scanner

**Planned at:** `4d6edbc` · **Priority:** P2 · **Effort:** S · **Risk:** LOW · **Depends on:** 112

## Why

Plan 112 introduced `src/main/commands.ts` to scan `~/.claude/commands/` and
`~/.claude/skills/` and wire the results into the Composer `/`-autocomplete (plan 112)
and the Settings "Default commands & skills" chip list (plan 106). However, three
discovery paths were missing:

1. `~/.claude/agents/` — user-level agent files (`.md`) installed by Claude Code
   and third parties. These are first-class slash-insertable entries alongside
   commands and skills.
2. `<cwd>/.claude/agents/` — project-level agent overrides (same convention;
   project shadows user on name collision).
3. `<cwd>/.claude/skills/` — project-level skills. Only user skills were scanned;
   a project's own `skills/<name>/SKILL.md` files were invisible.

Without this change, agents defined in any `.claude/agents/` directory are
completely absent from autocomplete and the default-commands list, forcing users to
type agent names by memory. Project-scoped skills likewise never appear.

## Stack / conventions (match these)

- `src/main/commands.ts` — Node/Electron main-process module; no Electron imports,
  pure `fs` + `path`. Never throws on missing directories.
- `src/main/commands.test.ts` — Vitest, temp-dir fixture pattern (`mkdtemp` +
  `afterEach` cleanup). Co-located test, Node environment (default).
- Package manager: **pnpm**. Verify with `pnpm typecheck`, `pnpm test`, `pnpm build`.
- No renderer changes; no IPC shape changes (consumers of `CommandInfo[]` are
  unaffected — the list just has more entries).

## Current state (at `4d6edbc`)

`listCommands(home, cwd?)` in `src/main/commands.ts`:

```
userCommands  = scanCommandDir(join(home, '.claude', 'commands'), 'user')
userSkills    = scanSkillsDir(join(home, '.claude', 'skills'))   // source hard-coded 'user'
projectCmds   = cwd ? scanCommandDir(join(cwd,  '.claude', 'commands'), 'project') : []
```

`scanSkillsDir` had `source` hard-coded to `'user'` (no parameter), which made it
impossible to reuse for project skills.

## Files in scope

- `src/main/commands.ts` — extend `scanSkillsDir` signature; extend `listCommands`
  to scan three new directories.
- `src/main/commands.test.ts` — add fixtures and assertions for all three new paths.

## Files explicitly OUT of scope

- `src/shared/ipc.ts`, `src/preload/index.ts`, `src/main/index.ts` — IPC shape
  unchanged; `CommandInfo` type unchanged.
- Renderer (`Composer.tsx`, `SettingsView.tsx`) — no changes; they consume the
  list generically.
- `global.css`, tokens, any styling file.

## Design decisions

**Naming convention for agents:** Agent entries use the same `/<name>` convention
as commands and skills (e.g., `agents/researcher.md` → `/researcher`). This keeps
the autocomplete and chip list uniform — users type `/researcher` regardless of
whether it is a command, skill, or agent. The `source` field (`'user'` / `'project'`)
is accurate per entry. No new `kind` field was added; the minimum viable change is
adding entries to the unified list, which is what all consumers need.

**De-duplication:** Project entries shadow user entries (same as before). An agent
`/foo` in `<cwd>/.claude/agents/` overrides a user `~/.claude/agents/foo.md`.
Cross-kind collisions (e.g., a user command `/foo` and a project agent `/foo`) are
resolved the same way — project wins — which is consistent and predictable.

## Steps implemented

### 1. Extend `scanSkillsDir` to accept a `source` parameter

Changed the signature from `scanSkillsDir(dir: string): Promise<CommandInfo[]>` to
`scanSkillsDir(dir: string, source: 'user' | 'project'): Promise<CommandInfo[]>`
and threaded `source` through to each pushed `CommandInfo`. This is a pure
refactor with no behavior change for the existing call site.

### 2. Extend `listCommands` to scan three new directories

Added `userAgents`, `projectSkills`, and `projectAgents` to the `Promise.all`
fan-out:

```ts
const [userCommands, userSkills, userAgents, projectCommands, projectSkills, projectAgents] =
  await Promise.all([
    scanCommandDir(join(home, '.claude', 'commands'), 'user'),
    scanSkillsDir(join(home, '.claude', 'skills'), 'user'),
    scanCommandDir(join(home, '.claude', 'agents'), 'user'),
    cwd ? scanCommandDir(join(cwd, '.claude', 'commands'), 'project') : Promise.resolve([]),
    cwd ? scanSkillsDir(join(cwd, '.claude', 'skills'), 'project') : Promise.resolve([]),
    cwd ? scanCommandDir(join(cwd, '.claude', 'agents'), 'project') : Promise.resolve([])
  ])
```

User entries are inserted first, then project entries shadow them by name — exactly
as before.

### 3. Extend tests (`commands.test.ts`)

Added 6 new test cases covering:
- `discovers user agents from .claude/agents/*.md` — frontmatter + plain-text desc
- `discovers project agents from cwd/.claude/agents/` — source: 'project'
- `discovers project skills from cwd/.claude/skills/` — source: 'project'
- `project agent shadows user agent with same name` — de-dup still works
- `discovers all six source types together and sorts by name` — comprehensive
- `does not scan project agents/skills when cwd is not given` — no-cwd guard

All 6 new tests pass; all 8 pre-existing `commands.test.ts` tests continue to pass.

## Verification

| Command          | Result                |
| ---------------- | --------------------- |
| `pnpm typecheck` | Clean (no errors)     |
| `pnpm test`      | 497 tests pass (80 files) |
| `pnpm build`     | Succeeds              |

## Done criteria

- `listCommands` discovers `agents/*.md` from both `~/.claude/` and `<cwd>/.claude/`
  and project skills from `<cwd>/.claude/skills/`.
- Missing directories return `[]` (never throw) — verified by existing never-throw tests.
- De-dup by name with project-shadows-user still holds — verified by new shadowing test.
- Sort by name still holds — verified by the comprehensive 6-source test.
- `pnpm typecheck`, `pnpm test`, `pnpm build` all pass.

## Maintenance notes

- If a future plan wants to distinguish "skill" vs "command" vs "agent" in the UI
  (e.g., different icons in the autocomplete dropdown), add an optional
  `kind?: 'command' | 'skill' | 'agent'` field to `CommandInfo` — existing
  consumers that don't destructure `kind` are unaffected.
- The `scanCommandDir` helper is reused for agents because agents follow the same
  `*.md` → `/<basename>` convention as commands. If agents ever need a different
  discovery rule (e.g., a manifest file), extract a dedicated `scanAgentsDir`.
- The existing `commands:list` IPC handler passes `process.cwd()` as the project
  root; it continues to do so unchanged.
