# Plan 106: Default skills/commands prepended to every new-plan prompt

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan in
> `docs/plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat bf68fd0..HEAD -- src/shared/agent.ts src/main/agent/runner.ts src/main/agent/runner.test.ts src/renderer/src/settings/useSettings.ts src/renderer/src/settings/useSettings.test.tsx src/renderer/src/components/settings/SettingsView.tsx src/renderer/src/components/settings/SettingsView.test.tsx src/renderer/src/App.tsx`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts below against the live code before proceeding; on a
> material mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S–M
- **Risk**: LOW
- **Depends on**: none
- **Category**: feature (renderer settings UI + one shared field + one prompt-builder change)
- **Planned at**: commit `bf68fd0`, 2026-06-26

## Why this matters

Planfold dispatches a planning agent (`claude` CLI by default; also Anthropic
API, Codex CLI, Codex API) with the user's task as the prompt. Power users keep
their own planning **slash commands and skills** — `/writing-plans`,
`/improve plan`, etc. — that encode how *they* want plans written. Today there
is no way to make the dispatched agent use them; the user would have to retype
`/writing-plans …` into the composer every single time.

This plan adds a **"Default commands & skills"** setting under
**Settings → Models & generation**: a free-form list of entries (e.g.
`/writing-plans`) that are **prepended to the prompt of every new-plan
generation**, for all backends. After this plan, a user adds `/writing-plans`
once in Settings and every new plan they generate is produced *through* that
command without any extra typing.

### Decisions already made (do not re-litigate)

These three forks were decided with the maintainer when this plan was written:

1. **Entry method = free-form chip list.** The user types an entry and adds it
   as a removable chip. **No filesystem discovery** of installed commands/skills
   — do not scan `~/.claude` or the project `.claude/`, do not add IPC for it.
2. **Scope = every new-plan prompt, all backends.** The entries are prepended in
   the one shared prompt builder (`buildPrompt`) so all four backends inherit it.
   They apply to **create** generations only — **not** revise/edit.
3. **Injection = prepend to the prompt** (the task text), not a system-prompt
   directive and not new `--allowedTools`. Keep it to the prompt string.

## Current state (excerpts at `bf68fd0`)

### 1. The shared request contract — `src/shared/agent.ts`

```ts
export type GenerationMode = 'create' | 'revise' | 'edit'

export interface GenerateRequest {
  task: string
  mode?: GenerationMode
  currentPlan?: string
  /** For mode 'edit': what the user is focused on. Absent ⇒ whole-document edit. */
  editScope?: 'document' | 'section' | 'selection'
  /** For mode 'edit' with a section/selection scope: the focused excerpt, verbatim. */
  focus?: string
  model?: string
  effort?: Effort
  contextDirs?: string[]
  /** Which agent backend to run. Defaults to 'claude-cli' when omitted. */
  backendId?: string
}
```

### 2. The single prompt chokepoint — `src/main/agent/runner.ts:54-65`

```ts
export function buildPrompt(req: GenerateRequest): string {
  if (req.mode === 'edit' && req.currentPlan) {
    const scope = req.focus
      ? `The user is focused on this ${req.editScope === 'selection' ? 'selected text' : 'section'}:\n--- FOCUS ---\n${req.focus}\n--- END FOCUS ---\nMake changes ONLY to this focused region (and immediately adjacent text it forces to change). Do not touch anything else.`
      : `Apply the instruction to the plan as a whole. If the user asks to ADD content, append it (empty SEARCH); if they ask to CHANGE something, edit only the specific text that must change.`
    return `${req.task}\n\n${scope}\n\n--- CURRENT PLAN (full document, for context — reply with edit blocks only) ---\n${req.currentPlan}`
  }
  if (req.mode === 'revise' && req.currentPlan) {
    return `${req.task}\n\n--- CURRENT PLAN (revise this; output the full updated plan) ---\n${req.currentPlan}`
  }
  return req.task
}
```

**All four backends route through this function** — confirmed:
`runner.ts:70` (claude-cli, via `buildArgs`), `codex-cli-backend.ts:29`,
`anthropic-api-backend.ts:70`, `codex-api-backend.ts:88`. Prepending here covers
every backend with one edit. The `return req.task` line is the **create** path
(mode `undefined` or `'create'`) — that is the only branch this plan changes.

