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
  Flask
} from 'iconoir-react'
import { useSettings } from '../../settings/useSettings'
import { useTheme } from '../../theme/useTheme'
import { MODELS, EFFORTS } from '../../models'
import type { Effort } from '@shared/agent'
import { Button, SingleSelect } from '@ui'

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
        icon: <Code width={16} height={16} aria-hidden />,
        stub: true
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
    <div className="settings-root">
      <header className="settings-header">
        <button
          type="button"
          className="settings-back"
          onClick={onBack}
          aria-label="Back to workspace"
        >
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
                  className={
                    'settings-nav-item' +
                    (section === item.id ? ' on' : '') +
                    (item.stub ? ' disabled' : '')
                  }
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
            {section === 'general' && (
              <GeneralSection vaultDir={vaultDir} onChangeVault={onChangeVault} />
            )}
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

function GeneralSection({
  vaultDir,
  onChangeVault
}: {
  vaultDir: string | null
  onChangeVault: () => void
}): JSX.Element {
  return (
    <>
      <h2 className="settings-panel-h">General</h2>
      <p className="settings-panel-sub">Where your plans live on disk.</p>
      <div className="setting-row">
        <div className="setting-row-info">
          <div className="setting-row-label">Vault folder</div>
          <div className="setting-row-desc">Plans are stored as .md files in this folder.</div>
          {vaultDir ? (
            <div className="settings-path" style={{ marginTop: 14 }}>
              {vaultDir}
            </div>
          ) : (
            <div className="setting-row-desc" style={{ marginTop: 14 }}>
              No vault selected.
            </div>
          )}
        </div>
        <div className="setting-row-control">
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
      <h2 className="settings-panel-h">Appearance</h2>
      <p className="settings-panel-sub">How Planfold looks.</p>
      <div className="setting-row">
        <div className="setting-row-info">
          <div className="setting-row-label">Theme</div>
          <div className="setting-row-desc">
            Choose light or dark. (System theme is coming later.)
          </div>
        </div>
        <div className="setting-row-control">
          <SingleSelect
            ariaLabel="Theme"
            value={theme}
            onValueChange={(t) => setTheme(t as 'light' | 'dark')}
            options={[
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' }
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
          <SingleSelect
            ariaLabel="Default model"
            value={settings.defaultModel}
            onValueChange={(v) => update({ defaultModel: v })}
            options={MODELS.map((m) => ({ value: m.id, label: m.label }))}
          />
        </div>
      </div>
      <div className="setting-row">
        <div className="setting-row-info">
          <div className="setting-row-label">Default thinking effort</div>
          <div className="setting-row-desc">Higher effort is slower but more thorough.</div>
        </div>
        <div className="setting-row-control">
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
      <h2 className="settings-panel-h">Default context</h2>
      <p className="settings-panel-sub">Folders attached to every new plan by default.</p>
      <div className="setting-row" style={{ alignItems: 'stretch' }}>
        <div className="setting-row-info">
          {dirs.length === 0 ? (
            <div className="setting-row-desc">
              No default context folders. The vault is always included when this is empty.
            </div>
          ) : (
            dirs.map((d) => (
              <div key={d} className="settings-dir-row">
                <span className="settings-dir-path">{d}</span>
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
        <div className="setting-row-control">
          <Button variant="ghost" size="sm" onClick={addDir}>
            Add folder…
          </Button>
        </div>
      </div>
    </>
  )
}

const STUB_COPY: Record<string, { title: string; planned: string[] }> = {
  developer: {
    title: 'Developer',
    planned: [
      'Developer mode toggle',
      'Branch & repository selection',
      'Advanced agent configuration'
    ]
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
