import type { Effort, BackendStatus } from '@shared/agent'

export type ProviderId = 'claude' | 'codex' | 'opencode'
export type TransportKind = 'cli' | 'api'

export interface ProviderModel {
  id: string
  label: string
}
export interface TransportDef {
  kind: TransportKind
  /** The AgentBackend id this transport dispatches to. */
  backendId: string
  label: string
}
export interface ProviderDef {
  id: ProviderId
  label: string
  models: ProviderModel[]
  /** Resolution tries these in order — declare CLI before API. */
  transports: TransportDef[]
}

export const PROVIDERS: ProviderDef[] = [
  {
    id: 'claude',
    label: 'Claude',
    models: [
      { id: 'claude-opus-4-8', label: 'Opus 4.8' },
      { id: 'claude-sonnet-4-6', label: 'Sonnet 4.6' },
      { id: 'claude-haiku-4-5-20251001', label: 'Haiku 4.5' }
    ],
    transports: [
      { kind: 'cli', backendId: 'claude-cli', label: 'Claude CLI' },
      { kind: 'api', backendId: 'anthropic-api', label: 'Anthropic API' }
    ]
  },
  {
    id: 'codex',
    label: 'Codex',
    models: [
      { id: 'gpt-5.5', label: 'GPT-5.5' },
      { id: 'gpt-5.4', label: 'GPT-5.4' },
      { id: 'gpt-5.4-mini', label: 'GPT-5.4 Mini' },
    ],
    transports: [
      { kind: 'cli', backendId: 'codex-cli', label: 'Codex CLI' },
      { kind: 'api', backendId: 'codex-api', label: 'Codex API' }
    ]
  },
  {
    id: 'opencode',
    label: 'OpenCode',
    models: [{ id: 'opencode', label: 'OpenCode' }],
    transports: [{ kind: 'cli', backendId: 'opencode-cli', label: 'OpenCode CLI' }]
  }
]

/** Per-provider, per-transport user enable map. Persisted in Settings. */
export type TransportEnable = Record<ProviderId, Record<TransportKind, boolean>>
export type StatusMap = Record<string, BackendStatus>

export const MODELS = PROVIDERS.flatMap((p) =>
  p.models.map((m) => ({ id: m.id, label: m.label, provider: p.id }))
)
export const DEFAULT_MODEL = 'claude-opus-4-8'

/**
 * True if `id` is present in the static model list.
 * Used as a guard: if a saved defaultModel is no longer in the list,
 * callers fall back to DEFAULT_MODEL.
 */
export function modelExists(id: string): boolean {
  return MODELS.some((m) => m.id === id)
}
export const DEFAULT_EFFORT: Effort = 'medium'
export const EFFORTS: Effort[] = ['low', 'medium', 'high', 'xhigh', 'max']

export function providerOf(id: ProviderId): ProviderDef {
  return PROVIDERS.find((p) => p.id === id)!
}
export function providerOfModel(modelId: string): ProviderDef | undefined {
  return PROVIDERS.find((p) => p.models.some((m) => m.id === modelId))
}
export function modelLabel(id: string): string {
  return MODELS.find((m) => m.id === id)?.label ?? id
}

/**
 * True if the provider has at least one user-enabled AND system-ready transport
 * (drives the green/red state of the provider card and the picker hint).
 */
export function providerReady(
  provider: ProviderId,
  enabled: TransportEnable,
  statuses: StatusMap
): boolean {
  return providerOf(provider).transports.some(
    (t) => enabled[provider]?.[t.kind] && statuses[t.backendId]?.ready
  )
}

/**
 * Resolve the backend id to run for a model. Among the provider's user-enabled
 * transports, picks the first that is system-ready (CLI before API, because CLI
 * is declared first). If none is ready, falls back to the first enabled
 * transport (so a not-yet-configured provider still dispatches and surfaces its
 * own native error, e.g. "No API key configured"). Always returns a
 * provider-appropriate backend id.
 */
export function pickBackendId(modelId: string, enabled: TransportEnable, statuses: StatusMap): string {
  const p = providerOfModel(modelId) ?? PROVIDERS[0]
  const e = enabled[p.id] ?? { cli: true, api: true }
  const ready = p.transports.find((t) => e[t.kind] && statuses[t.backendId]?.ready)
  if (ready) return ready.backendId
  const anyEnabled = p.transports.find((t) => e[t.kind])
  return (anyEnabled ?? p.transports[0]).backendId
}