### 3. Settings store — `src/renderer/src/settings/useSettings.ts:5-20`

```ts
export interface Settings {
  defaultModel: string
  defaultEffort: Effort
  defaultContextDirs: string[]
  defaultBackendId: string
}

export const SETTINGS_KEY = 'planfold.settings'
const LEGACY_KEY = 'planfold.genDefaults'

export const DEFAULT_SETTINGS: Settings = {
  defaultModel: DEFAULT_MODEL,
  defaultEffort: DEFAULT_EFFORT,
  defaultContextDirs: [],
  defaultBackendId: DEFAULT_BACKEND_ID
}
```

`loadSettings()` always spreads `DEFAULT_SETTINGS` first
(`{ ...DEFAULT_SETTINGS, ...JSON.parse(raw) }`, line 42), so a stored payload
that predates the new field automatically defaults it — **no migration code
needed**, just add the field to the interface and the default.

### 4. The Models settings UI — `src/renderer/src/components/settings/SettingsView.tsx:265-323`

`ModelsSection()` renders three rows (Backend, Default model, Default thinking
effort), each in the standard row wrapper:
`flex items-start gap-7 border-b border-line py-6 last:border-b-0`. The new row
goes at the **end** of this section. For the chip-input layout, model it on the
existing **`ContextSection`** (`SettingsView.tsx:325-375`) — same project,
same idioms (chips, `Add…` button, `window.planfold.pickDirectory` aside).

### 5. The create-generation dispatch — `src/renderer/src/App.tsx:298-319`

```tsx
const submitComposer = async (config: ComposerConfig): Promise<void> => {
  const contextDirs = config.contextDirs.length ? config.contextDirs : vaultDir ? [vaultDir] : []
  if (selectedPath) {
    await startEdit(config.task, 'document', undefined, config.model, config.effort, contextDirs)
  } else {
    setStreamModel(config.model)
    const path = await window.planfold.createPlan(deriveTitle(config.task))
    await refresh()
    setSelectedPath(path)
    setReviseFallback('')
    setGeneratingPath(path)
    setLastGeneratedPath(path)
    setGenMode('create')
    try {
      await gen.start({
        task: config.task,
        model: config.model,
        effort: config.effort,
        contextDirs,
        backendId: settings.defaultBackendId
      })
    } catch {
```

`settings` is already in scope here (it reads `settings.defaultBackendId`). The
**create** `gen.start` is the only call site that gets `commands`. The
edit/revise `gen.start` sites (`App.tsx:182-190`, `:280-290`) are **out of
scope** — leave them alone.

## Conventions to match

- **Styling (mandatory)**: Tailwind utilities in JSX only. No new `global.css`
  selectors, **no `dark:` variants**, use existing theme tokens. See the chip /
  input token choices in Steps below; they reuse tokens already in the file
  (`border-line`, `bg-code`, `bg-accent-soft`, `text-accent`, `text-ink`,
  `text-ink-soft`, `focus-visible:ring-accent`).
- **UI kit**: import `Button` from `@ui` (as the file already does). Raw
  `<input>` is fine here — `ApiKeyRow`/`ContextSection` use raw inputs/`Button`.
- **Tests**: co-located `*.test.ts(x)`, Vitest. jsdom for `.tsx`.

## Implementation steps

### Step 1 — Add the `commands` field to `GenerateRequest`

In `src/shared/agent.ts`, add an optional field to `GenerateRequest` (place it
right after `backendId`):

```ts
  /** Which agent backend to run. Defaults to 'claude-cli' when omitted. */
  backendId?: string
  /**
   * For mode 'create': slash commands / skills to prepend to the prompt
   * (e.g. ['/writing-plans']). One per line, ahead of the task. Ignored for
   * revise/edit.
   */
  commands?: string[]
```

**Verify**: `pnpm typecheck` — expect no errors.

### Step 2 — Prepend `commands` in the create branch of `buildPrompt`

In `src/main/agent/runner.ts`, change **only** the final `return req.task` line
(the create path). Leave the edit and revise branches untouched:

