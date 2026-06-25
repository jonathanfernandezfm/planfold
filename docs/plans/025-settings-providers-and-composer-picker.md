# Plan 025: Settings provider pages + Composer multi-provider picker

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `docs/plans/README.md`.
>
> **Drift check (run first)**:
> `git diff --stat c7dd24c..HEAD -- src/renderer/src/models.ts src/renderer/src/settings/useSettings.ts src/renderer/src/settings/useSettings.test.tsx src/renderer/src/components/Composer.tsx src/renderer/src/components/Composer.test.tsx src/renderer/src/components/settings/SettingsView.tsx src/renderer/src/components/settings/SettingsView.test.tsx src/renderer/src/App.tsx src/renderer/src/theme/global.css`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> material mismatch, treat it as a STOP condition. Also run plans 023 & 024
> drift checks — this plan consumes their outputs.

## Status

- **Priority**: P1
- **Effort**: L
- **Risk**: MED
- **Depends on**: plan 023 (`@shared/providers` registry) AND plan 024 (`providerStatus` IPC)
- **Category**: feature (renderer UI)
- **Planned at**: commit `c7dd24c`, 2026-06-25

## Why this matters

Plans 023 and 024 gave Planfold a multi-provider backend and a way to ask "is
this CLI installed and logged in?" — but the user still sees only Claude models
and has no way to discover, enable, or configure Codex. This plan is the user-
visible half: a **Providers** section in Settings that shows a live status
card per provider (Ready / Not logged in / Not installed) with next-step
guidance and an enable/disable toggle, a **Models & generation** picker that
lists models from every enabled provider, and a **Composer** model dropdown
that finally lets the user pick across providers. After this plan the
end-to-end loop closes: a user can install Codex, see it go green in Settings,
enable it, and generate a plan with it.

This is a renderer-only plan. It adds no main-process code; it consumes the
`providerStatus` IPC from plan 024 and the `PROVIDERS`/`PROVIDER_LIST` registry
from plan 023.

## Current state

### File roles

