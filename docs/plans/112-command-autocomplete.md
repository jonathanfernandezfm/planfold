# Plan 112 — Read commands/skills from disk + autocomplete in the Composer

**Planned at:** `4083372` · **Priority:** P2 · **Effort:** M · **Risk:** LOW-MED · **Depends on:** —

## Why

Plan 106 lets users prepend free-form slash commands (e.g. `/writing-plans`) to
the create prompt, typed by hand in Settings. This plan makes commands
**discoverable**: the main process scans the standard Claude command/skill
directories on disk, and the Composer offers an **autocomplete dropdown** when
the user types `/` at the start of a token. Selecting an item inserts the
command into the composer text. This closes the "reading commands and
autocompleting" gap directly.

## Stack / conventions (match these)

- Electron 31 main↔renderer, typed IPC across **three** files kept in sync:
  `src/shared/ipc.ts` (interface + `IPC` map), `src/preload/index.ts` (api),
  `src/main/index.ts` (`ipcMain.handle` in `registerIpc()`). Package manager **pnpm**.
- Main modules in `src/main/` with co-located `*.test.ts` (see `config.ts`).
- Renderer styling: **Tailwind utilities only**, existing tokens, no `global.css`,
  no `dark:`. Reuse `@ui` `Popover`/`PopoverContent` for the dropdown surface
  (already used in `Composer.tsx` for the context picker).
- Tests co-located; `.tsx` jsdom. Aliases `@shared`, `@ui`.

## Current state

`src/renderer/src/components/Composer.tsx` is a `forwardRef` component with a
`Textarea` (`@ui`) bound to `task`/`setTask`, a `taRef`, and a submit row with
`ModelSelect`, effort `SingleSelect`, a context `Popover`, and the submit
`Button`. The textarea `onKeyDown` only handles Cmd/Ctrl+Enter today.

There is no command-listing IPC yet. Settings already stores
`defaultCommands: string[]` (`src/renderer/src/settings/useSettings.ts`) but that
is a separate, hand-typed list — this plan does NOT change it.

## Files in scope

- `src/main/commands.ts` — **new**: `listCommands(home, cwd?)` scans command/skill
  dirs and returns `CommandInfo[]`.
- `src/main/commands.test.ts` — **new**: tests against a temp fixture tree.
- `src/shared/ipc.ts` — add `CommandInfo` type, `listCommands(): Promise<CommandInfo[]>`,
  and `listCommands: 'commands:list'`.
- `src/preload/index.ts` — add `listCommands`.
- `src/main/index.ts` — add the handler.
- `src/renderer/src/components/CommandAutocomplete.tsx` — **new**: the dropdown UI
  + the parsing/insertion logic, or implement inline in Composer (your choice;
  a small dedicated component is cleaner and easier to test).
- `src/renderer/src/components/Composer.tsx` — integrate the autocomplete.
- `src/renderer/src/components/Composer.test.tsx` — extend with autocomplete tests.

## Files explicitly OUT of scope

- `useSettings.ts` / the `defaultCommands` Settings row — unchanged.
- The generation pipeline / `buildPrompt` — unchanged (commands are inserted as
  plain text into the composer; existing create-flow handling applies).
- No `global.css` / token changes.

## Steps

### 1. Main scanner (`src/main/commands.ts`)

`CommandInfo = { name: string; description: string; source: 'user' | 'project' }`.
`name` includes the leading slash, e.g. `/writing-plans`.

Scan these directories (skip any that do not exist; never throw on a missing dir):
- **User commands**: `join(home, '.claude', 'commands')` — every `*.md` file; the
  command name is `/<basename without .md>`.
- **User skills**: `join(home, '.claude', 'skills')` — every immediate
  subdirectory that contains a `SKILL.md`; the command name is `/<dirname>`.
- **Project commands** (only if `cwd` is passed): `join(cwd, '.claude', 'commands')`
  — same as user commands but `source: 'project'`.

For each `.md`/`SKILL.md`, read the file and extract a short description:
- If it has YAML frontmatter (`---\n…\n---`) with a `description:` field, use that.
- Else use the first non-empty, non-heading line, trimmed to ~100 chars.
- Else empty string.

Signature: `export async function listCommands(home: string, cwd?: string):
Promise<CommandInfo[]>`. De-duplicate by `name` (project shadows user — keep the
project one if both exist; or just keep both with distinct sources, but ensure
no exact duplicate name+source). Sort by `name`. Do NOT import `electron`.

