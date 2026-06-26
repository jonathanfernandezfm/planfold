export type ActivityKind = 'read' | 'grep' | 'glob' | 'bash' | 'edit' | 'skill' | 'tool'

export interface Activity {
  tool: string
  kind: ActivityKind
  detail: string
}

export type AgentEvent =
  | { type: 'text'; text: string }
  | { type: 'thinking'; text: string }
  | { type: 'activity'; activity: Activity }
  | { type: 'done'; ok: boolean }
  | { type: 'error'; message: string }

export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max'

export type GenerationMode = 'create' | 'revise'

export interface GenerateRequest {
  task: string
  mode?: GenerationMode
  currentPlan?: string
  model?: string
  effort?: Effort
  contextDirs?: string[]
  /** Which agent backend to run. Defaults to 'claude-cli' when omitted. */
  backendId?: string
}

export interface AgentEventMessage {
  runId: string
  event: AgentEvent
}
