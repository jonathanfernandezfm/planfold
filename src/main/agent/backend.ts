import type { AgentEvent, GenerateRequest, BackendStatus } from '../../shared/agent'

/**
 * Lifecycle handle returned by AgentBackend.start().
 *
 * Invariants:
 * - cancel() must be idempotent.
 * - No events are emitted after cancel() is called.
 */
export interface AgentHandle {
  cancel(): void
}

/**
 * Backend abstraction: normalizes any agent source (CLI or API) to the
 * AgentEvent stream consumed by the renderer.
 *
 * Invariants every implementation must honour:
 * - Exactly one terminal event (done | error) is emitted per run.
 * - No events are emitted after cancel() is called.
 * - contextDirs access is bounded to the vault-validated set (Plan 042).
 * - No API keys are accepted in GenerateRequest; they are injected by the
 *   main-process backend implementation from OS keychain only.
 *
 * See docs/specs/2026-06-25-multi-backend-agent-design.md for the full design.
 */
export interface AgentBackend {
  /** Stable identifier, e.g. 'claude-cli' | 'anthropic-api' | 'codex-cli' */
  readonly id: string
  /** Human-readable label for Settings UI */
  readonly label: string
  /**
   * Start a generation run. Returns a handle immediately (non-blocking).
   * Events are pushed via onEvent; the caller owns the runId → handle map.
   */
  start(req: GenerateRequest, onEvent: (event: AgentEvent) => void): AgentHandle
  /**
   * Whether this backend is usable right now. Optional — backends/tests that
   * don't report readiness are treated as "unknown" by the status aggregator.
   */
  status?(): Promise<BackendStatus> | BackendStatus
}
