# Plan 083: Settings UI — backend picker + Anthropic API-key entry

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving on. If
> anything in "STOP conditions" occurs, stop and report — do not improvise.
> When done, update the status row for this plan in `docs/plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat c49af80..HEAD -- src/renderer/src/settings/useSettings.ts src/renderer/src/components/settings/SettingsView.tsx src/renderer/src/App.tsx src/shared/ipc.ts`
> Confirm Plans 080–082 have landed. Compare the "Current state" excerpts against
> the live code; on a mismatch, STOP.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: LOW (renderer-only; the key never lives in the renderer)
- **Depends on**:
  - `docs/plans/080-backend-registry-and-dispatch.md` (`backendId` on `GenerateRequest`)
  - `docs/plans/081-api-key-keychain-storage.md` (`setApiKey`/`hasApiKey`/`deleteApiKey` IPC)
  - `docs/plans/082-anthropic-api-backend.md` (the `'anthropic-api'` backend to select)
- **Category**: direction / dx
- **Planned at**: commit `c49af80`, 2026-06-26

## Why this matters

Plans 080–082 added a second backend and encrypted key storage, but nothing in
the UI lets a user **choose** the Anthropic API backend or **enter** their key.
This plan wires the entry points the spike specified (§5 Q4): a **Backend** row
in the existing *Models & generation* settings section (backend and model are
related choices), and an **API key** field in the *Developer* section. It adds
`defaultBackendId` to the renderer settings store and threads it into the three
generation start calls so a chosen backend is actually used. The key is set/
cleared through the Plan 081 IPC (`setApiKey`/`hasApiKey`/`deleteApiKey`) — the
renderer never reads or holds the key value, only its presence.

## Current state

- `src/renderer/src/settings/useSettings.ts` — the shared settings store
  (`useSyncExternalStore`). `Settings` interface (lines 5-9) and
  `DEFAULT_SETTINGS` (14-18):

  ```ts
  export interface Settings {
    defaultModel: string
    defaultEffort: Effort
    defaultContextDirs: string[]
  }
  export const DEFAULT_SETTINGS: Settings = {
    defaultModel: DEFAULT_MODEL,
    defaultEffort: DEFAULT_EFFORT,
    defaultContextDirs: []
  }
  ```

- `src/renderer/src/components/settings/SettingsView.tsx`:
  - `ModelsSection()` (lines 235-275) renders the model + effort
    `SingleSelect`s using `const { settings, update } = useSettings()`. The new
    Backend row goes here, same `setting-row` markup.
  - `isStub('developer')` currently renders `StubSection` (line 159, 167-169).
    This plan replaces the *Developer* stub with a real `DeveloperSection` that
    holds the API-key field. Remove `'developer'` from `isStub` and drop it from
    the `STUB_COPY`/nav `stub: true` handling for that one id.
  - `SingleSelect` and `Button` are imported from `@ui` (line 18); reuse them.

- `src/renderer/src/models.ts` — `MODELS`, `DEFAULT_MODEL`, `EFFORTS`. Add a
  `BACKENDS` list here (parallel to `MODELS`) so the picker has labels.

- `src/renderer/src/App.tsx` — three `gen.start({...})` calls that build a
  `GenerateRequest`: lines **198** (revise via composer), **217** (create via
  composer), **249** (revise via Ask-AI). `settings` from `useSettings()` is in
  component scope (used at 240, 253). Each call must add
  `backendId: settings.defaultBackendId`.

