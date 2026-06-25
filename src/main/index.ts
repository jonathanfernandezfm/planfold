import { app, BrowserWindow, ipcMain, dialog } from 'electron'
import { join } from 'path'
import { IPC } from '../shared/ipc'
import { listPlans, readPlan, writePlan, assertInsideVault, uniquePlanPath } from './vault'
import { runAgent, type AgentHandle } from './agent/runner'
import type { GenerateRequest } from '../shared/agent'
import { readVaultDir, writeVaultDir } from './config'

let mainWindow: BrowserWindow | null = null

const runs = new Map<string, AgentHandle>()
let runCounter = 0

function configPath(): string {
  return join(app.getPath('userData'), 'planfold.json')
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 760,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  if (process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function registerIpc(): void {
  ipcMain.handle(IPC.getVault, () => readVaultDir(configPath()))

  ipcMain.handle(IPC.pickVault, async () => {
    if (!mainWindow) return null
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) return null
    const dir = result.filePaths[0]
    await writeVaultDir(configPath(), dir)
    return dir
  })

  ipcMain.handle(IPC.listPlans, async () => {
    const dir = await readVaultDir(configPath())
    return dir ? listPlans(dir) : []
  })

  ipcMain.handle(IPC.readPlan, async (_event, path: string) => {
    const dir = await readVaultDir(configPath())
    if (dir) assertInsideVault(dir, path)
    return readPlan(path)
  })
  ipcMain.handle(IPC.writePlan, async (_event, path: string, raw: string) => {
    const dir = await readVaultDir(configPath())
    if (dir) assertInsideVault(dir, path)
    return writePlan(path, raw)
  })

  ipcMain.handle(IPC.startGeneration, async (_event, req: GenerateRequest) => {
    if (req.contextDir) {
      const dir = await readVaultDir(configPath())
      if (dir) assertInsideVault(dir, req.contextDir)
    }
    const runId = `run-${++runCounter}`
    const handle = runAgent(req, (event) => {
      mainWindow?.webContents.send(IPC.agentEvent, { runId, event })
      if (event.type === 'done' || event.type === 'error') runs.delete(runId)
    })
    runs.set(runId, handle)
    return runId
  })

  ipcMain.handle(IPC.cancelGeneration, (_event, runId: string) => {
    runs.get(runId)?.cancel()
    runs.delete(runId)
  })

  ipcMain.handle(IPC.savePlan, async (_event, title: string, raw: string) => {
    const dir = await readVaultDir(configPath())
    if (!dir) throw new Error('No vault selected')
    const path = await uniquePlanPath(dir, title)
    assertInsideVault(dir, path)
    await writePlan(path, raw)
    return path
  })
}

app.whenReady().then(() => {
  registerIpc()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
