import type { GenerateRequest, AgentEventMessage, BackendStatus, DiscoveredModels } from './agent'
export type { AgentEventMessage } from './agent'
export type { BackendStatus } from './agent'
export type { DiscoveredModels } from './agent'

export interface RemoteAnnouncement {
  id: string
  title: string
  body: string
  level: 'info' | 'warn'
}

export interface RemoteConfig {
  flags: Record<string, boolean>
  announcement: RemoteAnnouncement | null
  minSupportedVersion: string | null
}

export interface ChangelogEntry {
  version: string
  date: string
  title?: string
  notes: string[]
}

export interface FeedbackInput {
  category: 'bug' | 'idea' | 'other'
  message: string
  contact?: string
}

export interface FeedbackResult {
  ok: boolean
  id?: string
  error?: string
}

export interface CommandInfo {
  name: string
  description: string
  source: 'user' | 'project'
  agent: 'claude' | 'opencode' | 'codex'
}

export interface VaultEntry {
  path: string
  relPath: string
  folder: string
  title: string
  status: string
}

export interface PlanfoldApi {
  getVault(): Promise<string | null>
  pickVault(): Promise<string | null>
  listPlans(): Promise<VaultEntry[]>
  readPlan(path: string): Promise<string>
  writePlan(path: string, raw: string): Promise<void>
  startGeneration(req: GenerateRequest): Promise<string>
  cancelGeneration(runId: string): Promise<void>
  onAgentEvent(callback: (message: AgentEventMessage) => void): () => void
  onVaultChanged(callback: () => void): () => void
  savePlan(title: string, raw: string): Promise<string>
  pickDirectory(): Promise<string | null>
  createPlan(title: string, folder?: string): Promise<string>
  movePlan(path: string, folder: string): Promise<string>
  renamePlan(path: string, title: string): Promise<string>
  deletePlan(path: string): Promise<void>
  createFolder(folder: string): Promise<void>
  listFolders(): Promise<string[]>
  renameFolder(folder: string, newName: string): Promise<void>
  deleteFolder(folder: string): Promise<void>
  revealInFolder(path: string): Promise<void>
  exportPlan(title: string, raw: string): Promise<boolean>
  setWindowControlsTheme(theme: 'light' | 'dark'): Promise<void>
  setApiKey(id: string, value: string): Promise<void>
  hasApiKey(id: string): Promise<boolean>
  deleteApiKey(id: string): Promise<void>
  backendStatus(): Promise<BackendStatus[]>
  listCommands(): Promise<CommandInfo[]>
  listOpenCodeModels(): Promise<string[]>
  discoverModels(): Promise<DiscoveredModels>
  listBranches(path: string): Promise<string[]>
  getRemoteConfig(): Promise<RemoteConfig>
  requestAuthCode(email: string): Promise<{ ok: boolean; devCode?: string }>
  verifyAuthCode(email: string, code: string): Promise<{ ok: boolean; email?: string }>
  getAuthUser(): Promise<{ email: string } | null>
  authLogout(): Promise<void>
  authStatus(): Promise<{ signedIn: boolean; email: string | null }>
  getChangelog(): Promise<ChangelogEntry[]>
  submitFeedback(input: FeedbackInput): Promise<FeedbackResult>
  pickAvatar(): Promise<string | null>
}

export const IPC = {
  getVault: 'config:getVault',
  pickVault: 'config:pickVault',
  listPlans: 'vault:list',
  readPlan: 'vault:read',
  writePlan: 'vault:write',
  startGeneration: 'agent:start',
  cancelGeneration: 'agent:cancel',
  agentEvent: 'agent:event',
  vaultChanged: 'vault:changed',
  savePlan: 'vault:savePlan',
  pickDirectory: 'dialog:pickDirectory',
  createPlan: 'vault:createPlan',
  movePlan: 'vault:movePlan',
  renamePlan: 'vault:renamePlan',
  deletePlan: 'vault:deletePlan',
  createFolder: 'vault:createFolder',
  listFolders: 'vault:listFolders',
  renameFolder: 'vault:renameFolder',
  deleteFolder: 'vault:deleteFolder',
  reveal: 'vault:reveal',
  exportPlan: 'vault:exportPlan',
  setWindowControlsTheme: 'window:setControlsTheme',
  setApiKey: 'secrets:setApiKey',
  hasApiKey: 'secrets:hasApiKey',
  deleteApiKey: 'secrets:deleteApiKey',
  backendStatus: 'backends:status',
  listCommands: 'commands:list',
  listOpenCodeModels: 'commands:listOpenCodeModels',
  discoverModels: 'models:discover',
  listBranches: 'repos:listBranches',
  getRemoteConfig: 'config:remote',
  requestAuthCode: 'auth:request',
  verifyAuthCode: 'auth:verify',
  getAuthUser: 'auth:me',
  authLogout: 'auth:logout',
  authStatus: 'auth:status',
  changelog: 'changelog:list',
  feedbackSubmit: 'feedback:submit',
  pickAvatar: 'profile:pickAvatar'
} as const

declare global {
  interface Window {
    planfold: PlanfoldApi
  }
}