```ts
  if (req.mode === 'revise' && req.currentPlan) {
    return `${req.task}\n\n--- CURRENT PLAN (revise this; output the full updated plan) ---\n${req.currentPlan}`
  }
  const commands = (req.commands ?? []).map((c) => c.trim()).filter(Boolean)
  if (commands.length) return `${commands.join('\n')}\n\n${req.task}`
  return req.task
```

Rationale: each command on its own line, a blank line, then the task — so
`claude -p` sees `/writing-plans` as the leading token of the prompt. Empty /
whitespace-only entries are dropped defensively (the UI also prevents them).

**Verify**: `pnpm test -- runner` — expect the existing runner suite to pass
(this change is additive; no existing test passes `commands`).

### Step 3 — Add `defaultCommands` to the settings store

In `src/renderer/src/settings/useSettings.ts`:

1. Add to the `Settings` interface (after `defaultBackendId`):
   ```ts
     defaultBackendId: string
     defaultCommands: string[]
   ```
2. Add to `DEFAULT_SETTINGS` (after `defaultBackendId`):
   ```ts
     defaultBackendId: DEFAULT_BACKEND_ID,
     defaultCommands: []
   ```

No migration code is required (see "Current state" §3). Do **not** touch
`readLegacy` — the legacy key never had this field.

**Verify**: `pnpm typecheck` — expect no errors.

### Step 4 — Render the chip editor in `ModelsSection`

In `src/renderer/src/components/settings/SettingsView.tsx`:

1. Add a `useState` import if not already present — it **is** already imported
   (`import { useEffect, useState } from 'react'`, line 1). No new import needed.
2. Add a new component **above** `ContextSection` (anywhere among the section
   functions is fine):

```tsx
function CommandsRow(): JSX.Element {
  const { settings, update } = useSettings()
  const commands = settings.defaultCommands
  const [draft, setDraft] = useState('')

  const add = (): void => {
    const v = draft.trim()
    if (!v || commands.includes(v)) {
      setDraft('')
      return
    }
    update({ defaultCommands: [...commands, v] })
    setDraft('')
  }
  const remove = (c: string): void =>
    update({ defaultCommands: commands.filter((x) => x !== c) })

  return (
    <div className="border-b border-line py-6 last:border-b-0">
      <div className="text-[14.5px] font-medium text-ink">Default commands &amp; skills</div>
      <div className="mt-1.5 text-[12.5px] leading-[1.55] text-ink-soft">
        Slash commands or skills prepended to the prompt every time you{' '}
        <strong>create</strong> a plan (e.g. <code>/writing-plans</code>). Applied to
        all backends; not used when revising an existing plan.
      </div>
      {commands.length > 0 && (
        <div className="mt-3.5 flex flex-wrap gap-2">
          {commands.map((c) => (
            <span
              key={c}
              className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft py-1 pl-3 pr-1.5 font-mono text-[12px] text-accent"
            >
              {c}
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove ${c}`}
                className="h-4 w-4 min-w-0 rounded-full p-0 text-accent hover:bg-accent/15"
                onClick={() => remove(c)}
              >
                ×
              </Button>
            </span>
          ))}
        </div>
      )}
      <div className="mt-3 flex items-center gap-2">
        <input
          type="text"
          aria-label="Add command or skill"
          placeholder="/writing-plans"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
          className="flex-1 rounded-[9px] border border-line bg-code px-[11px] py-2 font-mono text-[12.5px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
        <Button variant="ghost" size="sm" onClick={add} disabled={!draft.trim()}>
          Add
        </Button>
      </div>
    </div>
  )
}
```

3. Render it at the **end** of `ModelsSection`, immediately before the closing
   `</>` (after the "Default thinking effort" row, `SettingsView.tsx:320`):

```tsx
        </div>
      </div>
      <CommandsRow />
    </>
  )
}
```

**Notes for the executor**:
- If `bg-accent/15` is not a valid token in this project's Tailwind setup
  (Tailwind v4 opacity modifier on a CSS-variable color), fall back to
  `hover:bg-hover` — do not invent a new token and do not edit `global.css`.
- Keep the chip text in `font-mono` so `/writing-plans` reads as a command.

**Verify**: `pnpm typecheck` — expect no errors.

### Step 5 — Pass `commands` from the create dispatch in `App.tsx`

In `src/renderer/src/App.tsx`, in `submitComposer`'s **create** branch, add
`commands` to the `gen.start({ … })` object (the one at `App.tsx:312-318` with
`task: config.task`). **Do not** touch the edit/revise `gen.start` sites:

```tsx
      await gen.start({
        task: config.task,
        model: config.model,
        effort: config.effort,
        contextDirs,
        commands: settings.defaultCommands,
        backendId: settings.defaultBackendId
      })