| File                                                         | Role                                                                                                                                                          |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/renderer/src/models.ts`                                 | Flat `MODELS` array (Claude only) + `modelLabel`. **In scope** — derive from `@shared/providers`; add provider grouping + `providerOfModel`.                  |
| `src/renderer/src/settings/useSettings.ts`                   | `Settings` (defaultModel/effort/contextDirs) in `localStorage['planfold.settings']`. **In scope** — add `providers` enable-map.                               |
| `src/renderer/src/settings/useSettings.test.tsx`             | 4 tests incl. a whole-object `toEqual` migration assertion. **In scope** — update the migration test for the new `providers` field; add a toggle test.        |
| `src/renderer/src/components/settings/SettingsView.tsx`      | Settings shell + sections; `ModelsSection` lists `MODELS`. **In scope** — add `ProvidersSection`; make `ModelsSection` provider-aware.                        |
| `src/renderer/src/components/settings/SettingsView.test.tsx` | 5 existing tests. **In scope** — add provider-status + toggle tests; mock `providerStatus`.                                                                   |
| `src/renderer/src/components/Composer.tsx`                   | Model dropdown maps `MODELS` flat. **In scope** — group by provider, filter to enabled.                                                                       |
| `src/renderer/src/components/Composer.test.tsx`              | 6 existing tests; one asserts the exact submit payload, one finds `menuitem {name:'Sonnet 4.6'}`. **In scope** — keep both green; add a Codex-selection test. |
| `src/renderer/src/App.tsx`                                   | `submitComposer` + `askAi` call `gen.start` with no `provider`. **In scope** — derive `provider` from the model id and pass it through.                       |
| `src/renderer/src/theme/global.css`                          | Design tokens + unlayered CSS. **In scope** — add `--ok-*`/`--warn-*` tokens + provider-card / status-badge CSS.                                              |

### Path aliases (confirmed in `tsconfig.web.json:15-19`)

- `@shared/*` → `src/shared/*`
- `@ui` → `src/renderer/src/ui/index.ts`

The renderer imports shared types via `@shared/*` (e.g. `useGeneration.ts:2`).
Match that. Local renderer modules use **relative** imports.

### Current `models.ts` — `src/renderer/src/models.ts:1-15`

```ts
import type { Effort } from '@shared/agent'

export const MODELS = [
  { id: 'claude-opus-4-8', label: 'Opus 4.8' },
  { id: 'claude-sonnet-4-6', label: 'Sonnet 4.6' },
  { id: 'claude-haiku-4-5-20251001', label: 'Haiku 4.5' }
] as const

export const DEFAULT_MODEL = 'claude-opus-4-8'
export const DEFAULT_EFFORT: Effort = 'medium'
export const EFFORTS: Effort[] = ['low', 'medium', 'high', 'xhigh', 'max']

export function modelLabel(id: string): string {
  return MODELS.find((m) => m.id === id)?.label ?? id
}
```

`MODELS` is consumed by both `Composer.tsx:15` and `SettingsView.tsx:6`. The
existing `Composer.test.tsx:40` queries `menuitem {name:'Sonnet 4.6'}` and
`Composer.test.tsx:23-26` asserts the submit payload equals exactly
`{ task, model:'claude-opus-4-8', effort:'medium', contextDirs:[] }` — so the
Claude labels and the default model must stay identical, and the Composer
payload must NOT gain a `provider` field (provider is derived in `App.tsx`).

### Current `Settings` shape — `src/renderer/src/settings/useSettings.ts:5-18`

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

The migration test at `useSettings.test.tsx:30-36` does a whole-object
`toEqual({ defaultModel, defaultEffort, defaultContextDirs })`. Adding a
`providers` field to `Settings` **will break that test** unless it is updated
to include the new default — that update is explicit in Step 2.

### Current Models section — `SettingsView.tsx:174-205`

Renders a `DropdownMenu` of `MODELS` + an effort segmented control. The
`settings.defaultModel` is a single global string.

### Current Composer model dropdown — `Composer.tsx:88-106`

```tsx
<DropdownMenu>
  <DropdownMenuTrigger asChild>
    <Button variant="ghost" size="sm">
      {modelLabel(model)} <span className="ctl-caret">▾</span>
    </Button>
  </DropdownMenuTrigger>
  <DropdownMenuContent>
    {MODELS.map((m) => (
      <DropdownMenuItem key={m.id} active={m.id === model} onSelect={() => setModel(m.id)}>
        {m.label}
      </DropdownMenuItem>
    ))}
  </DropdownMenuContent>
</DropdownMenu>
```

### How App drives a generation — `src/renderer/src/App.tsx:123-145`

```ts
const submitComposer = async (config: ComposerConfig): Promise<void> => {
  const contextDirs = config.contextDirs.length ? config.contextDirs : vaultDir ? [vaultDir] : []
  setStreamModel(config.model)
  if (selectedPath) {
    // ... gen.start({ task, mode:'revise', currentPlan:raw, model:config.model, effort, contextDirs })
  } else {
    // ... gen.start({ task:config.task, model:config.model, effort:config.effort, contextDirs })
  }
}
```

`askAi` (`App.tsx:153-174`) does the same with `settings.defaultModel`. Both
must now derive `provider` and include it in the `gen.start` payload.

### Available IPC from plan 024

`window.planfold.providerStatus(): Promise<ProviderStatus[]>` where each entry
is `{ provider, installed, loggedIn, state, hint }` and `state` is
`'ready' | 'not-logged-in' | 'not-installed'`.

### Styling conventions (read before writing CSS)

From plan 008, documented and still true: `global.css` is **unlayered**, and
Tailwind utilities live in `layer(utilities)`. **Unlayered CSS always beats
layered CSS regardless of specificity.** All app chrome is styled via classes
in `global.css` using design tokens. Today there are `--danger-*` tokens
(light at `global.css:21`, dark at the `html[data-theme="dark"]` block around
`global.css:287-304`) but **no green/amber success-or-warning tokens**. This
plan adds `--ok-*` and `--warn-*` so status badges have correct semantics and
dark-mode parity.

### Icons — `iconoir-react`

Verified exports (already checked during planning): `Terminal`, `Key`,
`CheckCircle`, `WarningCircle`, `ShieldCheck`, `Refresh`, `InfoCircle` all
exist. Use `Terminal` for the Providers nav item (distinct from the Models
item's `Cpu`). For status badges: `CheckCircle` (ready), `WarningCircle`
(not-logged-in and not-installed — color differentiates), `Refresh` for the
refresh button. If any name fails typecheck, see the STOP condition.

## Commands you will need

| Purpose   | Command             | Expected on success          |
| --------- | ------------------- | ---------------------------- |
| Typecheck | `npm run typecheck` | exit 0, no errors            |
| Tests     | `npm test`          | all pass                     |
| Build     | `npm run build`     | completes, no errors         |
| Dev       | `npm run dev`       | app opens, no console errors |

## Scope

**In scope** (the only files you may create or modify):

- `src/renderer/src/models.ts` (rewrite as registry-derived)
- `src/renderer/src/settings/useSettings.ts` (add `providers` map)
- `src/renderer/src/settings/useSettings.test.tsx` (update migration test; add toggle test)
- `src/renderer/src/components/settings/SettingsView.tsx` (add Providers section; provider-aware Models section)
- `src/renderer/src/components/settings/SettingsView.test.tsx` (add provider tests)
- `src/renderer/src/components/Composer.tsx` (grouped, enabled-filtered model dropdown)
- `src/renderer/src/components/Composer.test.tsx` (add a Codex-selection test; keep existing green)
- `src/renderer/src/App.tsx` (derive `provider` in `submitComposer` + `askAi`)
- `src/renderer/src/theme/global.css` (new tokens + provider/status CSS)
- `docs/plans/README.md` (status row)

**Out of scope** (do NOT touch, even though they look related):

- Any main-process, preload, or shared file. Those are plans 023/024.
- `StreamingPlanView.tsx`, `DraftBar.tsx`, `WorkspaceHeader.tsx`, `VaultTree.tsx`, `PlanDocument.tsx`, the `ui/` primitives.
- The "Developer" / "Integrations" / "Account" / "Experimentals" stub sections — leave them as-is. Providers is a new section, not a replacement for a stub.
- The `Effort` type (`src/shared/agent.ts`) — keep the 5-level type; Codex clamping happens in the runner (plan 023).
- Login flows — detection + guidance only (per user decision). No `codex login` button.

## Git workflow

- Branch: `feat/providers-settings-composer-picker`
- Commit style: conventional commits, e.g.
  `feat(settings): add provider status cards and multi-provider model picker`.
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1 — Rewrite `src/renderer/src/models.ts` as registry-derived

The single source for "which models exist" becomes `@shared/providers`
(plan 023). The renderer adds convenience views on top. Replace the file with:

```ts
import type { Effort } from '@shared/agent'
import { PROVIDER_LIST, PROVIDERS, type ProviderId } from '@shared/providers'

export interface RendererModel {
  id: string
  label: string
  provider: ProviderId
}

export const MODELS: RendererModel[] = PROVIDER_LIST.flatMap((p) =>
  p.models.map((m) => ({ id: m.id, label: m.label, provider: p.id }))
)

export const MODELS_BY_PROVIDER: Record<ProviderId, RendererModel[]> = {
  claude: PROVIDERS.claude.models.map((m) => ({ id: m.id, label: m.label, provider: 'claude' })),
  codex: PROVIDERS.codex.models.map((m) => ({ id: m.id, label: m.label, provider: 'codex' }))
}

export const DEFAULT_MODEL = 'claude-opus-4-8'
export const DEFAULT_EFFORT: Effort = 'medium'
export const EFFORTS: Effort[] = ['low', 'medium', 'high', 'xhigh', 'max']

export function modelLabel(id: string): string {
  return MODELS.find((m) => m.id === id)?.label ?? id
}

export function providerOfModel(id: string): ProviderId {
  return MODELS.find((m) => m.id === id)?.provider ?? 'claude'
}

export function providerLabel(id: ProviderId): string {
  return PROVIDERS[id].label
}
```

Why this shape:

- `MODELS` is still a flat array, so `modelLabel(id)` (used by Composer +
  ModelsSection) works unchanged. The Claude labels stay identical →
  `Composer.test.tsx:40-44` stays green.
- `providerOfModel` is the helper `App.tsx` uses to derive the provider from
  the selected model id — it keeps `ComposerConfig` free of a `provider` field,
  so the existing submit-payload test (`Composer.test.tsx:21-27`) stays green.
- `DEFAULT_MODEL` is still `'claude-opus-4-8'` — no behavior change for
  existing users.

**Verify**: `npm run typecheck` → exit 0.

### Step 2 — Add the `providers` enable-map to `useSettings`

**2a.** In `src/renderer/src/settings/useSettings.ts`, import the type and
extend the shape:

```ts
import type { ProviderId } from '@shared/providers'

export interface ProviderEnable {
  enabled: boolean
}

export interface Settings {
  defaultModel: string
  defaultEffort: Effort
  defaultContextDirs: string[]
  providers: Record<ProviderId, ProviderEnable>
}
```

**2b.** Update `DEFAULT_SETTINGS`:

```ts
export const DEFAULT_SETTINGS: Settings = {
  defaultModel: DEFAULT_MODEL,
  defaultEffort: DEFAULT_EFFORT,
  defaultContextDirs: [],
  providers: {
    claude: { enabled: true },
    codex: { enabled: true }
  }
}
```

**2c.** Add a guarded merge in `loadSettings` so a stored payload from before
this plan (no `providers` key) still loads. Replace the `loadSettings` body's
return lines so they deep-merge `providers`:

```ts
function loadSettings(): Settings {
  const merge = (stored: Partial<Settings>): Settings => ({
    ...DEFAULT_SETTINGS,
    ...stored,
    providers: {
      claude: { enabled: stored.providers?.claude?.enabled ?? true },
      codex: { enabled: stored.providers?.codex?.enabled ?? true }
    }
  })
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (raw) return merge(JSON.parse(raw) as Partial<Settings>)
  } catch {
    /* fall through to legacy */
  }
  return merge(readLegacy())
}
```

`readLegacy()` already returns a `Partial<Settings>`; the new `providers` key
is absent there, so the `?? true` defaults kick in. No edit to `readLegacy` is
needed.

**Verify**: `npm run typecheck` → exit 0. Then `npm test -- useSettings` →
the **migration test** now FAILS (it asserts the whole object lacks
`providers`). That is expected; Step 3 fixes it.

### Step 3 — Update `useSettings.test.tsx`

**3a.** The existing migration test (`useSettings.test.tsx:25-36`) does a
whole-object `toEqual`. Update its expectation to include the default
`providers` map. Replace its `expect(result.current.settings).toEqual({ … })`
with:

```ts
expect(result.current.settings).toEqual({
  defaultModel: 'claude-haiku-4-5-20251001',
  defaultEffort: 'high',
  defaultContextDirs: ['/r'],
  providers: { claude: { enabled: true }, codex: { enabled: true } }
})
```

**3b.** Add a new test that toggling a provider persists:

```ts
it('persists a provider enable/disable toggle', () => {
  const { result } = renderHook(() => useSettings())
  act(() =>
    result.current.update({ providers: { claude: { enabled: true }, codex: { enabled: false } } })
  )
  expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}')).toMatchObject({
    providers: { codex: { enabled: false } }
  })
  const { result: second } = renderHook(() => useSettings())
  expect(second.current.settings.providers.codex.enabled).toBe(false)
})

