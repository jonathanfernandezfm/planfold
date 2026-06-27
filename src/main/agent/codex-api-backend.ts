import OpenAI from 'openai'
import type { AgentBackend, AgentHandle } from './backend'
import type { ActivityKind, AgentEvent, GenerateRequest, DiscoveredModel } from '../../shared/agent'
import { CREATE_CONTRACT, REVISE_CONTRACT, EDIT_CONTRACT, buildPrompt } from './runner'
import { OPENAI_TOOLS, executeTool } from './openai-tools'
import { getSecret, getSecretStatus, OPENAI_KEY_ID, type SecretStatus } from '../secrets'
import type { BackendStatus } from '../../shared/agent'

const MAX_ITERATIONS = 20
const CODEX_DEFAULT_MODEL = 'gpt-5.5'

export interface CodexDiscoveryDeps {
  /** Override key lookup (tests). Default: getSecret(OPENAI_KEY_ID). */
  getKey?: () => Promise<string | null>
  /**
   * Override the model list call (tests). When provided, called instead of
   * constructing a real OpenAI client. Must return an async iterable of
   * `{ id: string }`.
   */
  listModels?: () => AsyncIterable<{ id: string }>
}

/**
 * Discover OpenAI/Codex models by calling the live API.
 * Reads the stored key; returns [] if no key is configured, the network call
 * fails, or the API returns an error. Never throws.
 */
export async function discoverCodexModels(
  deps: CodexDiscoveryDeps = {}
): Promise<DiscoveredModel[]> {
  try {
    const getKey = deps.getKey ?? (() => getSecret(OPENAI_KEY_ID))
    const key = await getKey()
    if (!key && !deps.listModels) return []
    let iterable: AsyncIterable<{ id: string }>
    if (deps.listModels) {
      iterable = deps.listModels()
    } else {
      const client = new OpenAI({ apiKey: key as string })
      iterable = client.models.list()
    }
    const models: DiscoveredModel[] = []
    for await (const m of iterable) {
      models.push({ id: m.id, label: m.id })
    }
    return models
  } catch {
    return []
  }
}

function codexModel(model?: string): string {
  if (model && /^(gpt|o\d|codex)/i.test(model)) return model
  return CODEX_DEFAULT_MODEL
}

function clampEffort(effort?: string): 'low' | 'medium' | 'high' | undefined {
  if (effort === 'low' || effort === 'medium' || effort === 'high') return effort
  if (effort === 'xhigh' || effort === 'max') return 'high'
  return undefined
}

/** Map a Responses stream event to text/thinking AgentEvents (never throws). */
export function mapResponsesEvent(raw: unknown): AgentEvent[] {
  if (typeof raw !== 'object' || raw === null) return []
  const e = raw as Record<string, any>
  if (e.type === 'response.output_text.delta' && typeof e.delta === 'string') {
    return [{ type: 'text', text: e.delta }]
  }
  if (e.type === 'response.reasoning_summary_text.delta' && typeof e.delta === 'string') {
    return [{ type: 'thinking', text: e.delta }]
  }
  return []
}

interface ResponsesTurn {
  [Symbol.asyncIterator](): AsyncIterator<unknown>
  finalResponse(): Promise<{ output: Array<Record<string, any>> }>
}

export interface CodexTransport {
  stream(params: unknown, signal: AbortSignal): ResponsesTurn
}

export interface CodexBackendDeps {
  transport?: CodexTransport
  getKey?: () => Promise<string | null>
  hasKey?: () => Promise<boolean>
  /** Override status lookup (tests). Default: getSecretStatus(OPENAI_KEY_ID). */
  statusKind?: () => Promise<SecretStatus>
}

function realTransport(apiKey: string): CodexTransport {
  const client = new OpenAI({ apiKey })
  return {
    stream: (params, signal) =>
      client.responses.stream(params as never, { signal }) as unknown as ResponsesTurn
  }
}

const ACTIVITY_KIND: Record<string, ActivityKind> = { Read: 'read', Grep: 'grep', Glob: 'glob' }

export class CodexApiBackend implements AgentBackend {
  readonly id = 'codex-api'
  readonly label = 'Codex API'

  constructor(private readonly deps: CodexBackendDeps = {}) {}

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
      const getKey = this.deps.getKey ?? (() => getSecret(OPENAI_KEY_ID))
      const key = await getKey()
      if (!key && !this.deps.transport) {
        settle({ type: 'error', message: 'No OpenAI API key configured. Add one in Settings.' })
        return
      }
      const transport = this.deps.transport ?? realTransport(key as string)

      const input: Array<Record<string, unknown>> = [{ role: 'user', content: buildPrompt(req) }]
      const reasoning = clampEffort(req.effort)

      for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
        if (cancelled) return
        const turn = transport.stream(
          {
            model: codexModel(req.model),
            instructions: contract,
            input,
            tools: OPENAI_TOOLS,
            ...(reasoning ? { reasoning: { effort: reasoning } } : {})
          },
          controller.signal
        )

        for await (const rawEvent of turn) {
          if (cancelled) return
          for (const e of mapResponsesEvent(rawEvent)) onEvent(e)
        }
        if (cancelled) return

        const final = await turn.finalResponse()
        const output = final.output ?? []
        const calls = output.filter((o) => o.type === 'function_call')

        for (const item of output) input.push(item)

        if (calls.length === 0) {
          settle({ type: 'done', ok: true })
          return
        }

        for (const call of calls) {
          const name = String(call.name ?? '')
          let parsed: Record<string, unknown> = {}
          try {
            parsed = JSON.parse(String(call.arguments ?? '{}')) as Record<string, unknown>
          } catch {
            parsed = {}
          }
          onEvent({
            type: 'activity',
            activity: {
              tool: name,
              kind: ACTIVITY_KIND[name] ?? 'tool',
              detail: String(parsed.file_path ?? parsed.pattern ?? '')
            }
          })
          const result = await executeTool(dirs, name, parsed)
          input.push({ type: 'function_call_output', call_id: String(call.call_id ?? ''), output: result })
        }
        if (cancelled) return
      }
      settle({ type: 'error', message: 'Agent exceeded the maximum tool iterations without finishing.' })
    }

    run().catch((err) => {
      if (cancelled) return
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
    const kind = this.deps.statusKind ? await this.deps.statusKind() : await getSecretStatus(OPENAI_KEY_ID)
    if (kind === 'ready') return { id: this.id, ready: true, detail: 'API key set' }
    if (kind === 'corrupt') return { id: this.id, ready: false, detail: 'Stored API key is unreadable — re-enter it in Settings → Developer' }
    return { id: this.id, ready: false, detail: 'No API key — add one in Settings → Developer' }
  }
}
