import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../shared/ipc'
import type { PlanfoldApi } from '../shared/ipc'

const api: PlanfoldApi = {
  getVault: () => ipcRenderer.invoke(IPC.getVault),
  pickVault: () => ipcRenderer.invoke(IPC.pickVault),
  listPlans: () => ipcRenderer.invoke(IPC.listPlans),
  readPlan: (path) => ipcRenderer.invoke(IPC.readPlan, path),
  writePlan: (path, raw) => ipcRenderer.invoke(IPC.writePlan, path, raw)
}

contextBridge.exposeInMainWorld('planfold', api)
