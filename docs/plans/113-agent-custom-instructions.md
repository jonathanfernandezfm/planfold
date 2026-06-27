# Plan 113 — Extra agent configuration: custom system instructions

**Planned at:** `4083372` · **Priority:** P2 · **Effort:** S-M · **Risk:** LOW · **Depends on:** —

## Why

Settings exposes default model, effort, context, and default commands — but no
way to give the planning agent **standing instructions** (house style, naming
conventions, "always include a rollback section", etc.). This adds a
**Custom instructions** field in Settings → Models & generation, threaded through
the one shared prompt chokepoint (`buildPrompt` in `runner.ts`) so **all four
backends inherit it** with a single edit (the same pattern plan 106 used for
`commands`). Applies to create AND revise/edit (unlike commands, which are
create-only) because standing instructions are relevant to every run.

## Stack / conventions (match these)

- Electron 31 + React 18 + TS. Package manager **pnpm**.
- Shared agent contract: `src/shared/agent.ts` (`GenerateRequest`). The prompt is
  built by `buildPrompt(req)` in `src/main/agent/runner.ts` — **all four backends
  call it** (`claude-cli` via runner stdin, `anthropic-api-backend.ts`,
  `codex-api-backend.ts`, `codex-cli-backend.ts` all `import { buildPrompt }`).
  This is the single place to inject.
- Renderer settings store: `src/renderer/src/settings/useSettings.ts`
  (`Settings` interface + `DEFAULT_SETTINGS` + `mergeSettings`). Settings UI:
  `src/renderer/src/components/settings/SettingsView.tsx` `ModelsSection`.
- Renderer styling: Tailwind utilities, existing tokens, no `global.css`, no `dark:`.
- Tests co-located; aliases `@shared`, `@ui`.

## Current state

`buildPrompt` (`src/main/agent/runner.ts`):

```ts
export function buildPrompt(req: GenerateRequest): string {
  if (req.mode === 'edit' && req.currentPlan) { … return `${req.task}\n\n${scope}\n\n--- CURRENT PLAN … ---\n${req.currentPlan}` }
  if (req.mode === 'revise' && req.currentPlan) { return `${req.task}\n\n--- CURRENT PLAN (revise this; output the full updated plan) ---\n${req.currentPlan}` }
  const commands = (req.commands ?? []).map((c) => c.trim()).filter(Boolean)
  if (commands.length) return `${commands.join('\n')}\n\n${req.task}`
  return req.task
}
```

`GenerateRequest` (`src/shared/agent.ts`) already has optional fields
`model`, `effort`, `contextDirs`, `backendId`, `commands`.

`Settings` (`useSettings.ts`) currently: `defaultModel`, `defaultEffort`,
`defaultContextDirs`, `providers`, `defaultCommands`.

The create-flow `gen.start({...})` call is in `App.tsx` `submitComposer`
(passes `commands: settings.defaultCommands`); the edit-flow `gen.start` is in
`startEdit`; both pass `model`, `effort`, `contextDirs`, `backendId`.

## Files in scope

- `src/shared/agent.ts` — add optional `customInstructions?: string` to `GenerateRequest`.
- `src/main/agent/runner.ts` — `buildPrompt` prepends custom instructions (all modes).
- `src/main/agent/runner.test.ts` — add cases.
- `src/renderer/src/settings/useSettings.ts` — add `customInstructions: string` to
  `Settings` / `DEFAULT_SETTINGS` / `mergeSettings`.
- `src/renderer/src/settings/useSettings.test.tsx` — extend (the default + merge).
- `src/renderer/src/components/settings/SettingsView.tsx` — add a Custom
  instructions row to `ModelsSection`.
- `src/renderer/src/App.tsx` — pass `customInstructions: settings.customInstructions`
  on the create AND edit `gen.start` calls.
- `src/main/index.ts` — `startGeneration` handler: validate the optional field
  (it must be a string when present).

## Files explicitly OUT of scope

- The per-backend system-prompt **contracts** (`CREATE_CONTRACT` etc.) — leave
  them; injection happens in `buildPrompt`, the user prompt.
- `defaultCommands` behavior — unchanged.
- No `global.css` / token changes.

## Steps

### 1. Contract field (`src/shared/agent.ts`)

Add to `GenerateRequest` (with a doc comment):

```ts
/**
 * Standing user instructions prepended to the prompt for ALL modes
 * (create/revise/edit). House style, conventions, etc. Optional.
 */
customInstructions?: string
```

### 2. Inject in `buildPrompt` (`src/main/agent/runner.ts`)

Prepend the instructions (when non-empty after trim) to the FINAL returned string
in every branch. The cleanest implementation: compute the base prompt as today,
then wrap once at the end. Refactor `buildPrompt` so each branch produces a
`base` string and a single tail applies the prefix:

