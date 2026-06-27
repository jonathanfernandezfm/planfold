import Anthropic from '@anthropic-ai/sdk'
import type { AgentBackend, AgentHandle } from './backend'
import type { AgentEvent, GenerateRequest, DiscoveredModel } from '../../shared/agent'
import { CREATE_CONTRACT, REVISE_CONTRACT, EDIT_CONTRACT, buildPrompt } from './runner'
import { mapClaudeEvent, activityKind, describeTool } from './map'
import { ANTHROPIC_TOOLS, executeTool } from './anthropic-tools'
import { getSecret, getSecretStatus, ANTHROPIC_KEY_ID, type SecretStatus } from '../secrets'
import type { BackendStatus } from '../../shared/agent'

const MAX_ITERATIONS = 20
const MAX_TOKENS = 16_000

export interface AnthropicDiscoveryDeps {
  /** Override key lookup (tests). Default: getSecret(ANTHROPIC_KEY_ID). */
  getKey?: () => Promise<string | null>
  /**
   * Override the model list call (tests). When provided, called instead of
   * constructing a real Anthropic client. Must return an async iterable of
   * `{ id: string; display_name: string }`.
   */
  listModels?: () => AsyncIterable<{ id: string; display_name: string }>
}

/**
 * Discover Anthropic models by calling the live API.
 * Reads the stored key; returns [] if no key is configured, the network call
 * fails, or the API returns an error. Never throws.
 */
export async function discoverAnthropicModels(
  deps: AnthropicDiscoveryDeps = {}
): Promise<DiscoveredModel[]> {
  try {
    const getKey = deps.getKey ?? (() => getSecret(ANTHROPIC_KEY_ID))
    const key = await getKey()
    if (!key && !deps.listModels) return []
    let iterable: AsyncIterable<{ id: string; display_name: string }>
    if (deps.listModels) {
      iterable = deps.listModels()
    } else {
      const client = new Anthropic({ apiKey: key as string })
      iterable = client.models.list()
    }
    const models: DiscoveredModel[] = []
    for await (const m of iterable) {
      models.push({ id: m.id, label: m.display_name || m.id })
    }
    return models
  } catch {
    return []
  }
}

/** One streaming turn — async-iterable of raw API events + the assembled final message. */
export interface AnthropicTurn {
  [Symbol.asyncIterator](): AsyncIterator<unknown>
  finalMessage(): Promise<{
    content: { type: string; id?: string; name?: string; input?: unknown }[]
    stop_reason: string | null
  }>
}

export interface AnthropicTransport {
  stream(params: unknown, signal: AbortSignal): AnthropicTurn
}

export interface AnthropicBackendDeps {
  /** Override the transport (tests). Default: the real Anthropic SDK using the keychain key. */
  transport?: AnthropicTransport
  /** Override key lookup (tests). Default: getSecret(ANTHROPIC_KEY_ID). */
  getKey?: () => Promise<string | null>
  /** Override key presence check for status() (tests). Default: hasSecret(ANTHROPIC_KEY_ID). */
  hasKey?: () => Promise<boolean>
  /** Override status lookup (tests). Default: getSecretStatus(ANTHROPIC_KEY_ID). */
  statusKind?: () => Promise<SecretStatus>
}

function realTransport(apiKey: string): AnthropicTransport {
  const client = new Anthropic({ apiKey })
  return {
    stream: (params, signal) => client.messages.stream(params as never, { signal }) as unknown as AnthropicTurn
  }
}

export class AnthropicApiBackend implements AgentBackend {
  readonly id = 'anthropic-api'
  readonly label = 'Anthropic API'

  constructor(private readonly deps: AnthropicBackendDeps = {}) {}

