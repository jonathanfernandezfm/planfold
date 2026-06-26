import type { Effort } from '@shared/agent'

export const MODELS = [
  { id: 'claude-opus-4-8', label: 'Opus 4.8' },
  { id: 'claude-sonnet-4-6', label: 'Sonnet 4.6' },
  { id: 'claude-haiku-4-5-20251001', label: 'Haiku 4.5' }
] as const

export const DEFAULT_MODEL = 'claude-opus-4-8'
export const DEFAULT_EFFORT: Effort = 'medium'
export const EFFORTS: Effort[] = ['low', 'medium', 'high', 'xhigh', 'max']

export const BACKENDS = [
  { id: 'claude-cli', label: 'Claude CLI' },
  { id: 'anthropic-api', label: 'Anthropic API' },
  { id: 'codex-api', label: 'Codex API' },
  { id: 'codex-cli', label: 'Codex CLI' }
] as const

export const DEFAULT_BACKEND_ID = 'claude-cli'

export function modelLabel(id: string): string {
  return MODELS.find((m) => m.id === id)?.label ?? id
}
