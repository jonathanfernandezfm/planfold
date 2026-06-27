import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../shared/ipc'
import type { PlanfoldApi, FeedbackInput } from '../shared/ipc'
import type { AgentEventMessage } from '../shared/agent'

const api: PlanfoldApi = {
  getVault: () => ipcRenderer.invoke(IPC.getVault),
  pickVault: () => ipcRenderer.invoke(IPC.pickVault),
  listPlans: () => ipcRenderer.invoke(IPC.listPlans),
  readPlan: (path) => ipcRenderer.invoke(IPC.readPlan, path),
  writePlan: (path, raw) => ipcRenderer.invoke(IPC.writePlan, path, raw),
  startGeneration: (req) => ipcRenderer.invoke(IPC.startGeneration, req),
  cancelGeneration: (runId) => ipcRenderer.invoke(IPC.cancelGeneration, runId),
  onAgentEvent: (callback: (message: AgentEventMessage) => void) => {
    const listener = (_event: unknown, message: AgentEventMessage): void => callback(message)
    ipcRenderer.on(IPC.agentEvent, listener)
    return () => ipcRenderer.removeListener(IPC.agentEvent, listener)
  },
  onVaultChanged: (callback: () => void) => {
    const listener = (): void => callback()
    ipcRenderer.on(IPC.vaultChanged, listener)
    return () => ipcRenderer.removeListener(IPC.vaultChanged, listener)
  },
  savePlan: (title, raw) => ipcRenderer.invoke(IPC.savePlan, title, raw),
  pickDirectory: () => ipcRenderer.invoke(IPC.pickDirectory),
  createPlan: (title, folder) => ipcRenderer.invoke(IPC.createPlan, title, folder),
  movePlan: (path, folder) => ipcRenderer.invoke(IPC.movePlan, path, folder),
  renamePlan: (path, title) => ipcRenderer.invoke(IPC.renamePlan, path, title),
  deletePlan: (path) => ipcRenderer.invoke(IPC.deletePlan, path),
  createFolder: (folder) => ipcRenderer.invoke(IPC.createFolder, folder),
  listFolders: () => ipcRenderer.invoke(IPC.listFolders),
  renameFolder: (folder, newName) => ipcRenderer.invoke(IPC.renameFolder, folder, newName),
  deleteFolder: (folder) => ipcRenderer.invoke(IPC.deleteFolder, folder),
  revealInFolder: (path) => ipcRenderer.invoke(IPC.reveal, path),
  exportPlan: (title, raw) => ipcRenderer.invoke(IPC.exportPlan, title, raw),
  setWindowControlsTheme: (theme) => ipcRenderer.invoke(IPC.setWindowControlsTheme, theme),
  setApiKey: (id, value) => ipcRenderer.invoke(IPC.setApiKey, id, value),
  hasApiKey: (id) => ipcRenderer.invoke(IPC.hasApiKey, id),
  deleteApiKey: (id) => ipcRenderer.invoke(IPC.deleteApiKey, id),
  backendStatus: () => ipcRenderer.invoke(IPC.backendStatus),
  listCommands: () => ipcRenderer.invoke(IPC.listCommands),
  listOpenCodeModels: () => ipcRenderer.invoke(IPC.listOpenCodeModels),
  discoverModels: () => ipcRenderer.invoke(IPC.discoverModels),
  listBranches: (path) => ipcRenderer.invoke(IPC.listBranches, path),
  getRemoteConfig: () => ipcRenderer.invoke(IPC.getRemoteConfig),
  requestAuthCode: (email) => ipcRenderer.invoke(IPC.requestAuthCode, email),
  verifyAuthCode: (email, code) => ipcRenderer.invoke(IPC.verifyAuthCode, email, code),
  getAuthUser: () => ipcRenderer.invoke(IPC.getAuthUser),
  authLogout: () => ipcRenderer.invoke(IPC.authLogout),
  authStatus: () => ipcRenderer.invoke(IPC.authStatus),
  getChangelog: () => ipcRenderer.invoke(IPC.changelog),
  submitFeedback: (input: FeedbackInput) => ipcRenderer.invoke(IPC.feedbackSubmit, input),
  pickAvatar: () => ipcRenderer.invoke(IPC.pickAvatar)
}

contextBridge.exposeInMainWorld('planfold', api)