```ts
export function buildPrompt(req: GenerateRequest): string {
  const instr = (req.customInstructions ?? '').trim()
  const prefix = instr ? `--- INSTRUCTIONS ---\n${instr}\n--- END INSTRUCTIONS ---\n\n` : ''
  if (req.mode === 'edit' && req.currentPlan) {
    const scope = …  // unchanged
    return `${prefix}${req.task}\n\n${scope}\n\n--- CURRENT PLAN (full document, for context — reply with edit blocks only) ---\n${req.currentPlan}`
  }
  if (req.mode === 'revise' && req.currentPlan) {
    return `${prefix}${req.task}\n\n--- CURRENT PLAN (revise this; output the full updated plan) ---\n${req.currentPlan}`
  }
  const commands = (req.commands ?? []).map((c) => c.trim()).filter(Boolean)
  if (commands.length) return `${prefix}${commands.join('\n')}\n\n${req.task}`
  return `${prefix}${req.task}`
}
```

Keep the existing `scope` computation exactly as-is. Do not change any other
behavior — when `customInstructions` is absent/blank, the output must be
byte-identical to today (the existing `runner.test.ts` cases must still pass
unchanged).

### 3. `runner.test.ts`

Add: (a) create mode with `customInstructions` prepends the INSTRUCTIONS block
ahead of the task; (b) revise mode also includes it; (c) blank/whitespace
instructions produce output identical to omitting the field. Verify existing
tests still pass (do not edit them).

### 4. Settings store (`useSettings.ts`)

- Add `customInstructions: string` to the `Settings` interface.
- `DEFAULT_SETTINGS`: `customInstructions: ''`.
- `mergeSettings`: `customInstructions: stored.customInstructions ?? ''`.
- Extend `useSettings.test.tsx` to assert the default is `''` and that a stored
  payload without the field merges to `''`.

### 5. Settings UI (`SettingsView.tsx` `ModelsSection`)

Add a new row after `<CommandsRow />` (or before it — keep it inside
`ModelsSection`). A labeled multiline `textarea` bound to
`settings.customInstructions`, updating via `update({ customInstructions: … })`
on change. Match the row layout/classes used by `CommandsRow`:
- A `text-[14.5px] font-medium text-ink` label "Custom instructions".
- A `text-[12.5px] text-ink-soft` help line: "Standing guidance added to every
  generation (create, revise, and edit). E.g. coding conventions or sections to
  always include."
- A full-width `<textarea>` styled like the existing inputs in this file
  (`rounded-[9px] border border-line bg-code px-[11px] py-2 font-mono text-[12.5px]
  text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent`), with
  `rows={4}`, `aria-label="Custom instructions"`. (You may use the `@ui`
  `Textarea` instead if it fits — match whichever is already used nearby.)

### 6. Thread through `App.tsx`

In `submitComposer`'s create-branch `gen.start({...})`, add
`customInstructions: settings.customInstructions`. In `startEdit`'s
`gen.start({...})`, add `customInstructions: settings.customInstructions`. (The
`pendingEditRef` object does not need it; only the request does.)

### 7. Validate in the IPC handler (`src/main/index.ts`)

In the `IPC.startGeneration` handler, after the existing `assertString(req?.task)`
guards, add: `if (req.customInstructions != null) assertString(req.customInstructions)`.
(`assertString` already exists in that handler scope and rejects non-strings /
empty — note it rejects empty string, so guard only when non-null AND you intend
to allow empty; since empty instructions are valid, instead guard the TYPE only:
`if (req.customInstructions != null && typeof req.customInstructions !== 'string')
throw new Error('Invalid argument')`. Do not reuse `assertString` here because it
rejects empty strings.)

## Verification (pnpm, worktree root)

1. `pnpm install`
2. `pnpm typecheck` → clean
3. `pnpm test` → all green; existing `runner.test.ts` cases unchanged & passing
4. `pnpm lint` → clean
5. `pnpm build` → succeeds

## Done criteria

- `buildPrompt` with no `customInstructions` is byte-identical to before
  (existing tests pass untouched); with instructions, the INSTRUCTIONS block is
  prepended in create/revise/edit.
- Settings → Models & generation has a working Custom instructions textarea that
  persists and is sent on both create and edit runs.
- `pnpm typecheck` + `pnpm test` pass.

## Maintenance notes

This is the natural seam for further agent config (max output tokens, temperature,
tool allow-list). Those that map to API params would additionally need plumbing
into the api backends; instructions need only `buildPrompt`. Keep new prompt-level
config flowing through `buildPrompt`; keep transport-level config in the backends.

## STOP conditions

- If existing `runner.test.ts` assertions would have to change to accommodate the
  refactor, you have altered no-instructions behavior — revert and re-do so the
  empty case is byte-identical. STOP and report if you cannot preserve it.
