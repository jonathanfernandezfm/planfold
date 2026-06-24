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
}

export const IPC = {
  getVault: 'config:getVault',
  pickVault: 'config:pickVault',
  listPlans: 'vault:list',
  readPlan: 'vault:read',
  writePlan: 'vault:write'
} as const

declare global {
  interface Window {
    planfold: PlanfoldApi
  }
}
