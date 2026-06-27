import { useEffect, useState } from 'react'
import type { JSX } from 'react'
import {
  ArrowLeft,
  Settings,
  SunLight,
  HalfMoon,
  Computer,
  Cpu,
  Folder,
  Code,
  Puzzle,
  User,
  Flask,
  Server,
  CheckCircle,
  WarningCircle,
  Refresh,
  Terminal,
  Key,
  StatsReport,
  GitBranch,
  InfoCircle
} from 'iconoir-react'
import { APP_VERSION } from '../../version'
import { useSettings, PROFILE_COLORS, type BackendRunConfig } from '../../settings/useSettings'
import { useTheme, type ThemePreference } from '../../theme/useTheme'
import { EFFORTS, PROVIDERS, providerReady, type ProviderId, type TransportKind } from '../../models'
import type { Effort } from '@shared/agent'
import type { BackendStatus } from '@shared/agent'
import { Button, SingleSelect, cn } from '@ui'
import { ModelSelect } from '../ModelSelect'
import { Avatar } from '../Avatar'
import { ProviderIcon } from '../icons/ProviderIcon'
import { useBackendStatus } from '../../status/useBackendStatus'
import { computePlanStats, orderedStatuses } from '../../settings/planStats'
import type { RepoRef } from '../../repos'
import type { CommandInfo, VaultEntry } from '@shared/ipc'
import type { DiscoveredModels } from '@shared/ipc'

export type SectionId =
  | 'general'
  | 'appearance'
  | 'providers'
  | 'models'
  | 'context'
  | 'repositories'
  | 'statistics'
  | 'developer'
  | 'integrations'
  | 'account'
  | 'experimentals'
  | 'about'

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
      { id: 'general', label: 'General', icon: <Settings width={16} height={16} aria-hidden /> },
      { id: 'account', label: 'Account', icon: <User width={16} height={16} aria-hidden /> },
      { id: 'about', label: 'About', icon: <InfoCircle width={16} height={16} aria-hidden /> }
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
        id: 'providers',
        label: 'Providers',
        icon: <Server width={16} height={16} aria-hidden />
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
      },
      {
        id: 'repositories',
        label: 'Repositories',
        icon: <GitBranch width={16} height={16} aria-hidden />
      },
      {
        id: 'statistics',
        label: 'Statistics',
        icon: <StatsReport width={16} height={16} aria-hidden />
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
  initialSection?: SectionId
}

export function SettingsView({ vaultDir, onChangeVault, onBack, initialSection }: SettingsViewProps): JSX.Element {
  const [section, setSection] = useState<SectionId>(initialSection ?? 'general')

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
          <div className="w-[700px] max-w-[700px] px-14 pt-12 pb-[120px]">
            {section === 'general' && (
              <GeneralSection vaultDir={vaultDir} onChangeVault={onChangeVault} />
            )}
            {section === 'appearance' && <AppearanceSection />}
            {section === 'providers' && <ProvidersSection />}
            {section === 'models' && <ModelsSection />}
            {section === 'context' && <ContextSection />}
            {section === 'repositories' && <RepositoriesSection />}
            {section === 'statistics' && <StatisticsSection />}
            {section === 'developer' && <DeveloperSection />}
            {section === 'account' && <AccountSection />}
            {section === 'about' && <AboutSection />}
            {isStub(section) && <StubSection id={section} />}
          </div>
        </main>
      </div>
    </div>
  )
}

function isStub(id: SectionId): boolean {
  return id === 'integrations' || id === 'experimentals'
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
  const { preference, setPreference } = useTheme()
  return (
    <>
      <h2 className="mb-2.5 font-read text-[26px] font-semibold leading-[1.15]">Appearance</h2>
      <p className="mb-10 text-[13.5px] leading-[1.5] text-ink-soft">How Planfold looks.</p>
      <div className="flex items-start gap-7 border-b border-line py-6 last:border-b-0">
        <div className="min-w-0 flex-1">
          <div className="text-[14.5px] font-medium text-ink">Theme</div>
          <div className="mt-1.5 text-[12.5px] leading-[1.55] text-ink-soft">
            Choose light, dark, or follow your OS setting.
          </div>
        </div>
        <div className="shrink-0">
          <SingleSelect
            ariaLabel="Theme"
            value={preference}
            onValueChange={(t) => setPreference(t as ThemePreference)}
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
              },
              {
                value: 'system',
                label: 'System',
                icon: <Computer width={13} height={13} aria-hidden />
              }
            ]}
          />
        </div>
      </div>
    </>
  )
}

