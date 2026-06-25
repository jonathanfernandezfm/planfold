import type { ActivityKind, AgentEvent } from '../../shared/agent'

const KIND: Record<string, ActivityKind> = {
  Read: 'read',
  Grep: 'grep',
  Glob: 'glob',
  Bash: 'bash',
  Edit: 'edit'
}

export function activityKind(tool: string): ActivityKind {
  return KIND[tool] ?? 'tool'
}

export function describeTool(tool: string, input: Record<string, unknown>): string {
  switch (tool) {
    case 'Read':
    case 'Edit':
      return String(input.file_path ?? '')
    case 'Grep':
    case 'Glob':
      return String(input.pattern ?? '')
    case 'Bash':
      return String(input.command ?? '')
    default:
      return ''
  }
}

interface ContentBlock {
  type: string
  name?: string
  input?: Record<string, unknown>
}

export function mapClaudeEvent(line: unknown): AgentEvent[] {
  if (typeof line !== 'object' || line === null) return []
  const obj = line as Record<string, any>

  if (obj.type === 'stream_event' && obj.event?.type === 'content_block_delta') {
    const delta = obj.event.delta
    if (delta?.type === 'text_delta' && typeof delta.text === 'string') {
      return [{ type: 'text', text: delta.text }]
    }
    if (delta?.type === 'thinking_delta' && typeof delta.thinking === 'string') {
      return [{ type: 'thinking', text: delta.thinking }]
    }
    return []
  }

  if (obj.type === 'assistant') {
    const content: ContentBlock[] = obj.message?.content ?? []
    const events: AgentEvent[] = []
    for (const block of content) {
      if (block.type === 'tool_use' && typeof block.name === 'string') {
        events.push({
          type: 'activity',
          activity: {
            tool: block.name,
            kind: activityKind(block.name),
            detail: describeTool(block.name, block.input ?? {})
          }
        })
      }
    }
    return events
  }

  return []
}
