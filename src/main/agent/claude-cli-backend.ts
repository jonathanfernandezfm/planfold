import { runAgent, type RunnerDeps } from './runner'
import type { AgentBackend, AgentHandle } from './backend'
import type { AgentEvent, GenerateRequest } from '../../shared/agent'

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

  constructor(private readonly deps: RunnerDeps = {}) {}

  start(req: GenerateRequest, onEvent: (event: AgentEvent) => void): AgentHandle {
    return runAgent(req, onEvent, this.deps)
  }
}
