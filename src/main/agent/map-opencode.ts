import type { ActivityKind, AgentEvent } from '../../shared/agent'

const KIND: Record<string, ActivityKind> = {
  read: 'read',
  grep: 'grep',
  glob: 'glob',
  list: 'read',
  bash: 'bash',
  edit: 'edit',
  write: 'edit',
  apply_patch: 'edit',
  skill: 'skill'
}

function activityKind(tool: string): ActivityKind {
  return KIND[tool] ?? 'tool'
}

interface ToolState {
  title?: string
  input?: unknown
}

interface ToolPart {
  tool?: string
  state?: ToolState
}

function describeTool(part: ToolPart): string {
  const state = part.state
  if (!state) return part.tool ?? ''
  if (typeof state.title === 'string' && state.title.trim()) return state.title
  const input = state.input
  if (input && typeof input === 'object') {
    const obj = input as Record<string, unknown>
    for (const key of ['command', 'filePath', 'filepath', 'pattern', 'path', 'url', 'query', 'name']) {
      const v = obj[key]
      if (typeof v === 'string' && v) return v
    }
  }
  if (typeof input === 'string' && input) return input
  return part.tool ?? ''
}

interface ErrorPayload {
  name?: unknown
  message?: unknown
  data?: { message?: unknown }
}

function describeError(error: unknown): string {
  if (typeof error === 'string') return error
  if (error && typeof error === 'object') {
    const e = error as ErrorPayload
    if (typeof e.data?.message === 'string' && e.data.message.trim()) return e.data.message
    if (typeof e.message === 'string' && e.message.trim()) return e.message
    if (typeof e.name === 'string' && e.name.trim()) return e.name
  }
  return 'OpenCode run failed'
}

interface TextPart {
  text?: string
}

/**
 * Map one `opencode run --format json` NDJSON object to zero or more
 * `AgentEvent`s. Never throws — unknown shapes return `[]` (mirrors
 * `mapClaudeEvent`/`mapCodexEvent`). Emitted `type` values from the opencode
 * emitter are: text, reasoning, tool_use, step_start, step_finish, error.
 */
export function mapOpenCodeEvent(line: unknown): AgentEvent[] {
  if (typeof line !== 'object' || line === null) return []
  const obj = line as Record<string, unknown>
  const t = obj.type as string | undefined

  if (t === 'error') {
    return [{ type: 'error', message: describeError(obj.error) }]
  }

  if (t === 'text') {
    const part = (obj.part ?? {}) as TextPart
    if (typeof part.text === 'string' && part.text.length) {
      return [{ type: 'text', text: part.text }]
    }
    return []
  }

  if (t === 'reasoning') {
    const part = (obj.part ?? {}) as TextPart
    if (typeof part.text === 'string' && part.text.length) {
      return [{ type: 'thinking', text: part.text }]
    }
    return []
  }

  if (t === 'tool_use') {
    const part = (obj.part ?? {}) as ToolPart
    const tool = typeof part.tool === 'string' ? part.tool : 'tool'
    return [
      {
        type: 'activity',
        activity: { tool, kind: activityKind(tool), detail: describeTool(part) }
      }
    ]
  }

  return []
}