  start(req: GenerateRequest, onEvent: (event: AgentEvent) => void): AgentHandle {
    const controller = new AbortController()
    let cancelled = false
    let settled = false
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined
    const settle = (e: AgentEvent): void => {
      if (cancelled || settled) return
      if (timeoutHandle) clearTimeout(timeoutHandle)
      settled = true
      onEvent(e)
    }

    const dirs = (req.contextDirs ?? []).length ? req.contextDirs! : [process.cwd()]
    const contract =
      req.mode === 'edit' ? EDIT_CONTRACT : req.mode === 'revise' ? REVISE_CONTRACT : CREATE_CONTRACT

    const run = async (): Promise<void> => {
      const getKey = this.deps.getKey ?? (() => getSecret(ANTHROPIC_KEY_ID))
      const key = await getKey()
      if (!key && !this.deps.transport) {
        settle({ type: 'error', message: 'No Anthropic API key configured. Add one in Settings.' })
        return
      }
      const transport = this.deps.transport ?? realTransport(key as string)

      // Anthropic.MessageParam[]: start with the user prompt.
      const messages: { role: 'user' | 'assistant'; content: unknown }[] = [
        { role: 'user', content: buildPrompt(req) }
      ]

      for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
        if (cancelled) return
        const turn = transport.stream(
          { model: req.model ?? 'claude-opus-4-8', max_tokens: MAX_TOKENS, system: contract, tools: ANTHROPIC_TOOLS, messages },
          controller.signal
        )

        // Stream text/thinking deltas via the existing mapper (spike §4c Option A).
        for await (const rawEvent of turn) {
          if (cancelled) return
          for (const e of mapClaudeEvent({ type: 'stream_event', event: rawEvent })) onEvent(e)
        }
        if (cancelled) return

        const final = await turn.finalMessage()
        messages.push({ role: 'assistant', content: final.content })
        const toolUses = final.content.filter((b) => b.type === 'tool_use')

        if (final.stop_reason !== 'tool_use' || toolUses.length === 0) {
          settle({ type: 'done', ok: true })
          return
        }

        // Emit one activity per tool call, execute it, collect tool_result blocks.
        const results: { type: 'tool_result'; tool_use_id: string; content: string }[] = []
        for (const tu of toolUses) {
          const name = String(tu.name ?? '')
          const input = (tu.input ?? {}) as Record<string, unknown>
          onEvent({
            type: 'activity',
            activity: { tool: name, kind: activityKind(name), detail: describeTool(name, input) }
          })
          const content = await executeTool(dirs, name, input)
          results.push({ type: 'tool_result', tool_use_id: String(tu.id), content })
        }
        if (cancelled) return
        messages.push({ role: 'user', content: results })
      }
      // Hit the iteration cap without a natural end_turn.
      settle({ type: 'error', message: 'Agent exceeded the maximum tool iterations without finishing.' })
    }

    run().catch((err) => {
      if (cancelled) return // aborts after cancel() are expected and silent
      settle({ type: 'error', message: err instanceof Error ? err.message : String(err) })
    })

    if (req.timeoutMs != null && Number.isFinite(req.timeoutMs) && req.timeoutMs > 0) {
      timeoutHandle = setTimeout(() => {
        if (settled) return
        settled = true
        cancelled = true // suppress the abort error in the catch handler
        controller.abort()
        onEvent({ type: 'error', message: `Plan generation timed out after ${req.timeoutMs}ms` })
      }, req.timeoutMs)
    }

    return {
      cancel: () => {
        if (timeoutHandle) clearTimeout(timeoutHandle)
        cancelled = true
        controller.abort()
      }
    }
  }

  async status(): Promise<BackendStatus> {
    const kind = this.deps.statusKind ? await this.deps.statusKind() : await getSecretStatus(ANTHROPIC_KEY_ID)
    if (kind === 'ready') return { id: this.id, ready: true, detail: 'API key set' }
    if (kind === 'corrupt') return { id: this.id, ready: false, detail: 'Stored API key is unreadable — re-enter it in Settings → Developer' }
    return { id: this.id, ready: false, detail: 'No API key — add one in Settings → Developer' }
  }
}
