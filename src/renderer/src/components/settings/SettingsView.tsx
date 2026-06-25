import { useEffect, useState } from 'react'
import type { JSX } from 'react'
import { ArrowLeft, Settings, SunLight, NavArrowDown, Cpu, Folder, Code, Puzzle, User, Flask } from 'iconoir-react'
import { useSettings } from '../../settings/useSettings'
import { useTheme } from '../../theme/useTheme'
import { MODELS, EFFORTS, modelLabel } from '../../models'
import { Button, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@ui'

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
    items: [{ id: 'general', label: 'General', icon: <Settings width={16} height={16} aria-hidden /> }]
  },
  {
    group: 'Preferences',
    items: [
      { id: 'appearance', label: 'Appearance', icon: <SunLight width={16} height={16} aria-hidden /> },
      { id: 'models', label: 'Models & generation', icon: <Cpu width={16} height={16} aria-hidden /> },
      { id: 'context', label: 'Default context', icon: <Folder width={16} height={16} aria-hidden /> }
    ]
  },
  {
    group: 'Advanced',
    items: [
      { id: 'developer', label: 'Developer', icon: <Code width={16} height={16} aria-hidden />, stub: true },
      { id: 'integrations', label: 'Integrations', icon: <Puzzle width={16} height={16} aria-hidden />, stub: true },
      { id: 'account', label: 'Account', icon: <User width={16} height={16} aria-hidden />, stub: true },
      { id: 'experimentals', label: 'Experimentals', icon: <Flask width={16} height={16} aria-hidden />, stub: true }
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
    <div className="settings-root">
      <header className="settings-header">
        <button type="button" className="settings-back" onClick={onBack} aria-label="Back to workspace">
          <ArrowLeft width={16} height={16} aria-hidden />
          Back
        </button>
        <span className="settings-title">Settings</span>
      </header>
      <div className="settings-body">
        <nav className="settings-nav" aria-label="Settings sections">
          {NAV.map((grp) => (
            <div key={grp.group} className="settings-nav-group">
              <div className="settings-nav-sec">{grp.group}</div>
              {grp.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={'settings-nav-item' + (section === item.id ? ' on' : '') + (item.stub ? ' disabled' : '')}
                  aria-current={section === item.id ? 'true' : undefined}
                  onClick={() => setSection(item.id)}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.stub && <span className="badge">Soon</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <main className="settings-content">
          <div className="settings-panel">
            {section === 'general' && <GeneralSection vaultDir={vaultDir} onChangeVault={onChangeVault} />}
            {section === 'appearance' && <AppearanceSection />}
            {section === 'models' && <ModelsSection />}
            {section === 'context' && <ContextSection />}
            {isStub(section) && <StubSection id={section} />}
          </div>
        </main>
      </div>
    </div>
  )
}

function isStub(id: SectionId): boolean {
  return id === 'developer' || id === 'integrations' || id === 'account' || id === 'experimentals'
}

function GeneralSection({ vaultDir, onChangeVault }: { vaultDir: string | null; onChangeVault: () => void }): JSX.Element {
  return (
    <>
      <h2 className="settings-panel-h">General</h2>
      <p className="settings-panel-sub">Where your plans live on disk.</p>
      <div className="setting-row">
        <div className="setting-row-info">
          <div className="setting-row-label">Vault folder</div>
          <div className="setting-row-desc">Plans are stored as .md files in this folder.</div>
          {vaultDir ? (
            <div className="settings-path" style={{ marginTop: 14 }}>{vaultDir}</div>
          ) : (
            <div className="setting-row-desc" style={{ marginTop: 14 }}>No vault selected.</div>
          )}
        </div>
        <div className="setting-row-control">
          <Button variant="ghost" size="sm" onClick={onChangeVault}>Change…</Button>
        </div>
      </div>
    </>
  )
}

function AppearanceSection(): JSX.Element {
  const { theme, setTheme } = useTheme()
  const opts: { id: 'light' | 'dark'; label: string }[] = [
    { id: 'light', label: 'Light' },
    { id: 'dark', label: 'Dark' }
  ]
  return (
    <>
      <h2 className="settings-panel-h">Appearance</h2>
      <p className="settings-panel-sub">How Planfold looks.</p>
      <div className="setting-row">
        <div className="setting-row-info">
          <div className="setting-row-label">Theme</div>
          <div className="setting-row-desc">Choose light or dark. (System theme is coming later.)</div>
        </div>
        <div className="setting-row-control">
          <div className="settings-seg" role="radiogroup" aria-label="Theme">
            {opts.map((o) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={theme === o.id}
                className={theme === o.id ? 'on' : ''}
                onClick={() => setTheme(o.id)}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}

function ModelsSection(): JSX.Element {
  const { settings, update } = useSettings()
  return (
    <>
      <h2 className="settings-panel-h">Models &amp; generation</h2>
      <p className="settings-panel-sub">Defaults used when starting a new plan or asking the AI to revise.</p>
      <div className="setting-row">
        <div className="setting-row-info">
          <div className="setting-row-label">Default model</div>
          <div className="setting-row-desc">The planning model selected by default in the composer.</div>
        </div>
        <div className="setting-row-control">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm">
                {modelLabel(settings.defaultModel)} <NavArrowDown className="ctl-caret" width={10} height={10} aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {MODELS.map((m) => (
                <DropdownMenuItem
                  key={m.id}
                  active={m.id === settings.defaultModel}
                  onSelect={() => update({ defaultModel: m.id })}
                >
                  {m.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <div className="setting-row">
        <div className="setting-row-info">
          <div className="setting-row-label">Default thinking effort</div>
          <div className="setting-row-desc">Higher effort is slower but more thorough.</div>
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
      <h2 className="settings-panel-h">Default context</h2>
      <p className="settings-panel-sub">Folders attached to every new plan by default.</p>
      <div className="setting-row" style={{ alignItems: 'stretch' }}>
        <div className="setting-row-info">
          {dirs.length === 0 ? (
            <div className="setting-row-desc">No default context folders. The vault is always included when this is empty.</div>
          ) : (
            dirs.map((d) => (
              <div key={d} className="settings-dir-row">
                <span className="settings-dir-path">{d}</span>
                <Button variant="ghost" size="icon" aria-label={`Remove ${d}`} onClick={() => removeDir(d)}>×</Button>
              </div>
            ))
          )}
        </div>
        <div className="setting-row-control">
          <Button variant="ghost" size="sm" onClick={addDir}>Add folder…</Button>
        </div>
      </div>
    </>
  )
}

const STUB_COPY: Record<string, { title: string; planned: string[] }> = {
  developer: {
    title: 'Developer',
    planned: ['Developer mode toggle', 'Branch & repository selection', 'Advanced agent configuration']
  },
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
      <h2 className="settings-panel-h">{copy.title}</h2>
      <p className="settings-panel-sub">Not built yet.</p>
      <div className="settings-stub">
        <h3>Coming soon</h3>
        <p>This section is planned but not part of this release.</p>
        <ul>
          {copy.planned.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </div>
    </>
  )
}
