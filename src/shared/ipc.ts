import type { GenerateRequest, AgentEventMessage } from './agent'
export type { AgentEventMessage } from './agent'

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
  savePlan(title: string, raw: string): Promise<string>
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
  savePlan: 'vault:savePlan'
} as const

declare global {
  interface Window {
    planfold: PlanfoldApi
  }
}