- `src/shared/ipc.ts` — after Plan 081, `PlanfoldApi` has
  `setApiKey(id, value)`, `hasApiKey(id)`, `deleteApiKey(id)`; preload bridges
  them to `window.planfold`. The key id for Anthropic is the string `'anthropic'`
  (Plan 081's `ANTHROPIC_KEY_ID`). The renderer uses the literal `'anthropic'`.

**Conventions:** `setting-row` / `setting-row-info` / `setting-row-label` /
`setting-row-desc` / `setting-row-control` markup (see `ModelsSection`/
`ContextSection`). Renderer settings persist via `update({...})` (localStorage).
Tests are co-located `*.test.tsx` (jsdom env). `useSettings` exposes
`_resetSettingsStore()` for tests.

## Commands you will need

| Purpose   | Command                                                           | Expected     |
| --------- | ---------------------------------------------------------------- | ------------ |
| Typecheck | `npm run typecheck`                                              | exit 0       |
| Tests     | `npm test`                                                       | all pass     |
| One file  | `npx vitest run src/renderer/src/settings/useSettings.test.ts`  | pass         |
| Build     | `npm run build`                                                  | exit 0       |
| Dev (manual smoke) | `npm run dev`                                          | app launches |

Repo root `E:\development\projects\planfold`; npm only.

## Scope

**In scope** (modify/create only these):

- `src/renderer/src/settings/useSettings.ts` (add `defaultBackendId`)
- `src/renderer/src/models.ts` (add `BACKENDS` + `DEFAULT_BACKEND_ID`)
- `src/renderer/src/components/settings/SettingsView.tsx` (Backend row + DeveloperSection)
- `src/renderer/src/App.tsx` (thread `backendId` into the 3 `gen.start` calls)
- A test file for the key field, e.g. `src/renderer/src/components/settings/SettingsView.developer.test.tsx` (create), and/or extend `useSettings.test.ts` if it exists.

**Out of scope** (do NOT touch):

- `src/main/**`, `src/preload/**`, `src/shared/**` — the IPC + backend already
  exist (Plans 080-082). This plan is renderer-only.
- The per-composer model dropdown (`Composer.tsx`) — backend is a global default
  here (spike §5 Q4); a per-composer backend picker is a later plan.
- Storing the key in `useSettings`/localStorage — **forbidden** (Plan 081, spike
  §5 Q2). The renderer must only call `setApiKey`/`hasApiKey`/`deleteApiKey`.

## Git workflow

- Branch: `advisor/083-settings-backend-picker`.
- Conventional commits, e.g. `feat(settings): backend picker + Anthropic API-key entry`.
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Add `BACKENDS` to `models.ts`

In `src/renderer/src/models.ts`, add:

```ts
export const BACKENDS = [
  { id: 'claude-cli', label: 'Claude CLI' },
  { id: 'anthropic-api', label: 'Anthropic API' }
] as const

export const DEFAULT_BACKEND_ID = 'claude-cli'
```

These ids must exactly match the backend `id`s registered in the main process
(`ClaudeCliBackend.id = 'claude-cli'`, `AnthropicApiBackend.id = 'anthropic-api'`).

**Verify**: `npm run typecheck` → exit 0.

### Step 2: Add `defaultBackendId` to the settings store

In `src/renderer/src/settings/useSettings.ts`:

1. Import the default: `import { DEFAULT_MODEL, DEFAULT_EFFORT, DEFAULT_BACKEND_ID } from '../models'`.
2. Add the field to `Settings` and `DEFAULT_SETTINGS`:
   ```ts
   export interface Settings {
     defaultModel: string
     defaultEffort: Effort
     defaultContextDirs: string[]
     defaultBackendId: string
   }
   export const DEFAULT_SETTINGS: Settings = {
     defaultModel: DEFAULT_MODEL,
     defaultEffort: DEFAULT_EFFORT,
     defaultContextDirs: [],
     defaultBackendId: DEFAULT_BACKEND_ID
   }
   ```
   `loadSettings()` already spreads `{ ...DEFAULT_SETTINGS, ...parsed }`, so
   existing stored settings without the field fall back to `'claude-cli'` — no
   migration code needed.

**Verify**: `npm run typecheck` → exit 0;
`npx vitest run src/renderer/src/settings/useSettings.test.ts` → pass (if the
file exists; if it does not, skip and rely on step 5).

### Step 3: Add the Backend row to `ModelsSection`

In `SettingsView.tsx`, import `BACKENDS` (extend the existing
`import { MODELS, EFFORTS } from '../../models'`). Inside `ModelsSection`, add a
`setting-row` **above** the Default-model row:

```tsx
<div className="setting-row">
  <div className="setting-row-info">
    <div className="setting-row-label">Backend</div>
    <div className="setting-row-desc">
      Where plans are generated. “Claude CLI” uses your local <code>claude</code>;
      “Anthropic API” uses your API key (set it in Developer).
    </div>
  </div>
  <div className="setting-row-control">
    <SingleSelect
      ariaLabel="Backend"
      value={settings.defaultBackendId}
      onValueChange={(v) => update({ defaultBackendId: v })}
      options={BACKENDS.map((b) => ({ value: b.id, label: b.label }))}
    />
  </div>
</div>
```

**Verify**: `npm run typecheck` → exit 0.

### Step 4: Replace the Developer stub with a real API-key section

1. In `SettingsView.tsx`, remove `'developer'` from the `isStub` predicate
   (line 167-169) so it no longer routes to `StubSection`:
   ```ts
   function isStub(id: SectionId): boolean {
     return id === 'integrations' || id === 'account' || id === 'experimentals'
   }
   ```
   Also remove `stub: true` from the `developer` nav item (lines 68-72) so its
   "Soon" badge disappears, and delete the `developer` entry from `STUB_COPY`.

2. In the section switch (around line 153-159), add:
   ```tsx
   {section === 'developer' && <DeveloperSection />}
   ```

3. Add the `DeveloperSection` component. It reflects key **presence** only
   (never the value), via `window.planfold.hasApiKey('anthropic')`:

   ```tsx
   function DeveloperSection(): JSX.Element {
     const [hasKey, setHasKey] = useState(false)
     const [draft, setDraft] = useState('')
     const [busy, setBusy] = useState(false)
     const [error, setError] = useState<string | null>(null)

     useEffect(() => {
       window.planfold.hasApiKey('anthropic').then(setHasKey)
     }, [])

     const save = async (): Promise<void> => {
       const value = draft.trim()
       if (!value) return
       setBusy(true)
       setError(null)
       try {
         await window.planfold.setApiKey('anthropic', value)
         setHasKey(true)
         setDraft('')
       } catch (e) {
         setError(e instanceof Error ? e.message : 'Could not store the key')
       } finally {
         setBusy(false)
       }
     }

     const remove = async (): Promise<void> => {
       setBusy(true)
       await window.planfold.deleteApiKey('anthropic')
       setHasKey(false)
       setBusy(false)
     }

     return (
       <>
         <h2 className="settings-panel-h">Developer</h2>
         <p className="settings-panel-sub">Advanced agent configuration.</p>
         <div className="setting-row">
           <div className="setting-row-info">
             <div className="setting-row-label">Anthropic API key</div>
             <div className="setting-row-desc">
               Used by the “Anthropic API” backend. Stored encrypted by your OS;
               it is never saved in app settings or sent back to this window.
               {hasKey && <strong> A key is configured.</strong>}
               {error && <span role="alert"> {error}</span>}
             </div>
           </div>
           <div className="setting-row-control">
             <input
               type="password"
               aria-label="Anthropic API key"
               placeholder={hasKey ? 'Replace stored key…' : 'sk-ant-…'}
               value={draft}
               onChange={(e) => setDraft(e.target.value)}
               className="settings-input"
             />
             <Button variant="ghost" size="sm" onClick={save} disabled={busy || !draft.trim()}>
               Save
             </Button>
             {hasKey && (
               <Button variant="ghost" size="sm" onClick={remove} disabled={busy}>
                 Remove
               </Button>
             )}
           </div>
         </div>
       </>
     )
   }
   ```

   Add `useEffect` to the React import if not already present (line 1 imports
   `useEffect, useState`). The `.settings-input` class may not exist; if
   `npm run dev` shows an unstyled input, that is acceptable for this plan (no
   new CSS required) — but if a `.settings-input` or similar already exists in
   `global.css`, reuse it. Do **not** add a large CSS block; a plain password
   input is fine.

**Verify**: `npm run typecheck` → exit 0.

### Step 5: Thread `backendId` into generation

In `src/renderer/src/App.tsx`, add `backendId: settings.defaultBackendId` to all
**three** `gen.start({...})` request objects (lines ~198, ~217, ~249). Example
for the composer-create call (line 217):

```ts
await gen.start({
  task: config.task,
  model: config.model,
  effort: config.effort,
  contextDirs,
  backendId: settings.defaultBackendId
})
```

`settings` is already in component scope. Apply the same one-line addition to
the other two calls.

**Verify**: `npm run typecheck` → exit 0;
`grep -n "backendId: settings.defaultBackendId" src/renderer/src/App.tsx` → 3
matches.

### Step 6: Test the Developer key field

Create `src/renderer/src/components/settings/SettingsView.developer.test.tsx`.
Mock `window.planfold` with the three secret methods. Model the render/interaction
on any existing `*.test.tsx` (jsdom). Cover:

- On mount, `hasApiKey('anthropic')` is called; "A key is configured." shows
  only when it resolves `true`.
- Typing a value and clicking **Save** calls `setApiKey('anthropic', <value>)`
  and clears the input.
- **Remove** calls `deleteApiKey('anthropic')` and hides itself.

Sketch:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { SettingsView } from './SettingsView'

const planfold = {
  hasApiKey: vi.fn().mockResolvedValue(false),
  setApiKey: vi.fn().mockResolvedValue(undefined),
  deleteApiKey: vi.fn().mockResolvedValue(undefined),
  pickDirectory: vi.fn()
}
beforeEach(() => {
  vi.clearAllMocks()
  // @ts-expect-error partial stub for the test
  globalThis.window.planfold = planfold
})

function openDeveloper() {
  render(<SettingsView vaultDir={null} onChangeVault={() => {}} onBack={() => {}} />)
  fireEvent.click(screen.getByText('Developer'))
}

describe('Developer settings — API key', () => {
  it('saves a typed key via setApiKey', async () => {
    openDeveloper()
    const input = await screen.findByLabelText('Anthropic API key')
    fireEvent.change(input, { target: { value: 'test-key-123' } })
    fireEvent.click(screen.getByText('Save'))
    await waitFor(() => expect(planfold.setApiKey).toHaveBeenCalledWith('anthropic', 'test-key-123'))
  })

  it('shows configured state and removes the key', async () => {
    planfold.hasApiKey.mockResolvedValue(true)
    openDeveloper()
    await screen.findByText(/A key is configured/)
    fireEvent.click(screen.getByText('Remove'))
    await waitFor(() => expect(planfold.deleteApiKey).toHaveBeenCalledWith('anthropic'))
  })
})
```

> Do not put any real API key in the test — `'test-key-123'` is a dummy.

**Verify**: `npx vitest run src/renderer/src/components/settings/SettingsView.developer.test.tsx`
→ 2 pass.

### Step 7: Manual smoke (optional but recommended)

`npm run dev`, open Settings → Models & generation: a **Backend** dropdown
appears with “Claude CLI” / “Anthropic API”. Settings → Developer: an
**Anthropic API key** field. Entering a key and clicking Save shows “A key is
configured.”; a **Remove** button appears. (No need to make a real API call.)

## Test plan

- New `SettingsView.developer.test.tsx`: save calls `setApiKey`; configured
  state + remove calls `deleteApiKey`. `window.planfold` mocked.
- Optionally extend `useSettings.test.ts` to assert `defaultBackendId` defaults
  to `'claude-cli'` and `update({ defaultBackendId })` persists.
- Verification: `npm test` → all pass including new tests.

## Done criteria

ALL must hold:

- [ ] `npm run typecheck` exits 0
- [ ] `npm test` exits 0; the new Developer key test passes
- [ ] `npm run build` exits 0
- [ ] `grep -n "backendId: settings.defaultBackendId" src/renderer/src/App.tsx` → 3 matches
- [ ] `grep -rn "setApiKey\|hasApiKey\|deleteApiKey" src/renderer/src` shows the key is only **set/checked/deleted**, never read back (no `getApiKey`)
- [ ] No key value is written to localStorage/`useSettings` (`grep -rn "apiKey\|api_key" src/renderer/src/settings/useSettings.ts` → no matches)
- [ ] No files outside the in-scope list are modified
- [ ] `docs/plans/README.md` status row for 083 updated

## STOP conditions

Stop and report back if:

- `window.planfold.setApiKey` / `hasApiKey` / `deleteApiKey` are undefined
  (Plan 081 has not landed) — this plan depends on them.
- `GenerateRequest` has no `backendId` field (Plan 080 has not landed).
- `SettingsView.tsx` no longer matches the `ModelsSection` / `isStub` /
  `STUB_COPY` structure in "Current state" (it was refactored, e.g. by the
  concurrent `settings-providers-and-composer-picker` plan) — reconcile the
  Backend/key UI with that structure rather than reverting it.

## Maintenance notes

- **Reviewer focus**: the key value never touches `useSettings`/localStorage and
  is never read back into the renderer; the input is `type="password"`.
- When the concurrent `settings-providers-and-composer-picker` plan lands, its
  Providers UI and this Backend/key UI overlap — they should be merged into one
  section by the maintainer (both live in `SettingsView.tsx`).
- A per-composer backend dropdown (so a single plan can override the default
  backend) is a natural follow-up; it would thread `backendId` from
  `ComposerConfig` instead of `settings.defaultBackendId`.
- If `safeStorage` is unavailable (Linux without a keyring, Plan 081), Save
  surfaces the thrown error inline — verify the message is legible.