function ProvidersSection(): JSX.Element {
  const { settings, update } = useSettings()
  const { statuses, loading, refresh } = useBackendStatus()

  useEffect(() => {
    void refresh()
  }, [refresh])

  const setTransport = (p: ProviderId, k: TransportKind, on: boolean): void => {
    const cur = settings.providers[p]
    update({ providers: { ...settings.providers, [p]: { ...cur, [k]: on } } })
  }

  return (
    <>
      <h2 className="mb-2.5 font-read text-[26px] font-semibold leading-[1.15]">Providers</h2>
      <p className="mb-8 text-[13.5px] leading-[1.5] text-ink-soft">
        AI providers used to generate plans. Enable a transport per provider; when several are
        ready, the CLI is preferred and the API is the fallback.
      </p>
      <div className="mb-6 flex justify-end">
        <Button variant="ghost" size="sm" onClick={() => void refresh()} disabled={loading}>
          <Refresh width={14} height={14} aria-hidden /> Refresh
        </Button>
      </div>
      {PROVIDERS.map((p) => {
        const ready = providerReady(p.id, settings.providers, statuses)
        return (
          <div
            key={p.id}
            className="mb-4 rounded-2xl border border-line bg-card p-4"
            aria-label={`${p.label} provider`}
          >
            <div className="flex items-center gap-2">
              <ProviderIcon provider={p.id} size={16} />
              <span className="font-ui text-[14px] font-medium text-ink">{p.label}</span>
              <span
                className={
                  'ml-auto inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ' +
                  (ready
                    ? 'border-line bg-subtle text-done'
                    : 'border-danger-border bg-danger-bg text-danger')
                }
              >
                {ready ? (
                  <CheckCircle width={12} height={12} aria-hidden />
                ) : (
                  <WarningCircle width={12} height={12} aria-hidden />
                )}
                {ready ? 'Ready' : 'Not configured'}
              </span>
            </div>
            {!ready && (
              <div className="mt-2 text-[12px] text-danger">
                No enabled transport is ready. Install the CLI, or add an API key in Developer.
              </div>
            )}
            <div className="mt-3 flex flex-col gap-2">
              {p.transports.map((t) => {
                const st: BackendStatus | undefined = statuses[t.backendId]
                const on = settings.providers[p.id]?.[t.kind] ?? true
                const ok = st?.ready ?? false
                return (
                  <div
                    key={t.backendId}
                    className="flex items-center gap-2 rounded-lg border border-line bg-subtle px-3 py-2"
                  >
                    <span className="text-ink-soft">
                      {t.kind === 'cli' ? (
                        <Terminal width={14} height={14} aria-hidden />
                      ) : (
                        <Key width={14} height={14} aria-hidden />
                      )}
                    </span>
                    <span className="font-ui text-[12.5px] text-ink">{t.label}</span>
                    <span
                      className={
                        'ml-1 text-[11.5px] ' + (ok ? 'text-done' : 'text-danger')
                      }
                    >
                      {st ? st.detail : loading ? 'Checking…' : 'Unknown'}
                    </span>
                    <button
                      type="button"
                      aria-pressed={on}
                      aria-label={`${on ? 'Disable' : 'Enable'} ${p.label} ${t.label}`}
                      onClick={() => setTransport(p.id, t.kind, !on)}
                      className={
                        'ml-auto rounded-md border px-2 py-0.5 text-[11px] ' +
                        (on
                          ? 'border-accent bg-accent-soft text-accent'
                          : 'border-line bg-transparent text-ink-soft')
                      }
                    >
                      {on ? 'On' : 'Off'}
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
    </>
  )
}

function ModelsSection(): JSX.Element {
  const { settings, update } = useSettings()
  const [openCodeModels, setOpenCodeModels] = useState<string[]>([])
  const [discoveredModels, setDiscoveredModels] = useState<DiscoveredModels | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshHint, setRefreshHint] = useState<string | null>(null)

  useEffect(() => {
    window.planfold.listOpenCodeModels().then(setOpenCodeModels).catch(() => {
      setOpenCodeModels([])
    })
  }, [])

  const handleRefreshModels = async (): Promise<void> => {
    setRefreshing(true)
    setRefreshHint(null)
    try {
      const result = await window.planfold.discoverModels()
      setDiscoveredModels(result)
      const newCount = result.claude.length + result.codex.length
      setRefreshHint(newCount > 0 ? `${newCount} model${newCount === 1 ? '' : 's'} found` : 'No new models found')
    } catch {
      setRefreshHint('Could not fetch models')
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <>
      <h2 className="mb-2.5 font-read text-[26px] font-semibold leading-[1.15]">Models &amp; generation</h2>
      <p className="mb-10 text-[13.5px] leading-[1.5] text-ink-soft">
        Defaults used when starting a new plan or asking the AI to revise.
      </p>
      <div className="flex items-start gap-7 border-b border-line py-6 last:border-b-0">
        <div className="min-w-0 flex-1">
          <div className="text-[14.5px] font-medium text-ink">Default model</div>
          <div className="mt-1.5 text-[12.5px] leading-[1.55] text-ink-soft">
            The planning model selected by default in the composer.
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void handleRefreshModels()}
            disabled={refreshing}
            aria-label="Refresh models"
          >
            <Refresh width={14} height={14} aria-hidden />
            {refreshing ? 'Refreshing…' : 'Refresh models'}
          </Button>
          {refreshHint && (
            <span className="text-[11.5px] text-ink-soft">{refreshHint}</span>
          )}
          <ModelSelect
            ariaLabel="Default model"
            value={settings.defaultModel}
            onValueChange={(v) => update({ defaultModel: v })}
            openCodeModels={openCodeModels}
            discoveredModels={discoveredModels ?? undefined}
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
      <CommandsRow />
      <CustomInstructionsRow />
    </>
  )
}

function CustomInstructionsRow(): JSX.Element {
  const { settings, update } = useSettings()
  return (
    <div className="border-b border-line py-6 last:border-b-0">
      <div className="text-[14.5px] font-medium text-ink">Custom instructions</div>
      <div className="mt-1.5 text-[12.5px] leading-[1.55] text-ink-soft">
        Standing guidance prepended to the prompt for each generation mode. E.g. house style,
        sections to always include, or tone preferences.
      </div>
      <div className="mt-4 flex flex-col gap-5">
        <div>
          <div className="mb-1 text-[12.5px] font-medium text-ink">Create instructions</div>
          <div className="mb-1.5 text-[11.5px] leading-[1.5] text-ink-soft">
            Added when drafting a new plan from scratch.
          </div>
          <textarea
            aria-label="Create instructions"
            rows={3}
            value={settings.createInstructions}
            onChange={(e) => update({ createInstructions: e.target.value })}
            className="w-full rounded-[9px] border border-line bg-code px-[11px] py-2 font-mono text-[12.5px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
        </div>
        <div>
          <div className="mb-1 text-[12.5px] font-medium text-ink">Revise instructions</div>
          <div className="mb-1.5 text-[11.5px] leading-[1.5] text-ink-soft">
            Added when regenerating an existing plan in full.
          </div>
          <textarea
            aria-label="Revise instructions"
            rows={3}
            value={settings.reviseInstructions}
            onChange={(e) => update({ reviseInstructions: e.target.value })}
            className="w-full rounded-[9px] border border-line bg-code px-[11px] py-2 font-mono text-[12.5px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
        </div>
        <div>
          <div className="mb-1 text-[12.5px] font-medium text-ink">Edit instructions</div>
          <div className="mb-1.5 text-[11.5px] leading-[1.5] text-ink-soft">
            Added when making a targeted edit to a section or selection.
          </div>
          <textarea
            aria-label="Edit instructions"
            rows={3}
            value={settings.editInstructions}
            onChange={(e) => update({ editInstructions: e.target.value })}
            className="w-full rounded-[9px] border border-line bg-code px-[11px] py-2 font-mono text-[12.5px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
        </div>
      </div>
    </div>
  )
}

/** Label for each agent origin. */
const AGENT_LABELS: Record<CommandInfo['agent'], string> = {
  claude: 'Claude',
  opencode: 'OpenCode',
  codex: 'Codex'
}

/** Token colors per agent — uses existing accent/rail tokens only. */
function AgentBadge({ agent }: { agent: CommandInfo['agent'] }): JSX.Element {
  return (
    <span className="shrink-0 rounded-md bg-rail px-1.5 py-0.5 font-ui text-[10px] uppercase tracking-wide text-ink-soft">
      {AGENT_LABELS[agent]}
    </span>
  )
}

function CommandsRow(): JSX.Element {
  const { settings, update } = useSettings()
  const commands = settings.defaultCommands
  const [draft, setDraft] = useState('')
  const [discovered, setDiscovered] = useState<CommandInfo[] | null>(null)

  useEffect(() => {
    window.planfold.listCommands().then(setDiscovered).catch(() => {
      setDiscovered([])
    })
  }, [])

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
                className="h-4 w-4 min-w-0 rounded-full border-0 bg-transparent p-0 text-accent hover:bg-hover"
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

      {/* Discovered commands — read-only list showing what was found on disk */}
      {discovered !== null && discovered.length > 0 && (
        <div className="mt-5">
          <div className="mb-2 text-[12px] font-medium text-ink-soft">Discovered on disk</div>
          <div className="flex flex-col gap-1">
            {discovered.map((cmd) => (
              <div
                key={`${cmd.agent}:${cmd.source}:${cmd.name}`}
                className="flex items-center gap-2 rounded-lg bg-rail px-3 py-1.5"
              >
                <span className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-ink">
                  {cmd.name}
                </span>
                {cmd.description && (
                  <span className="hidden flex-1 truncate font-ui text-[11.5px] text-ink-soft sm:block">
                    {cmd.description}
                  </span>
                )}
                <span className="shrink-0 rounded-md bg-paper px-1.5 py-0.5 font-ui text-[10px] uppercase tracking-wide text-ink-soft">
                  {cmd.source}
                </span>
                <AgentBadge agent={cmd.agent} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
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

function RepositoriesSection(): JSX.Element {
  const { settings, update } = useSettings()
  const repos = settings.repositories

  const addRepo = async (): Promise<void> => {
    const dir = await window.planfold.pickDirectory()
    if (!dir) return
    const alias = dir.split(/[\\/]/).filter(Boolean).pop() ?? dir
    let branch: string | null = null
    try {
      const branches = await window.planfold.listBranches(dir)
      branch = branches[0] ?? null
    } catch {
      branch = null
    }
    const repo: RepoRef = { id: crypto.randomUUID(), path: dir, alias, branch }
    update({ repositories: [...repos, repo] })
  }

  const removeRepo = (id: string): void =>
    update({ repositories: repos.filter((r) => r.id !== id) })

  const setBranch = (id: string, branch: string): void =>
    update({ repositories: repos.map((r) => (r.id === id ? { ...r, branch } : r)) })

  return (
    <>
      <h2 className="mb-2.5 font-read text-[26px] font-semibold leading-[1.15]">Repositories</h2>
      <p className="mb-10 text-[13.5px] leading-[1.5] text-ink-soft">
        Git repositories attached to new plans as context. Selecting a branch is recorded with
        generated plans.
      </p>
      <div className="flex flex-col gap-3 border-b border-line py-6 last:border-b-0">
        <div>
          <Button variant="ghost" size="sm" onClick={addRepo}>
            Add repository…
          </Button>
        </div>
        {repos.length === 0 ? (
          <div className="text-[12.5px] leading-[1.55] text-ink-soft">
            No repositories yet. Planfold reads each repository&apos;s working tree as-is; the
            selected branch is recorded for reference and is not checked out.
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {repos.map((r) => (
              <RepoCard
                key={r.id}
                repo={r}
                onRemove={() => removeRepo(r.id)}
                onBranch={(b) => setBranch(r.id, b)}
              />
            ))}
          </div>
        )}
      </div>
    </>
  )
}

function RepoCard({
  repo,
  onRemove,
  onBranch
}: {
  repo: RepoRef
  onRemove: () => void
  onBranch: (branch: string) => void
}): JSX.Element {
  const [branches, setBranches] = useState<string[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setBranches(null)
    setError(null)
    window.planfold
      .listBranches(repo.path)
      .then((b) => {
        if (!cancelled) setBranches(b)
      })
      .catch(() => {
        if (!cancelled) setError('Not a git repository')
      })
    return () => {
      cancelled = true
    }
  }, [repo.path])

  const value = repo.branch ?? branches?.[0] ?? ''

  return (
    <div className="rounded-2xl border border-line bg-card p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="font-ui text-[14px] font-medium text-ink">{repo.alias}</div>
          <div className="mt-1 break-all font-mono text-[11.5px] text-ink-soft">{repo.path}</div>
        </div>
        <Button variant="ghost" size="sm" aria-label={`Remove ${repo.alias}`} onClick={onRemove}>
          Remove
        </Button>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <span className="text-[12px] text-ink-soft">Branch</span>
        {error ? (
          <span className="text-[12px] text-danger">{error}</span>
        ) : branches === null ? (
          <span className="text-[12px] text-ink-soft">Checking…</span>
        ) : branches.length === 0 ? (
          <span className="text-[12px] text-ink-soft">No branches</span>
        ) : (
          <SingleSelect
            ariaLabel={`Branch for ${repo.alias}`}
            value={value}
            onValueChange={onBranch}
            options={branches.map((b) => ({ value: b, label: b }))}
            contentClassName="max-h-[280px] overflow-y-auto"
          />
        )}
      </div>
    </div>
  )
}

function StatisticsSection(): JSX.Element {
  const [entries, setEntries] = useState<VaultEntry[] | null>(null)

  useEffect(() => {
    window.planfold.listPlans().then(setEntries)
  }, [])

  if (entries === null) {
    return (
      <>
        <h2 className="mb-2.5 font-read text-[26px] font-semibold leading-[1.15]">Statistics</h2>
        <p className="mb-10 text-[13.5px] leading-[1.5] text-ink-soft">An overview of your vault.</p>
        <div className="text-[13px] text-ink-soft">Loading…</div>
      </>
    )
  }

  const stats = computePlanStats(entries)

  if (stats.total === 0) {
    return (
      <>
        <h2 className="mb-2.5 font-read text-[26px] font-semibold leading-[1.15]">Statistics</h2>
        <p className="mb-10 text-[13.5px] leading-[1.5] text-ink-soft">An overview of your vault.</p>
        <div className="text-[13px] text-ink-soft">No plans yet.</div>
      </>
    )
  }

  const statusRows = orderedStatuses(stats.byStatus)

  return (
    <>
      <h2 className="mb-2.5 font-read text-[26px] font-semibold leading-[1.15]">Statistics</h2>
      <p className="mb-10 text-[13.5px] leading-[1.5] text-ink-soft">An overview of your vault.</p>

      <div className="mb-8 flex gap-4">
        <div className="rounded-2xl border border-line bg-card p-4 flex-1">
          <div className="text-[11px] uppercase tracking-[0.08em] text-ink-soft mb-1">Total plans</div>
          <div className="font-read text-[28px] font-semibold leading-[1.1] text-ink">{stats.total}</div>
        </div>
        <div className="rounded-2xl border border-line bg-card p-4 flex-1">
          <div className="text-[11px] uppercase tracking-[0.08em] text-ink-soft mb-1">Folders</div>
          <div className="font-read text-[28px] font-semibold leading-[1.1] text-ink">{stats.folderCount}</div>
        </div>
      </div>

      <div className="mb-2 text-[11px] uppercase tracking-[0.08em] text-ink-soft">By status</div>
      <div className="rounded-2xl border border-line bg-card p-4 flex flex-col gap-3">
        {statusRows.map(([status, count]) => (
          <div key={status}>
            <div className="mb-1.5 flex items-center justify-between">
              <span
                className={cn(
                  'font-ui text-[13px] capitalize',
                  status === 'done' ? 'text-done' : 'text-ink'
                )}
              >
                {status.charAt(0).toUpperCase() + status.slice(1)}
              </span>
              <span className="font-mono text-[12px] text-ink-soft">{count}</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-accent-soft">
              <div
                className="h-full rounded-full bg-accent"
                style={{ width: `${(count / stats.total) * 100}%` }}
              />
            </div>
          </div>
        ))}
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

/** CLI backends surfaced in the Developer section's run configuration. */
const CLI_BACKENDS: { id: string; label: string }[] = [
  { id: 'claude-cli', label: 'Claude CLI' },
  { id: 'codex-cli', label: 'Codex CLI' }
]

function DeveloperSection(): JSX.Element {
  const { settings, update } = useSettings()
  const cfgOf = (id: string): BackendRunConfig => settings.backendConfig[id] ?? {}
  const setBackend = (id: string, patch: Partial<BackendRunConfig>): void => {
    update({
      backendConfig: {
        ...settings.backendConfig,
        [id]: { ...cfgOf(id), ...patch }
      }
    })
  }
  return (
    <>
      <h2 className="mb-2.5 font-read text-[26px] font-semibold leading-[1.15]">Developer</h2>
      <p className="mb-10 text-[13.5px] leading-[1.5] text-ink-soft">Advanced agent configuration.</p>
      <ApiKeyRow keyId="anthropic" label="Anthropic API key" placeholder="sk-ant-…" usedBy="Anthropic API" />
      <ApiKeyRow keyId="openai" label="OpenAI API key" placeholder="sk-…" usedBy="Codex API" />

      <h3 className="mb-2.5 mt-12 font-read text-[20px] font-semibold leading-[1.15]">CLI run configuration</h3>
      <p className="mb-6 text-[13.5px] leading-[1.5] text-ink-soft">
        Optional extra arguments and run timeouts for each local CLI backend.
      </p>
      {CLI_BACKENDS.map(({ id, label }) => {
        const cfg = cfgOf(id)
        return (
          <div key={id} className="border-b border-line py-6 last:border-b-0">
            <div className="mb-3 text-[14.5px] font-medium text-ink">{label}</div>
            <div className="flex flex-wrap items-start gap-7">
              <label className="flex min-w-[220px] flex-1 flex-col gap-1.5">
                <span className="text-[12.5px] text-ink-soft">Extra arguments</span>
                <input
                  type="text"
                  aria-label={`${label} extra arguments`}
                  placeholder="e.g. --verbose --no-cache"
                  value={cfg.extraArgs ?? ''}
                  onChange={(e) => setBackend(id, { extraArgs: e.target.value })}
                  className="rounded-[9px] border border-line bg-code px-[11px] py-2 font-mono text-[12.5px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent"
                />
              </label>
              <label className="flex w-[180px] shrink-0 flex-col gap-1.5">
                <span className="text-[12.5px] text-ink-soft">Timeout (seconds)</span>
                <input
                  type="number"
                  min="0"
                  aria-label={`${label} timeout seconds`}
                  placeholder="none"
                  value={cfg.timeoutSec ?? ''}
                  onChange={(e) =>
                    setBackend(id, {
                      timeoutSec: e.target.value === '' ? undefined : Number(e.target.value)
                    })
                  }
                  className="rounded-[9px] border border-line bg-code px-[11px] py-2 text-[12.5px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent"
                />
                <span className="text-[11.5px] leading-[1.45] text-ink-soft">
                  Optional. Kills the run after this many seconds.
                </span>
              </label>
            </div>
            <p className="mt-2.5 text-[11.5px] leading-[1.5] text-ink-soft">
              Arguments are validated to a flag charset; unsupported characters are dropped.
            </p>
          </div>
        )
      })}
    </>
  )
}

type SignInStep = 'email' | 'code' | 'signed-in'

function SignInCard({
  onSignedIn,
  onSignedOut
}: {
  onSignedIn: (email: string) => void
  onSignedOut: () => void
}): JSX.Element {
  const [step, setStep] = useState<SignInStep>('email')
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null)
  const [emailDraft, setEmailDraft] = useState('')
  const [codeDraft, setCodeDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  // On mount, check whether the user is already signed in
  useEffect(() => {
    window.planfold
      .authStatus()
      .then(({ signedIn, email }) => {
        if (signedIn && email) {
          setSignedInEmail(email)
          setStep('signed-in')
        }
      })
      .catch(() => {
        // ignore — treat as signed out
      })
      .finally(() => setLoading(false))
  }, [])

  const sendCode = async (): Promise<void> => {
    const email = emailDraft.trim()
    if (!email) return
    setBusy(true)
    setError(null)
    try {
      const { devCode } = await window.planfold.requestAuthCode(email)
      if (devCode) setCodeDraft(devCode) // prefill in dev
      setStep('code')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send code')
    } finally {
      setBusy(false)
    }
  }

  const verifyCode = async (): Promise<void> => {
    const email = emailDraft.trim()
    const code = codeDraft.trim()
    if (!email || !code) return
    setBusy(true)
    setError(null)
    try {
      const result = await window.planfold.verifyAuthCode(email, code)
      if (result.ok && result.email) {
        setSignedInEmail(result.email)
        setStep('signed-in')
        onSignedIn(result.email)
      } else {
        setError('Invalid code. Please try again.')
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Verification failed')
    } finally {
      setBusy(false)
    }
  }

  const logout = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      await window.planfold.authLogout()
      setSignedInEmail(null)
      setEmailDraft('')
      setCodeDraft('')
      setStep('email')
      onSignedOut()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign out failed')
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-line bg-card p-6">
        <div className="text-[13px] text-ink-soft">Loading…</div>
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-line bg-card p-6">
      {step === 'signed-in' && signedInEmail ? (
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] font-medium text-ink">Signed in</div>
            <div className="mt-0.5 truncate font-mono text-[12.5px] text-ink-soft">
              {signedInEmail}
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={logout} disabled={busy}>
            Sign out
          </Button>
        </div>
      ) : step === 'code' ? (
        <div className="flex flex-col gap-4">
          <div>
            <div className="text-[13.5px] font-medium text-ink">Enter the code</div>
            <div className="mt-1 text-[12.5px] leading-[1.55] text-ink-soft">
              We sent a 6-digit code to{' '}
              <span className="font-medium text-ink">{emailDraft}</span>.
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              aria-label="One-time code"
              placeholder="123456"
              maxLength={6}
              value={codeDraft}
              onChange={(e) => setCodeDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void verifyCode()
                }
              }}
              className="w-[140px] rounded-[9px] border border-line bg-code px-[11px] py-2 font-mono text-[13px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent"
            />
            <Button variant="ghost" size="sm" onClick={verifyCode} disabled={busy || !codeDraft.trim()}>
              Verify
            </Button>
            <button
              type="button"
              className="text-[12px] text-ink-soft underline-offset-2 hover:text-ink hover:underline bg-transparent border-none outline-none cursor-pointer focus-visible:ring-2 focus-visible:ring-accent rounded"
              onClick={() => {
                setStep('email')
                setError(null)
                setCodeDraft('')
              }}
            >
              Back
            </button>
          </div>
          {error && (
            <div role="alert" className="text-[12px] text-danger">
              {error}
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div>
            <div className="text-[13.5px] font-medium text-ink">Sign in to Planfold</div>
            <div className="mt-1 text-[12.5px] leading-[1.55] text-ink-soft">
              Enter your email. We'll send a one-time code.
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="email"
              aria-label="Email address"
              placeholder="you@example.com"
              value={emailDraft}
              onChange={(e) => setEmailDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void sendCode()
                }
              }}
              className="flex-1 rounded-[9px] border border-line bg-code px-[11px] py-2 font-ui text-[13px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent"
            />
            <Button variant="ghost" size="sm" onClick={sendCode} disabled={busy || !emailDraft.trim()}>
              Send code
            </Button>
          </div>
          {error && (
            <div role="alert" className="text-[12px] text-danger">
              {error}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function AccountSection(): JSX.Element {
  const { settings, update } = useSettings()
  const profile = settings.profile
  const setField = (field: 'name' | 'email' | 'color', value: string): void =>
    update({ profile: { ...profile, [field]: value } })

  const [avatarBusy, setAvatarBusy] = useState(false)

  const handleUploadPhoto = async (): Promise<void> => {
    setAvatarBusy(true)
    try {
      const url = await window.planfold.pickAvatar()
      if (url) update({ profile: { ...profile, avatar: url } })
    } finally {
      setAvatarBusy(false)
    }
  }

  const handleRemovePhoto = (): void => {
    const { avatar: _avatar, ...rest } = profile
    update({ profile: rest })
  }

  return (
    <>
      <h2 className="mb-2.5 font-read text-[26px] font-semibold leading-[1.15]">Account</h2>
      <p className="mb-10 text-[13.5px] leading-[1.5] text-ink-soft">
        Sign in to sync your plans across devices. Your local profile (name and avatar) is always
        stored on this device.
      </p>

      {/* Backend sign-in */}
      <div className="mb-8">
        <div className="mb-3 text-[14.5px] font-medium text-ink">Planfold account</div>
        <SignInCard
          onSignedIn={(_email) => {/* future: trigger a sync */}}
          onSignedOut={() => {/* future: clear cached data */}}
        />
      </div>

      {/* Local profile — avatar row (plan 189) */}
      <div className="flex items-center gap-5 border-b border-line py-6 last:border-b-0">
        <Avatar name={profile.name} color={profile.color} sizeClass="h-12 w-12 text-[15px]" image={profile.avatar} />
        <div className="min-w-0 flex-1">
          <div className="text-[14.5px] font-medium text-ink">Avatar</div>
          <div className="mt-1.5 text-[12.5px] leading-[1.55] text-ink-soft">
            Upload a photo or pick a color below.
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="ghost" size="sm" onClick={handleUploadPhoto} disabled={avatarBusy}>
            Upload photo…
          </Button>
          {profile.avatar && (
            <Button variant="ghost" size="sm" onClick={handleRemovePhoto} disabled={avatarBusy}>
              Remove
            </Button>
          )}
        </div>
      </div>

      <div className="flex items-start gap-7 border-b border-line py-6 last:border-b-0">
        <div className="min-w-0 flex-1">
          <label htmlFor="profile-name" className="text-[14.5px] font-medium text-ink">
            Name
          </label>
          <div className="mt-1.5 text-[12.5px] leading-[1.55] text-ink-soft">
            Shown as your avatar initials and in future shared plans.
          </div>
        </div>
        <input
          id="profile-name"
          type="text"
          aria-label="Profile name"
          value={profile.name}
          onChange={(e) => setField('name', e.target.value)}
          className="w-[240px] shrink-0 rounded-[9px] border border-line bg-code px-[11px] py-2 font-ui text-[13px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
      </div>

      <div className="flex items-start gap-7 border-b border-line py-6 last:border-b-0">
        <div className="min-w-0 flex-1">
          <label htmlFor="profile-email" className="text-[14.5px] font-medium text-ink">
            Local email
          </label>
          <div className="mt-1.5 text-[12.5px] leading-[1.55] text-ink-soft">
            Optional local label. Separate from the Planfold account above.
          </div>
        </div>
        <input
          id="profile-email"
          type="email"
          aria-label="Profile email"
          value={profile.email}
          onChange={(e) => setField('email', e.target.value)}
          className="w-[240px] shrink-0 rounded-[9px] border border-line bg-code px-[11px] py-2 font-ui text-[13px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
      </div>

      <div className="flex items-start gap-7 border-b border-line py-6 last:border-b-0">
        <div className="min-w-0 flex-1">
          <div className="text-[14.5px] font-medium text-ink">Avatar color</div>
          <div className="mt-1.5 text-[12.5px] leading-[1.55] text-ink-soft">
            Tints the avatar circle in Settings and the rail footer.
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2" role="radiogroup" aria-label="Avatar color">
          {PROFILE_COLORS.map((c) => {
            const selected = profile.color === c
            return (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={`Avatar color ${c}`}
                onClick={() => setField('color', c)}
                className={cn(
                  'h-7 w-7 rounded-full border border-line transition-shadow outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  selected && 'ring-2 ring-accent ring-offset-2 ring-offset-paper'
                )}
                style={{ backgroundColor: c }}
              />
            )
          })}
        </div>
      </div>
    </>
  )
}

function AboutSection(): JSX.Element {
  return (
    <>
      <h2 className="mb-2.5 font-read text-[26px] font-semibold leading-[1.15]">About</h2>
      <p className="mb-10 text-[13.5px] leading-[1.5] text-ink-soft">
        App details and version information.
      </p>
      <div className="flex items-start gap-7 border-b border-line py-6 last:border-b-0">
        <div className="min-w-0 flex-1">
          <div className="text-[14.5px] font-medium text-ink">Planfold</div>
          <div className="mt-1.5 text-[12.5px] leading-[1.55] text-ink-soft">
            A planner for developers — beautiful, shapeable AI plans.
          </div>
        </div>
        <div className="shrink-0 text-[13px] font-medium text-ink-soft">
          v{APP_VERSION}
        </div>
      </div>
    </>
  )
}

const STUB_COPY: Record<string, { title: string; planned: string[] }> = {
  integrations: {
    title: 'Integrations',
    planned: ['ADO / Confluence / Jira', 'Knowledge bases', 'External source attach']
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
