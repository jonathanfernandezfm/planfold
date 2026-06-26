import type { ActivityKind, AgentEvent } from '../../shared/agent'

const KIND: Record<string, ActivityKind> = {
  command_execution: 'bash',
  file_change: 'edit',
  mcp_tool_call: 'tool',
  web_search: 'tool'
}

function activityKind(itemType: string): ActivityKind {
  return KIND[itemType] ?? 'tool'
}

interface CodexItem {
  type?: string
  text?: string
  command?: string
  path?: string
  tool?: string
}

function describeItem(item: CodexItem): string {
  if (typeof item.command === 'string') return item.command
  if (typeof item.path === 'string') return item.path
  if (typeof item.tool === 'string') return item.tool
  return ''
}

export function mapCodexEvent(line: unknown): AgentEvent[] {
  if (typeof line !== 'object' || line === null) return []
  const obj = line as Record<string, unknown>
  const t = obj.type as string | undefined

  if (t === 'turn.failed' || t === 'error') {
    const message = typeof obj.message === 'string' ? obj.message : 'Codex run failed'
    return [{ type: 'error', message }]
  }

  if (t === 'item.started' || t === 'item.completed') {
    const item = (obj.item ?? {}) as CodexItem
    if (item.type === 'agent_message' && typeof item.text === 'string') {
      return t === 'item.completed' ? [{ type: 'text', text: item.text }] : []
    }
    if (item.type === 'reasoning' && typeof item.text === 'string') {
      return t === 'item.completed' ? [{ type: 'thinking', text: item.text }] : []
    }
    if (
      item.type === 'command_execution' ||
      item.type === 'file_change' ||
      item.type === 'mcp_tool_call' ||
      item.type === 'web_search'
    ) {
      if (t === 'item.started') {
        return [
          {
            type: 'activity',
            activity: { tool: item.type, kind: activityKind(item.type), detail: describeItem(item) }
          }
        ]
      }
    }
  }

  return []
}