```

**Verify**: `pnpm typecheck` — expect no errors.

### Step 6 — Update the one existing test that asserts the full settings shape

`src/renderer/src/settings/useSettings.test.tsx:33-38` uses `toEqual` on the
full settings object, so it will fail until you add the new field. Update it:

```ts
    expect(result.current.settings).toEqual({
      defaultModel: 'claude-haiku-4-5-20251001',
      defaultEffort: 'high',
      defaultContextDirs: ['/r'],
      defaultBackendId: 'claude-cli',
      defaultCommands: []
    })
```

The `'returns defaults when nothing is stored'` test (line 11-14) compares
against `DEFAULT_SETTINGS` directly, so it needs no change.

**Verify**: `pnpm test -- useSettings` — expect all green.

### Step 7 — Add tests for the new behavior

**7a. `buildPrompt` prepends commands on create, ignores them on revise/edit** —
add to `src/main/agent/runner.test.ts` (near the existing `buildPrompt` tests
around line 108):

```ts
  it('buildPrompt prepends commands on create, one per line, ahead of the task', () => {
    const prompt = buildPrompt({ task: 'plan the feature', commands: ['/writing-plans', '/improve plan'] })
    expect(prompt).toBe('/writing-plans\n/improve plan\n\nplan the feature')
  })

  it('buildPrompt drops blank/whitespace command entries', () => {
    const prompt = buildPrompt({ task: 'do it', commands: ['  ', '/writing-plans'] })
    expect(prompt).toBe('/writing-plans\n\ndo it')
  })

  it('buildPrompt ignores commands in revise mode', () => {
    const prompt = buildPrompt({
      task: 'make it shorter',
      mode: 'revise',
      currentPlan: '# Existing',
      commands: ['/writing-plans']
    })
    expect(prompt).not.toContain('/writing-plans')
    expect(prompt).toContain('# Existing')
  })
```

**7b. Settings UI adds and removes a command chip** — add to
`src/renderer/src/components/settings/SettingsView.test.tsx` (inside the
`describe('SettingsView', …)` block; follow the existing
`'switches to Models …'` test pattern at line 37 for navigating to the section):

```ts
  it('adds and removes a default command in Models & generation', async () => {
    const user = userEvent.setup()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Models & generation/ }))

    await user.type(screen.getByLabelText('Add command or skill'), '/writing-plans')
    await user.click(screen.getByRole('button', { name: 'Add' }))
    expect(JSON.parse(localStorage.getItem('planfold.settings') ?? '{}')).toMatchObject({
      defaultCommands: ['/writing-plans']
    })

    await user.click(screen.getByRole('button', { name: 'Remove /writing-plans' }))
    expect(JSON.parse(localStorage.getItem('planfold.settings') ?? '{}').defaultCommands).toEqual([])
  })
