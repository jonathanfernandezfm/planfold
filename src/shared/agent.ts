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

export type GenerationMode = 'create' | 'revise' | 'edit'

export interface GenerateRequest {
  task: string
  mode?: GenerationMode
  currentPlan?: string
  /** For mode 'edit': what the user is focused on. Absent ⇒ whole-document edit. */
  editScope?: 'document' | 'section' | 'selection'
  /** For mode 'edit' with a section/selection scope: the focused excerpt, verbatim. */
  focus?: string
  model?: string
  effort?: Effort
  contextDirs?: string[]
  /** Which agent backend to run. Defaults to 'claude-cli' when omitted. */
  backendId?: string
  /**
   * For mode 'create': slash commands / skills to prepend to the prompt
   * (e.g. ['/writing-plans']). One per line, ahead of the task. Ignored for
   * revise/edit.
   */
  commands?: string[]
  /**
   * Standing user instructions prepended to the prompt for ALL modes
   * (create/revise/edit). House style, conventions, etc. Optional.
   */
  customInstructions?: string
  /**
   * Extra CLI arguments appended after the built-in args for CLI backends.
   * Each arg is validated to a strict flag charset (`/^[\w./:=-]+$/`) and any
   * that fail are DROPPED (logged, never passed to the shell) because the CLIs
   * spawn with `shell: true`. Ignored by API backends. Optional.
   */
  extraArgs?: string[]
  /** Kill the CLI run after this many milliseconds. Absent ⇒ no timeout. Optional. */
  timeoutMs?: number
}

export interface AgentEventMessage {
  runId: string
  event: AgentEvent
}

/** A single model entry returned by live discovery (id + human-readable label). */
export interface DiscoveredModel {
  id: string
  label: string
}

/**
 * Result of `discoverModels` IPC call — one list per API provider.
 * Empty arrays mean no key is configured, the network call failed, or the
 * provider returned no models. Never null.
 */
export interface DiscoveredModels {
  claude: DiscoveredModel[]
  codex: DiscoveredModel[]
}

/** Readiness of one agent backend, surfaced to the renderer for the provider panel. */
export interface BackendStatus {
  /** Stable backend id this describes, e.g. 'claude-cli'. */
  id: string
  /** True if the backend is usable right now (CLI on PATH, or API key present). */
  ready: boolean
  /** Short human-readable reason, e.g. "Installed", "`claude` not found on PATH", "API key set". */
  detail: string
}