### 2. Main test (`src/main/commands.test.ts`)

Build a temp fixture: `mkdtemp`, create `.claude/commands/foo.md` (with frontmatter
`description: Foo cmd`), `.claude/commands/bare.md` (no frontmatter, first line a
paragraph), `.claude/skills/baz/SKILL.md` (frontmatter description). Call
`listCommands(tmpHome)` and assert it returns `/foo`, `/bare`, `/baz` with the
right descriptions and sources. Assert a non-existent home returns `[]` (no
throw). Clean up in `afterEach`.

### 3. IPC wiring

- `src/shared/ipc.ts`: export `CommandInfo`; add to `PlanfoldApi`
  `listCommands(): Promise<CommandInfo[]>`; add `listCommands: 'commands:list'`.
- `src/main/index.ts`: import `listCommands` + `os` (`import { homedir } from
  'os'`). Handler:
  ```ts
  ipcMain.handle(IPC.listCommands, () => listCommands(homedir(), process.cwd()))
  ```
- `src/preload/index.ts`: `listCommands: () => ipcRenderer.invoke(IPC.listCommands)`.

### 4. Composer autocomplete

Behavior:
- On mount (or first focus), fetch the command list once:
  `window.planfold.listCommands()` → store in state (default `[]`; never block
  typing if it fails — catch and keep `[]`).
- Detect the **active command token**: the substring from the last `/` that is at
  a word boundary up to the caret. A simple, robust rule: take the text before the
  caret (`task.slice(0, caretPos)`); match `/(^|\s)(\/[\w-]*)$/`. If it matches,
  the query is group 2 (e.g. `/wri`); show the dropdown filtered to commands whose
  `name` starts with that query (case-insensitive). Otherwise hide it.
- Render the dropdown as a `PopoverContent`-styled list anchored above the
  textarea (or an absolutely-positioned `div` within the composer container).
  Each row: `name` (mono) + `description` (`text-ink-soft`, truncated) + a small
  source tag. Keyboard: ArrowUp/ArrowDown move the highlighted index, Enter/Tab
  inserts the highlighted command, Escape closes. **Important**: when the dropdown
  is open, Enter must insert (and `preventDefault`) rather than do nothing; do NOT
  break the existing Cmd/Ctrl+Enter submit.
- Insertion: replace the active token with the selected `name` + a trailing space,
  preserving the rest of the text after the caret. Update `task` and restore focus
  to the textarea.
- Track caret position via the textarea's `selectionStart` in `onKeyUp`/`onClick`/
  `onChange`.

Keep the implementation readable and matching the existing Composer style. A
dedicated `CommandAutocomplete` component that receives
`{ commands, query, onSelect, highlightedIndex, ... }` and renders the list is
recommended so it can be unit-tested without the full Composer.

### 5. Composer tests (`Composer.test.tsx`)

Mock `window.planfold.listCommands` to resolve a couple of `CommandInfo`s.
Render the Composer, type `/wr` into the textarea, assert the matching command
appears, press Enter (or click it), and assert the textarea value now contains
the full command name. Assert typing normal text shows no dropdown. Keep the
existing Composer tests passing.

## Verification (pnpm, worktree root)

1. `pnpm install`
2. `pnpm typecheck` → clean
3. `pnpm test` → all green incl. new tests
4. `pnpm lint` → clean
5. `pnpm build` → succeeds

## Done criteria

- `listCommands` discovers user commands, skills, and project commands from disk
  and returns `[]` for missing dirs (covered by `commands.test.ts`).
- Typing `/` + a prefix in the Composer shows a filtered dropdown; selecting
  inserts the command text. Cmd/Ctrl+Enter submit still works.
- `pnpm typecheck` + `pnpm test` pass.

## Maintenance notes

If Planfold later wants to RUN a command (not just insert its text), this scanner
already provides the names — a future plan can map a selected command to the
`commands` field on `GenerateRequest`. The Settings `defaultCommands` row could
later reuse this same list for its own autocomplete.

## STOP conditions

- If the caret/token detection proves flaky in jsdom (selectionStart quirks),
  fall back to detecting the token from the end of the full `task` string
  (treat the caret as end-of-text) and note the limitation in the plan's row —
  do not block the whole plan on caret precision.
- If reading a command file throws for permissions, skip that file; never let one
  bad file fail the whole scan.