it('defaults providers to enabled when upgrading an old payload', () => {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ defaultModel: 'claude-sonnet-4-6' }))
  const { result } = renderHook(() => useSettings())
  expect(result.current.settings.providers).toEqual({
    claude: { enabled: true },
    codex: { enabled: true }
  })
})
```

**Verify**: `npm test -- useSettings` → 6 tests pass (4 original with the
updated expectation + 2 new).

### Step 4 — Add the Providers section to `SettingsView.tsx`

**4a.** Extend the imports + `SectionId` + `NAV`:

```tsx
import { useEffect, useState } from 'react'
import type { JSX } from 'react'
import {
  ArrowLeft,
  Settings,
  SunLight,
  Cpu,
  Folder,
  Code,
  Puzzle,
  User,
  Flask,
  Terminal,
  CheckCircle,
  WarningCircle,
  Refresh
} from 'iconoir-react'
import { useSettings } from '../../settings/useSettings'
import { useTheme } from '../../theme/useTheme'
import { MODELS, MODELS_BY_PROVIDER, EFFORTS, modelLabel } from '../../models'
import { PROVIDER_LIST, type ProviderId } from '@shared/providers'
import type { ProviderStatus, ProviderState } from '@shared/ipc'
import {
  Button,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem
} from '@ui'
```

Add `'providers'` to the `SectionId` union and insert a nav item in the
Preferences group **before** the Models item (so the user sets up providers
before picking a default model):

```tsx
      { id: 'providers', label: 'Providers', icon: <Terminal width={16} height={16} aria-hidden /> },
      { id: 'models', label: 'Models & generation', icon: <Cpu width={16} height={16} aria-hidden /> },