```

**Verify**: `pnpm test -- runner SettingsView useSettings` — expect all green.

### Step 8 — Full verification

Run, in order, and confirm each passes:

```
pnpm typecheck
pnpm test
pnpm build
```

## Scope

**In scope (the only files you may change):**
- `src/shared/agent.ts` — add `commands?: string[]`.
- `src/main/agent/runner.ts` — prepend commands in the create branch of `buildPrompt`.
- `src/main/agent/runner.test.ts` — new buildPrompt tests.
- `src/renderer/src/settings/useSettings.ts` — add `defaultCommands`.
- `src/renderer/src/settings/useSettings.test.tsx` — update the `toEqual` shape.
- `src/renderer/src/components/settings/SettingsView.tsx` — add `CommandsRow`.
- `src/renderer/src/components/settings/SettingsView.test.tsx` — new chip test.
- `src/renderer/src/App.tsx` — pass `commands` at the create `gen.start`.
- `docs/plans/README.md` — update this plan's status row when done.

**Out of scope (do not touch):**
- The edit/revise `gen.start` sites (`App.tsx:182-190`, `:280-290`) and the
  `pendingEditRef` shape. Commands are create-only by decision.
- The backends themselves (`*-backend.ts`) — they already call `buildPrompt`; no
  per-backend change.
- `Composer.tsx` / `ComposerConfig` — commands are a global default applied at
  dispatch, **not** a per-submit composer control.
- IPC / preload (`src/shared/ipc.ts`, `src/preload/index.ts`) — `GenerateRequest`
  already flows through the existing `startGeneration` channel; adding an optional
  field needs no IPC change.
- Any filesystem discovery of commands/skills. Free-form entry only.
- `global.css` and any theme tokens.

## Done criteria (machine-checkable)

1. `pnpm typecheck` exits 0.
2. `pnpm test` exits 0 (all suites, including the three new tests).
3. `pnpm build` exits 0.
4. `git grep -n "defaultCommands" src/renderer/src/settings/useSettings.ts` shows
   the field in both the interface and `DEFAULT_SETTINGS`.
5. `git grep -n "commands" src/main/agent/runner.ts` shows the prepend in
   `buildPrompt`.
6. Manual (optional, `pnpm dev`): Settings → Models & generation shows
   "Default commands & skills"; adding `/writing-plans` persists a chip; creating
   a new plan dispatches with `/writing-plans` ahead of the task (observable via
   the `spawn` log `promptChars`, or by inspecting the streamed run).

## Test plan

- **Unit (`runner.test.ts`)**: create-mode prepend (multi-entry, newline-joined),
  blank-entry filtering, and revise-mode ignores commands. Pattern: the existing
  `buildPrompt …` tests at `runner.test.ts:108-129`.
- **Component (`SettingsView.test.tsx`)**: navigate to Models, add a chip (persists
  to `localStorage['planfold.settings'].defaultCommands`), remove it (back to
  `[]`). Pattern: the existing `'switches to Models and persists an effort change'`
  test at `SettingsView.test.tsx:37-46`.
- **Store (`useSettings.test.tsx`)**: the updated `toEqual` shape asserts the new
  field defaults to `[]` after legacy migration.

## Maintenance note

- **What future work interacts with this**: Plan 105 (provider-grouped model
  picker) rewrites `models.ts` and edits `useSettings.ts` + `SettingsView.tsx`'s
  `ModelsSection` and `App.tsx`'s `gen.start` sites — the **same** files this
  plan touches. If 105 lands first, re-apply this plan's additions as new fields
  (don't fight its `defaultBackendId` removal); if this lands first, 105's drift
  check will surface the `CommandsRow` + `defaultCommands` additions and must
  carry them forward. Sequence the two and run drift checks.
- **What to watch in review**: that `commands` is wired **only** at the create
  `gen.start` (not edit/revise), and that the prepend lives in the create branch
  of `buildPrompt` only (edit/revise prompts must be byte-identical to before).
- **Natural follow-ups (not in scope here)**: (1) filesystem discovery of
  installed commands/skills for a pick-list instead of free-form entry; (2) a
  per-composer override toggle; (3) applying defaults to revise/edit too. All
  deferred by decision.

## STOP conditions

- If `buildPrompt` no longer exists or backends have stopped routing through it
  (the drift check shows a refactor), STOP — the single-chokepoint premise is
  the whole design; report instead of threading `commands` into each backend.
- If `useSettings`'s `loadSettings` no longer spreads `DEFAULT_SETTINGS` first
  (so old payloads would carry `undefined` for `defaultCommands`), STOP — the
  no-migration assumption is broken; report before adding migration code.
- If `bg-accent/15` (or the chosen chip-remove hover token) doesn't resolve in
  the Tailwind build, use `hover:bg-hover` and continue — this is **not** a STOP.
- If any existing test outside the listed in-scope test files breaks, STOP and
  report — this change should be additive everywhere except the one `toEqual`.
```
