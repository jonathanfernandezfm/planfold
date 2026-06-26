import { useEffect, useState } from 'react'
import type { JSX } from 'react'
import {
  ArrowLeft,
  Settings,
  SunLight,
  HalfMoon,
  Cpu,
  Folder,
  Code,
  Puzzle,
  User,
  Flask
} from 'iconoir-react'
import { useSettings } from '../../settings/useSettings'
import { useTheme } from '../../theme/useTheme'
import { MODELS, EFFORTS, BACKENDS } from '../../models'
import type { Effort } from '@shared/agent'
import { Button, SingleSelect, cn } from '@ui'

type SectionId =
  | 'general'
  | 'appearance'
  | 'models'
  | 'context'
  | 'developer'
  | 'integrations'
  | 'account'
  | 'experimentals'

interface NavItem {
  id: SectionId
  label: string
  icon: JSX.Element
  stub?: boolean
}

const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: 'General',
    items: [
      { id: 'general', label: 'General', icon: <Settings width={16} height={16} aria-hidden /> }
    ]
  },
  {
    group: 'Preferences',
    items: [
      {
        id: 'appearance',
        label: 'Appearance',
        icon: <SunLight width={16} height={16} aria-hidden />
      },
      {
        id: 'models',
        label: 'Models & generation',
        icon: <Cpu width={16} height={16} aria-hidden />
      },
      {
        id: 'context',
        label: 'Default context',
        icon: <Folder width={16} height={16} aria-hidden />
      }
    ]
  },
  {
    group: 'Advanced',
    items: [
      {
        id: 'developer',
        label: 'Developer',
        icon: <Code width={16} height={16} aria-hidden />
      },
      {
        id: 'integrations',
        label: 'Integrations',
        icon: <Puzzle width={16} height={16} aria-hidden />,
        stub: true
      },
      {
        id: 'account',
        label: 'Account',
        icon: <User width={16} height={16} aria-hidden />,
        stub: true
      },
      {
        id: 'experimentals',
        label: 'Experimentals',
        icon: <Flask width={16} height={16} aria-hidden />,
        stub: true
      }
    ]
  }
]

export interface SettingsViewProps {
  vaultDir: string | null
  onChangeVault: () => void
  onBack: () => void
}

