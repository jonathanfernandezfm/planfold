import type { AgentBackend } from './backend'

const registry = new Map<string, AgentBackend>()

/** Register a backend implementation. A second registration with the same id replaces the first. */
export function registerBackend(b: AgentBackend): void {
  registry.set(b.id, b)
}

/** Look up a backend by id. Throws if no backend is registered under that id. */
export function getBackend(id: string): AgentBackend {
  const b = registry.get(id)
  if (!b) throw new Error(`Unknown agent backend: ${id}`)
  return b
}

/** List registered backends (id + label) — for diagnostics / future settings UI. */
export function listBackends(): { id: string; label: string }[] {
  return [...registry.values()].map((b) => ({ id: b.id, label: b.label }))
}

/** @internal — test helper only; clears all registrations. */
export function _resetRegistry(): void {
  registry.clear()
}

export const DEFAULT_BACKEND_ID = 'claude-cli'
