import { runAgent, type RunnerDeps } from './runner'
import type { AgentBackend, AgentHandle } from './backend'
import type { AgentEvent, GenerateRequest, BackendStatus } from '../../shared/agent'
import { isCliInstalled } from './cli-detect'

export interface ClaudeCliDeps extends RunnerDeps {
  isInstalled?: (bin: string) => boolean
}

/**
 * The default backend: spawns the `claude` CLI with --output-format stream-json
 * and normalizes its output through mapClaudeEvent → AgentEvent.
 *
 * This is a thin wrapper around the existing runAgent() function.
 * The deps injection stays here as a test-seam concern; it does not
 * leak into the AgentBackend interface.
 */
export class ClaudeCliBackend implements AgentBackend {
  readonly id = 'claude-cli'
  readonly label = 'Claude CLI'

  constructor(private readonly deps: ClaudeCliDeps = {}) {}

  start(req: GenerateRequest, onEvent: (event: AgentEvent) => void): AgentHandle {
    return runAgent(req, onEvent, this.deps)
  }

  status(): BackendStatus {
    const installed = this.deps.isInstalled?.('claude') ?? isCliInstalled('claude')
    return {
      id: this.id,
      ready: installed,
      detail: installed ? 'Installed' : '`claude` not found on PATH'
    }
  }
}