```

Render the section in the panel:

```tsx
{
  section === 'providers' && <ProvidersSection />
}
```

**4b.** Add the `ProvidersSection` component (co-located, below `ContextSection`).
It fetches statuses on mount, shows a card per provider with the badge + hint +
enable toggle, and a Refresh button. The status IPC is fire-and-forget on
errors — a failed lookup downgrades gracefully to "unknown" copy.

```tsx
const STATE_COPY: Record<ProviderState, { label: string; tone: 'ok' | 'warn' | 'danger' }> = {
  ready: { label: 'Ready', tone: 'ok' },
  'not-logged-in': { label: 'Not logged in', tone: 'warn' },
  'not-installed': { label: 'Not installed', tone: 'danger' }
}

function ProvidersSection(): JSX.Element {
  const { settings, update } = useSettings()
  const [statuses, setStatuses] = useState<ProviderStatus[]>([])
  const [loading, setLoading] = useState(true)

  const refresh = async (): Promise<void> => {
    setLoading(true)
    try {
      setStatuses(await window.planfold.providerStatus())
    } catch {
      setStatuses([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refresh()
  }, [])

  const statusOf = (id: ProviderId): ProviderStatus | undefined =>
    statuses.find((s) => s.provider === id)

  return (
    <>
      <h2 className="settings-panel-h">Providers</h2>
      <p className="settings-panel-sub">
        AI providers used to generate plans. Planfold talks to each provider's local CLI.
      </p>
      <div className="provider-toolbar">
        <Button variant="ghost" size="sm" onClick={refresh} disabled={loading}>
          <Refresh width={14} height={14} aria-hidden /> Refresh
        </Button>
      </div>
      {PROVIDER_LIST.map((p) => {
        const st = statusOf(p.id)
        const enabled = settings.providers[p.id].enabled
        const copy = st ? STATE_COPY[st.state] : null
        return (
          <div key={p.id} className={'provider-card' + (enabled ? '' : ' off')}>
            <div className="provider-card-h">
              <div className="provider-card-title">
                <Terminal width={16} height={16} aria-hidden />
                <span>{p.label}</span>
                <span className={'provider-badge' + (copy ? ' tone-' + copy.tone : '')}>
                  {copy ? (
                    <>
                      {copy.tone === 'ok' ? (
                        <CheckCircle width={12} height={12} aria-hidden />
                      ) : (
                        <WarningCircle width={12} height={12} aria-hidden />
                      )}
                      {copy.label}
                    </>
                  ) : loading ? (
                    'Checking…'
                  ) : (
                    'Unknown'
                  )}
                </span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                aria-label={enabled ? `Disable ${p.label}` : `Enable ${p.label}`}
                aria-pressed={enabled}
                onClick={() =>
                  update({
                    providers: { ...settings.providers, [p.id]: { enabled: !enabled } }
                  })
                }
              >
                {enabled ? 'Disable' : 'Enable'}
              </Button>
            </div>
            {st?.hint && <div className="provider-hint">{st.hint}</div>}
          </div>
        )
      })}
    </>
  )
}
```

**Verify**: `npm run typecheck` → exit 0.

### Step 5 — Make the Models section provider-aware

The default-model dropdown must list models from **enabled providers only**.
Replace the `DropdownMenu` inside `ModelsSection` (`SettingsView.tsx:186-204`)
so it iterates `PROVIDER_LIST`, skips disabled providers, and renders a
non-menuitem group label before each provider's models. The `DropdownMenuItem`
text stays the bare model label (e.g. `"Sonnet 4.6"`) so the existing Composer
test's menuitem-name query pattern keeps working.

```tsx
function ModelsSection(): JSX.Element {
  const { settings, update } = useSettings()
  const enabledProviders = PROVIDER_LIST.filter((p) => settings.providers[p.id].enabled)
  return (
    <>
      <h2 className="settings-panel-h">Models &amp; generation</h2>
      <p className="settings-panel-sub">
        Defaults used when starting a new plan or asking the AI to revise.
      </p>
      <div className="setting-row">
        <div className="setting-row-info">
          <div className="setting-row-label">Default model</div>
          <div className="setting-row-desc">
            The planning model selected by default in the composer.
          </div>
        </div>
        <div className="setting-row-control">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm">
                {modelLabel(settings.defaultModel)} <span className="ctl-caret">▾</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {enabledProviders.flatMap((p) => [
                <div key={`grp-${p.id}`} className="dropdown-group-label" role="presentation">
                  {p.label}
                </div>,
                ...MODELS_BY_PROVIDER[p.id].map((m) => (
                  <DropdownMenuItem
                    key={m.id}
                    active={m.id === settings.defaultModel}
                    onSelect={() => update({ defaultModel: m.id })}
                  >
                    {m.label}
                  </DropdownMenuItem>
                ))
              ])}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <div className="setting-row">
        <div className="setting-row-info">
          <div className="setting-row-label">Default thinking effort</div>
          <div className="setting-row-desc">
            Higher effort is slower but more thorough. Codex supports low/medium/high.
          </div>
        </div>
        <div className="setting-row-control">
          <div className="settings-seg" role="radiogroup" aria-label="Default effort">
            {EFFORTS.map((e) => (
              <button
                key={e}
                type="button"
                role="radio"
                aria-checked={settings.defaultEffort === e}
                className={settings.defaultEffort === e ? 'on' : ''}
                onClick={() => update({ defaultEffort: e })}
              >
                {e}
              </button>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}
```

If a user's stored `defaultModel` belongs to a now-disabled provider, the
trigger label still resolves via `modelLabel` (it falls back to the raw id),
and the user can pick a new one. Do not auto-rewrite their setting — that is a
follow-up refinement, out of scope.

**Verify**: `npm run typecheck` → exit 0.

### Step 6 — Update the Composer dropdown

`src/renderer/src/components/Composer.tsx:88-106`. The dropdown lists models
from enabled providers only, grouped by provider. Read the enabled map from
`useSettings` (already imported at `Composer.tsx:14`).

Replace the dropdown body with:

```tsx
<DropdownMenu>
  <DropdownMenuTrigger asChild>
    <Button variant="ghost" size="sm">
      {modelLabel(model)} <span className="ctl-caret">▾</span>
    </Button>
  </DropdownMenuTrigger>
  <DropdownMenuContent>
    {PROVIDER_LIST.filter((p) => settings.providers[p.id].enabled).flatMap((p) => [
      <div key={`grp-${p.id}`} className="dropdown-group-label" role="presentation">
        {p.label}
      </div>,
      ...MODELS_BY_PROVIDER[p.id].map((m) => (
        <DropdownMenuItem key={m.id} active={m.id === model} onSelect={() => setModel(m.id)}>
          {m.label}
        </DropdownMenuItem>
      ))
    ])}
  </DropdownMenuContent>
</DropdownMenu>
```

Add the imports at the top of `Composer.tsx`:

```tsx
import { PROVIDER_LIST } from '@shared/providers'
import { MODELS_BY_PROVIDER } from '../models'
```

(The existing `import { MODELS, EFFORTS, modelLabel } from '../models'` at
`Composer.tsx:15` can drop `MODELS` if it's now unused — check with typecheck.
`EFFORTS` and `modelLabel` are still used.)

The submit payload (`ComposerConfig`) is **unchanged** — still
`{ task, model, effort, contextDirs }`. The default `model` state
(`Composer.tsx:34`) stays `'claude-opus-4-8'`.

**Verify**: `npm run typecheck` → exit 0. Then `npm test -- Composer` → all
6 existing tests pass unchanged (the "Sonnet 4.6" menuitem is still rendered
under the "Claude" group label; Claude is enabled by default; the submit
payload still has no `provider` field).

### Step 7 — Derive `provider` in `App.tsx`

The `GenerateRequest` (plan 023) accepts `provider?: ProviderId`. Derive it
from the model id so neither the Composer nor the user has to pass it
explicitly.

**7a.** Import the helper:

```tsx
import { providerOfModel } from './models'
```

**7b.** In `submitComposer` (`App.tsx:123-145`), add `provider` to both
`gen.start` calls:

```ts
await gen.start({
  task: config.task,
  mode: 'revise',
  currentPlan: raw,
  provider: providerOfModel(config.model),
  model: config.model,
  effort: config.effort,
  contextDirs
})
// …and the create branch:
await gen.start({
  task: config.task,
  provider: providerOfModel(config.model),
  model: config.model,
  effort: config.effort,
  contextDirs
})
```

**7c.** In `askAi` (`App.tsx:153-174`), add `provider: providerOfModel(settings.defaultModel)`
to the `gen.start` call (alongside `model: settings.defaultModel`).

**Verify**: `npm run typecheck` → exit 0. Then `npm test -- App` → existing
App tests pass (they don't assert on the gen.start payload's provider field).

### Step 8 — Add CSS: tokens + provider cards + status badges

Append to `src/renderer/src/theme/global.css` (unlayered, token-backed).

**8a.** Add `--ok-*` and `--warn-*` tokens next to the existing `--danger-*`
declarations. Light mode (near `global.css:21`):

```css
--ok-border: #cde6cf;
--ok-bg: #f3faf3;
--ok-text: #2f7a3a;
--warn-border: #f0e0b8;
--warn-bg: #fdf7e6;
--warn-text: #8a6a1a;
```

Dark mode (inside the `html[data-theme="dark"]` block, near `global.css:287-304`):

```css
--ok-border: #234226;
--ok-bg: #16221a;
--ok-text: #7fb58a;
--warn-border: #3d3318;
--warn-bg: #23211a;
--warn-text: #c6a965;
```

**8b.** Append the provider/status CSS (after the existing settings CSS
added by plan 008):

```css
/* ===== Providers (settings) ===== */
.provider-toolbar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 10px;
}
.provider-card {
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
  padding: 14px 16px;
  margin: 10px 0;
  transition: opacity 0.12s;
}
.provider-card.off {
  opacity: 0.55;
}
.provider-card-h {
  display: flex;
  align-items: center;
  gap: 12px;
}
.provider-card-title {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
  font-family: var(--ui);
  font-size: 14px;
  font-weight: 500;
  color: var(--ink);
}
.provider-card-title svg {
  color: var(--ink-soft);
}
.provider-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-family: var(--ui);
  font-size: 11px;
  font-weight: 500;
  padding: 3px 8px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--subtle-bg);
  color: var(--ink-soft);
}
.provider-badge.tone-ok {
  border-color: var(--ok-border);
  background: var(--ok-bg);
  color: var(--ok-text);
}
.provider-badge.tone-warn {
  border-color: var(--warn-border);
  background: var(--warn-bg);
  color: var(--warn-text);
}
.provider-badge.tone-danger {
  border-color: var(--danger-border);
  background: var(--danger-bg);
  color: var(--danger-text);
}
.provider-badge svg {
  width: 12px;
  height: 12px;
}
.provider-hint {
  margin-top: 8px;
  font-family: var(--mono);
  font-size: 11.5px;
  color: var(--ink-soft);
  background: var(--code-bg);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 6px 9px;
  word-break: break-word;
}
.dropdown-group-label {
  padding: 6px 10px 2px;
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--ink-soft);
}
```

**Verify**: `npm run typecheck` → exit 0 (CSS isn't typechecked, but this
confirms nothing else regressed). The visual check is in Step 10.

### Step 9 — Add provider tests to `SettingsView.test.tsx`

Extend the `beforeEach` mock to include `providerStatus`, then add tests.

```ts
beforeEach(() => {
  localStorage.clear()
  ;(window as unknown as { planfold: Partial<PlanfoldApi> }).planfold = {
    pickDirectory: vi.fn().mockResolvedValue('/repo/y'),
    providerStatus: vi.fn().mockResolvedValue([
      { provider: 'claude', installed: true, loggedIn: true, state: 'ready', hint: '' },
      {
        provider: 'codex',
        installed: true,
        loggedIn: false,
        state: 'not-logged-in',
        hint: 'Run `codex login`, or set OPENAI_API_KEY.'
      }
    ])
  }
})
```

Add tests:

```ts
  it('renders provider status badges in the Providers section', async () => {
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /Providers/ }))
    expect(await screen.findByText('Ready')).toBeInTheDocument()
    expect(screen.getByText('Not logged in')).toBeInTheDocument()
    expect(screen.getByText(/codex login/)).toBeInTheDocument()
  })

  it('disables Codex via the toggle and persists it', async () => {
    const user = userEvent.setup()
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /Providers/ }))
    await screen.findByText('Ready')
    const toggle = screen.getByRole('button', { name: /Disable Codex/ })
    await user.click(toggle)
    expect(JSON.parse(localStorage.getItem('planfold.settings') ?? '{}')).toMatchObject({
      providers: { codex: { enabled: false } }
    })
  })

  it('Refresh calls providerStatus again', async () => {
    const { providerStatus } = (window as unknown as { planfold: Partial<PlanfoldApi> }).planfold
    render(<SettingsView vaultDir="/v" onChangeVault={vi.fn()} onBack={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /Providers/ }))
    await screen.findByText('Ready')
    fireEvent.click(screen.getByRole('button', { name: /Refresh/ }))
    await screen.findByText('Ready')
    expect(providerStatus).toHaveBeenCalledTimes(2)
  })
