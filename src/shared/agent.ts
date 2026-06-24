export type ActivityKind = 'read' | 'grep' | 'glob' | 'bash' | 'edit' | 'skill' | 'tool'

export interface Activity {
  tool: string
  kind: ActivityKind
  detail: string
}

export type AgentEvent =
  | { type: 'text'; text: string }
  | { type: 'activity'; activity: Activity }
  | { type: 'done'; ok: boolean }
  | { type: 'error'; message: string }

export interface GenerateRequest {
  task: string
  contextDir?: string
}

export interface AgentEventMessage {
  runId: string
  event: AgentEvent
}