export function SettingsView({ vaultDir, onChangeVault, onBack }: SettingsViewProps): JSX.Element {
  const [section, setSection] = useState<SectionId>('general')

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onBack()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onBack])

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-paper">
      <header className="settings-topbar flex shrink-0 items-center gap-3.5 border-b border-line px-8 py-5">
        <Button
          variant="ghost"
          size="sm"
          className="gap-[7px] rounded-lg px-2.5 py-1.5 text-[13px]"
          aria-label="Back to workspace"
          onClick={onBack}
        >
          <ArrowLeft width={16} height={16} aria-hidden />
          Back
        </Button>
        <span className="font-read text-[22px] font-semibold">Settings</span>
      </header>
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <nav
          className="flex shrink-0 grow-0 basis-[300px] flex-col overflow-y-auto border-r border-line bg-rail px-4 py-7 [scrollbar-gutter:stable]"
          aria-label="Settings sections"
        >
          {NAV.map((grp, gi) => (
            <div
              key={grp.group}
              className={cn(gi > 0 && 'mt-5 border-t border-line pt-4')}
            >
              <div className="mx-3.5 mb-2.5 text-[10px] uppercase tracking-[0.09em] text-ink-soft">
                {grp.group}
              </div>
              {grp.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={cn(
                    'box-border mt-0.5 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left font-ui text-[12.5px] text-ink bg-transparent transition-colors outline-none border-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-accent [&>svg]:shrink-0 [&>svg]:opacity-85',
                    section === item.id && 'bg-accent-soft font-medium text-accent',
                    item.stub && 'opacity-60'
                  )}
                  aria-current={section === item.id ? 'true' : undefined}
                  onClick={() => setSection(item.id)}
                >
                  {item.icon}
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.stub && (
                    <span className="ml-auto shrink-0 text-[10px] uppercase tracking-[0.06em] text-ink-soft">
                      Soon
                    </span>
                  )}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <main className="flex-1 overflow-y-auto flex flex-col items-center [scrollbar-gutter:stable_both-edges]">
          <div className="max-w-[700px] px-14 pt-12 pb-[120px]">
            {section === 'general' && (
              <GeneralSection vaultDir={vaultDir} onChangeVault={onChangeVault} />
            )}
            {section === 'appearance' && <AppearanceSection />}
            {section === 'models' && <ModelsSection />}
            {section === 'context' && <ContextSection />}
            {section === 'developer' && <DeveloperSection />}
            {isStub(section) && <StubSection id={section} />}
          </div>
        </main>
      </div>
    </div>
  )
}

function isStub(id: SectionId): boolean {
  return id === 'integrations' || id === 'account' || id === 'experimentals'
}

function GeneralSection({
  vaultDir,
  onChangeVault
}: {
  vaultDir: string | null
  onChangeVault: () => void
}): JSX.Element {
  return (
    <>
      <h2 className="mb-2.5 font-read text-[26px] font-semibold leading-[1.15]">General</h2>
      <p className="mb-10 text-[13.5px] leading-[1.5] text-ink-soft">Where your plans live on disk.</p>
      <div className="flex items-start gap-7 border-b border-line py-6 last:border-b-0">
        <div className="min-w-0 flex-1">
          <div className="text-[14.5px] font-medium text-ink">Vault folder</div>
          <div className="mt-1.5 text-[12.5px] leading-[1.55] text-ink-soft">
            Plans are stored as .md files in this folder.
          </div>
          {vaultDir ? (
            <div
              className="break-all rounded-[9px] border border-line bg-code px-[13px] py-2.5 font-mono text-[12.5px] leading-[1.5] text-ink-soft"
              style={{ marginTop: 14 }}
            >
              {vaultDir}
            </div>
          ) : (
            <div
              className="mt-1.5 text-[12.5px] leading-[1.55] text-ink-soft"
              style={{ marginTop: 14 }}
            >
              No vault selected.
            </div>
          )}
        </div>
        <div className="shrink-0">
          <Button variant="ghost" size="sm" onClick={onChangeVault}>
            Change…
          </Button>
        </div>
      </div>
    </>
  )
}

function AppearanceSection(): JSX.Element {
  const { theme, setTheme } = useTheme()
  return (
    <>
      <h2 className="mb-2.5 font-read text-[26px] font-semibold leading-[1.15]">Appearance</h2>
      <p className="mb-10 text-[13.5px] leading-[1.5] text-ink-soft">How Planfold looks.</p>
      <div className="flex items-start gap-7 border-b border-line py-6 last:border-b-0">
        <div className="min-w-0 flex-1">
          <div className="text-[14.5px] font-medium text-ink">Theme</div>
          <div className="mt-1.5 text-[12.5px] leading-[1.55] text-ink-soft">
            Choose light or dark. (System theme is coming later.)
          </div>
        </div>
        <div className="shrink-0">
          <SingleSelect
            ariaLabel="Theme"
            value={theme}
            onValueChange={(t) => setTheme(t as 'light' | 'dark')}
            options={[
              {
                value: 'light',
                label: 'Light',
                icon: <SunLight width={13} height={13} aria-hidden />
              },
              {
                value: 'dark',
                label: 'Dark',
                icon: <HalfMoon width={13} height={13} aria-hidden />
              }
            ]}
          />
        </div>
      </div>
    </>
  )
}

function ModelsSection(): JSX.Element {
  const { settings, update } = useSettings()
  return (
    <>
      <h2 className="mb-2.5 font-read text-[26px] font-semibold leading-[1.15]">Models &amp; generation</h2>
      <p className="mb-10 text-[13.5px] leading-[1.5] text-ink-soft">
        Defaults used when starting a new plan or asking the AI to revise.
      </p>
      <div className="flex items-start gap-7 border-b border-line py-6 last:border-b-0">
        <div className="min-w-0 flex-1">
          <div className="text-[14.5px] font-medium text-ink">Backend</div>
          <div className="mt-1.5 text-[12.5px] leading-[1.55] text-ink-soft">
            Where plans are generated. "Claude CLI" uses your local <code>claude</code>; "Anthropic API" uses your API key (set it in Developer).
          </div>
        </div>
        <div className="shrink-0">
          <SingleSelect
            ariaLabel="Backend"
            value={settings.defaultBackendId}
            onValueChange={(v) => update({ defaultBackendId: v })}
            options={BACKENDS.map((b) => ({ value: b.id, label: b.label }))}
          />
        </div>
      </div>
      <div className="flex items-start gap-7 border-b border-line py-6 last:border-b-0">
        <div className="min-w-0 flex-1">
          <div className="text-[14.5px] font-medium text-ink">Default model</div>
          <div className="mt-1.5 text-[12.5px] leading-[1.55] text-ink-soft">
            The planning model selected by default in the composer.
          </div>
        </div>
        <div className="shrink-0">
          <SingleSelect
            ariaLabel="Default model"
            value={settings.defaultModel}
            onValueChange={(v) => update({ defaultModel: v })}
            options={MODELS.map((m) => ({ value: m.id, label: m.label }))}
          />
        </div>
      </div>
      <div className="flex items-start gap-7 border-b border-line py-6 last:border-b-0">
        <div className="min-w-0 flex-1">
          <div className="text-[14.5px] font-medium text-ink">Default thinking effort</div>
          <div className="mt-1.5 text-[12.5px] leading-[1.55] text-ink-soft">
            Higher effort is slower but more thorough.
          </div>
        </div>
        <div className="shrink-0">
          <SingleSelect
            ariaLabel="Default effort"
            value={settings.defaultEffort}
            onValueChange={(e) => update({ defaultEffort: e as Effort })}
            options={EFFORTS.map((e) => ({ value: e, label: e }))}
          />
        </div>
      </div>
    </>
  )
}

function ContextSection(): JSX.Element {
  const { settings, update } = useSettings()
  const dirs = settings.defaultContextDirs

  const addDir = async (): Promise<void> => {
    const dir = await window.planfold.pickDirectory()
    if (dir && !dirs.includes(dir)) update({ defaultContextDirs: [...dirs, dir] })
  }
  const removeDir = (dir: string): void =>
    update({ defaultContextDirs: dirs.filter((d) => d !== dir) })

  return (
    <>
      <h2 className="mb-2.5 font-read text-[26px] font-semibold leading-[1.15]">Default context</h2>
      <p className="mb-10 text-[13.5px] leading-[1.5] text-ink-soft">
        Folders attached to every new plan by default.
      </p>
      <div className="flex items-stretch gap-7 border-b border-line py-6 last:border-b-0">
        <div className="min-w-0 flex-1">
          {dirs.length === 0 ? (
            <div className="mt-1.5 text-[12.5px] leading-[1.55] text-ink-soft">
              No default context folders. The vault is always included when this is empty.
            </div>
          ) : (
            dirs.map((d) => (
              <div
                key={d}
                className="flex items-center gap-2 py-2 font-mono text-[11.5px] text-ink-soft"
              >
                <span className="min-w-0 flex-1 truncate">{d}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${d}`}
                  onClick={() => removeDir(d)}
                >
                  ×
                </Button>
              </div>
            ))
          )}
        </div>
        <div className="shrink-0">
          <Button variant="ghost" size="sm" onClick={addDir}>
            Add folder…
          </Button>
        </div>
      </div>
    </>
  )
}

function ApiKeyRow({
  keyId,
  label,
  placeholder,
  usedBy
}: {
  keyId: string
  label: string
  placeholder: string
  usedBy: string
}): JSX.Element {
  const [hasKey, setHasKey] = useState(false)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    window.planfold.hasApiKey(keyId).then(setHasKey)
  }, [keyId])

  const save = async (): Promise<void> => {
    const value = draft.trim()
    if (!value) return
    setBusy(true)
    setError(null)
    try {
      await window.planfold.setApiKey(keyId, value)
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
    await window.planfold.deleteApiKey(keyId)
    setHasKey(false)
    setBusy(false)
  }

  return (
    <div className="flex items-start gap-7 border-b border-line py-6 last:border-b-0">
      <div className="min-w-0 flex-1">
        <div className="text-[14.5px] font-medium text-ink">{label}</div>
        <div className="mt-1.5 text-[12.5px] leading-[1.55] text-ink-soft">
          Used by the "{usedBy}" backend. Stored encrypted by your OS; it is never saved in app
          settings or sent back to this window.
          {hasKey && <strong> A key is configured.</strong>}
          {error && (
            <span role="alert"> {error}</span>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <input
          type="password"
          aria-label={label}
          placeholder={hasKey ? 'Replace stored key…' : placeholder}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="rounded-[9px] border border-line bg-code px-[11px] py-2 font-mono text-[12.5px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Save ${label}`}
          onClick={save}
          disabled={busy || !draft.trim()}
        >
          Save
        </Button>
        {hasKey && (
          <Button variant="ghost" size="sm" aria-label={`Remove ${label}`} onClick={remove} disabled={busy}>
            Remove
          </Button>
        )}
      </div>
    </div>
  )
}

function DeveloperSection(): JSX.Element {
  return (
    <>
      <h2 className="mb-2.5 font-read text-[26px] font-semibold leading-[1.15]">Developer</h2>
      <p className="mb-10 text-[13.5px] leading-[1.5] text-ink-soft">Advanced agent configuration.</p>
      <ApiKeyRow keyId="anthropic" label="Anthropic API key" placeholder="sk-ant-…" usedBy="Anthropic API" />
      <ApiKeyRow keyId="openai" label="OpenAI API key" placeholder="sk-…" usedBy="Codex API" />
    </>
  )
}

const STUB_COPY: Record<string, { title: string; planned: string[] }> = {
  integrations: {
    title: 'Integrations',
    planned: ['ADO / Confluence / Jira', 'Knowledge bases', 'External source attach']
  },
  account: {
    title: 'Account',
    planned: ['Sign-in & profile', 'Sync preferences', 'Entitlements']
  },
  experimentals: {
    title: 'Experimentals',
    planned: ['Early-access features', 'Telemetry opt-in', 'Reset experiment flags']
  }
}

function StubSection({ id }: { id: SectionId }): JSX.Element {
  const copy = STUB_COPY[id]
  return (
    <>
      <h2 className="mb-2.5 font-read text-[26px] font-semibold leading-[1.15]">{copy.title}</h2>
      <p className="mb-10 text-[13.5px] leading-[1.5] text-ink-soft">Not built yet.</p>
      <div className="rounded-2xl border border-dashed border-line bg-subtle p-8 text-[13px] text-ink-soft">
        <h3 className="mb-2 font-ui text-sm text-ink">Coming soon</h3>
        <p>This section is planned but not part of this release.</p>
        <ul className="mt-4 list-disc pl-[18px] leading-[1.7]">
          {copy.planned.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </div>
    </>
  )
}