```

Also keep the existing Models-section effort test green — it clicks "Models &
generation" and the radio "high"; that still works (Claude is enabled by
default → the Sonnet/Haiku items render → the effort control is unchanged).

**Verify**: `npm test -- SettingsView` → 8 tests pass (5 existing + 3 new).

### Step 10 — Add a Codex-selection test to `Composer.test.tsx`

Append one test that proves a Codex model appears and is selectable (Claude +
Codex are both enabled by default):

```ts
  it('lists and selects a Codex model when Codex is enabled', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(<Composer mode="create" onSubmit={onSubmit} />)
    await user.click(screen.getByRole('button', { name: /Opus 4\.8/ }))
    // group label "Codex" is present, plus the Codex model menuitem
    expect(await screen.findByText('Codex')).toBeInTheDocument()
    await user.click(await screen.findByRole('menuitem', { name: 'GPT-5 Codex' }))
    fireEvent.change(screen.getByPlaceholderText(/Describe the task/), { target: { value: 'p' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    expect(onSubmit.mock.calls[0][0].model).toBe('gpt-5-codex')
  })
```

Note: the `findByText('Codex')` matches the group-label div (role=`presentation`,
so it isn't a menuitem and won't collide with the menuitem query). The
menuitem-name query `'GPT-5 Codex'` matches the label defined for that model
in plan 023's `PROVIDER_MODELS.codex`.

**Verify**: `npm test -- Composer` → 7 tests pass (6 existing + 1 new).

### Step 11 — Full verification

Run, in order:

```
npm run typecheck
npm test
npm run build
```

All three must succeed. `npm test` must show the prior tests plus the new
`useSettings` (2), `SettingsView` (3), and `Composer` (1) tests — no existing
test regresses. The plan-023 (`map-codex`, runner) and plan-024 (`status`)
tests remain green too.

## Test plan

- **`useSettings.test.tsx`** (Step 3): updated migration `toEqual` (includes
  `providers`), new toggle-persists test, new upgrade-defaults-providers test.
- **`SettingsView.test.tsx`** (Step 9): status badges render from the mocked
  `providerStatus` IPC; disable toggle persists; Refresh re-calls the IPC.
  Pattern source: existing `SettingsView.test.tsx` (RTL + userEvent + mocked
  `window.planfold`).
- **`Composer.test.tsx`** (Step 10): Codex model appears under a group label
  and is selectable; the submit `model` reflects it. Pattern source: the
  existing model-dropdown test at `Composer.test.tsx:36-45`.
- **No new test for `models.ts`**: it's a thin derivation from the registry;
  the Composer + Settings tests cover its observable behavior.
- **No new test for `App.tsx` provider derivation**: covered indirectly — if
  `providerOfModel` were wrong, the gen flow would still typecheck and run,
  so add a tiny unit test for `providerOfModel`/`modelLabel` if you want
  coverage; optional, not required by done criteria.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `src/renderer/src/models.ts` exports `MODELS` (with `.provider`),
      `MODELS_BY_PROVIDER`, `modelLabel`, `providerOfModel`, `providerLabel`,
      `DEFAULT_MODEL` (still `'claude-opus-4-8'`).
- [ ] `npm run typecheck` exits 0.
- [ ] `npm test` exits 0; new tests exist and pass:
      `useSettings` (+2), `SettingsView` (+3), `Composer` (+1). All
      pre-existing tests pass.
- [ ] `npm run build` completes without errors.
- [ ] `Settings` has a `providers: Record<ProviderId, { enabled: boolean }>`
      field; `DEFAULT_SETTINGS.providers` has both providers enabled; a stored
      payload without `providers` upgrades with both enabled (the new
      upgrade-defaults test is the guard).
- [ ] `SettingsView` has a "Providers" section rendering one card per provider
      with a status badge (tone ok/warn/danger), the backend hint, and an
      enable/disable toggle that persists to `useSettings`.
- [ ] `ModelsSection` default-model dropdown lists only enabled-provider
      models, grouped by provider via non-menuitem `.dropdown-group-label`.
- [ ] `Composer` model dropdown lists only enabled-provider models, grouped.
      The submit payload is still exactly `{ task, model, effort, contextDirs }`
      (no `provider` field) — the existing create-mode test is the guard.
- [ ] `App.submitComposer` and `App.askAi` pass `provider: providerOfModel(...)`
      into `gen.start`.
- [ ] `global.css` defines `--ok-*`, `--warn-*` in both light and dark token
      blocks, plus the `.provider-*` / `.dropdown-group-label` classes
      (unlayered).
- [ ] No files outside the in-scope list are modified (`git status`), except
      `docs/plans/README.md`.
- [ ] `docs/plans/README.md` status row for Plan 025 updated.
- [ ] Manual check (`npm run dev`): Settings → Providers shows live status
      cards (with at least Claude detected); toggling Codex off removes Codex
      models from both the Models default-picker and the Composer dropdown;
      dark mode renders the new badges correctly.

## STOP conditions

Stop and report back (do not improvise) if:

- Plans 023 or 024 have not landed (`@shared/providers` or
  `window.planfold.providerStatus` is missing). This plan depends on both; do
  not stub them locally — report and wait.
- The code at `models.ts:1-15`, `useSettings.ts:5-18`, `SettingsView.tsx:174-205`,
  `Composer.tsx:88-106`, or `App.tsx:123-174` does not match the "Current
  state" excerpts (drift past `c7dd24c`).
- Any icon (`Terminal`, `CheckCircle`, `WarningCircle`, `Refresh`) is not a
  valid `iconoir-react` export (Step 4 typecheck fails). Inspect
  `node_modules/iconoir-react/dist/index.d.ts`, choose the closest valid name,
  and report the substitution. Do not guess silently.
- The existing `Composer.test.tsx:21-27` exact-payload assertion or the
  `useSettings.test.tsx:25-36` migration assertion cannot be satisfied
  simultaneously with the new `providers` field after Step 3 — report rather
  than weakening the assertions.
- `Radix` `DropdownMenuContent` rejects the non-menuitem `.dropdown-group-label`
  `<div>` children (Step 5/6 fails to render or throws) — report; the fallback
  is to prefix each item's text with the provider label and update the tests,
  but try the group-label approach first.
- A step's verification fails twice after a reasonable fix attempt.
- The work appears to require touching any file outside the in-scope list.

## Maintenance notes

- **One source of truth for the model list**: `@shared/providers` (plan 023).
  `src/renderer/src/models.ts` is now a thin view. Do not re-introduce a
  parallel hardcoded list — adding a model means editing the registry only.
- **`ComposerConfig` has no `provider` field on purpose**: the provider is
  derived from the model id in `App.tsx` via `providerOfModel`. If a future
  change makes the model→provider mapping ambiguous (e.g. two providers share
  a model id), `providerOfModel` returns the first match — make ids unique
  across providers instead of complicating the config shape.
- **Enable/disable is renderer-only** (`localStorage['planfold.settings']`).
  The main process does not know which providers are "enabled" — it spawns
  whatever provider the request names. A disabled provider's models are simply
  never sent. If you ever need the main process to refuse a disabled provider,
  that requires an IPC + main-side config (out of scope here).
- **Status caching**: `ProvidersSection` calls `providerStatus` on mount and
  on Refresh only. Do not poll. Two `spawnSync` PATH lookups per open is fine;
  per-second is not (see plan 024 maintenance notes).
- **Adding a third provider**: add it to `@shared/providers` (plan 023), add
  an auth marker (plan 024), and the UI picks it up automatically — `PROVIDER_LIST`
  drives both the Providers cards and the model dropdowns. You only need to
  edit `DEFAULT_SETTINGS.providers` to include the new id with a default.
- **Reviewer focus**: (1) `ComposerConfig` shape unchanged (the existing test
  is the guard); (2) `providers` defaults safely when upgrading; (3) status
  badges are token-backed for dark mode; (4) the model dropdown never shows
  disabled-provider models in either Settings or the Composer; (5) `App.tsx`
  threads `provider` into every `gen.start` call.
