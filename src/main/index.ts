import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron'
import { join, isAbsolute } from 'path'
import { homedir } from 'os'
import { promises as fs } from 'fs'
import { IPC } from '../shared/ipc'
import {
  listPlans,
  readPlan,
  writePlan,
  assertInsideVault,
  uniquePlanPath,
  createPlan,
  movePlan,
  renamePlan,
  deletePlan,
  createFolder,
  listFolders,
  renameFolder,
  deleteFolder
} from './vault'
import type { AgentHandle } from './agent/runner'
import { ClaudeCliBackend } from './agent/claude-cli-backend'
import { AnthropicApiBackend, discoverAnthropicModels } from './agent/anthropic-api-backend'
import { CodexApiBackend, discoverCodexModels } from './agent/codex-api-backend'
import { CodexCliBackend } from './agent/codex-cli-backend'
import { OpenCodeCliBackend } from './agent/opencode-cli-backend'
import { registerBackend, getBackend, listBackends, DEFAULT_BACKEND_ID } from './agent/registry'
import { FakeAgentBackend, FAKE_BACKEND_ID } from './agent/fake-backend'
import { createPlanExtractor } from './agent/plan-extractor'
import type { GenerateRequest } from '../shared/agent'
import { readVaultDir, writeVaultDir } from './config'
import { watchVault } from './vault-watcher'
import { setSecret, hasSecret, deleteSecret } from './secrets'
import { requestCode, verifyCode, currentUser, signOut, authStatus } from './auth'
import { createFileLogger } from './agent/log'
import { listCommands } from './commands'
import { discoverOpenCodeModels } from './agent/opencode-models'
import { listLocalBranches } from './repos'
import { loadRemoteConfig } from './remote-config'
import { fetchChangelog } from './changelog'
import { submitFeedback } from './feedback'
import type { FeedbackInput } from '../shared/ipc'
import { validateAvatar, extToMime } from './avatar'

let mainWindow: BrowserWindow | null = null
let vaultWatcher: (() => void) | null = null

export const runs = new Map<string, AgentHandle>()
export let runCounter = 0

/** Cancel every in-flight agent run and clear the registry. */
export function drainRuns(registry: Map<string, AgentHandle> = runs): void {
  for (const handle of registry.values()) handle.cancel()
  registry.clear()
}

/**
 * (Re-)start the vault filesystem watcher.
 * Disposes any existing watcher, then reads the current vault dir and — if
 * one is configured — calls watchVault to receive change notifications and
 * forward them to the renderer as IPC.vaultChanged events.
 */
async function startVaultWatch(): Promise<void> {
  if (vaultWatcher) {
    vaultWatcher()
    vaultWatcher = null
  }
  const dir = await readVaultDir(configPath())
  if (!dir) return
  vaultWatcher = watchVault(dir, () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(IPC.vaultChanged)
    }
  })
}

function configPath(): string {
  return join(app.getPath('userData'), 'planfold.json')
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 920,
    titleBarStyle: 'hidden',
    ...(process.platform === 'win32' || process.platform === 'linux'
      ? {
          titleBarOverlay: {
            color: '#fcfbf9',
            symbolColor: '#6b655c',
            height: 39
          }
        }
      : {}),
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  mainWindow.on('closed', () => {
    mainWindow = null
  })
  if (process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(import.meta.dirname, '../renderer/index.html'))
  }
}

export function registerIpc(): void {
  registerBackend(new ClaudeCliBackend({ log: createFileLogger(app.getPath('logs')) }))
  registerBackend(new AnthropicApiBackend())
  registerBackend(new CodexApiBackend())
  registerBackend(new CodexCliBackend({ log: createFileLogger(app.getPath('logs')) }))
  registerBackend(new OpenCodeCliBackend({ log: createFileLogger(app.getPath('logs')) }))

  // E2E test gate: register the offline fake backend and make it the default
  // so generation flows work without any CLI or network. No-op in production.
  if (process.env['PLANFOLD_E2E_FAKE_AGENT']) {
    registerBackend(new FakeAgentBackend())
  }

  ipcMain.handle(IPC.getVault, () => readVaultDir(configPath()))

  ipcMain.handle(IPC.pickVault, async () => {
    if (!mainWindow) return null
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) return null
    const dir = result.filePaths[0]
    await writeVaultDir(configPath(), dir)
    await startVaultWatch()
    return dir
  })

  ipcMain.handle(IPC.listPlans, async () => {
    const dir = await readVaultDir(configPath())
    return dir ? listPlans(dir) : []
  })

  function assertString(v: unknown): asserts v is string {
    if (typeof v !== 'string' || v.length === 0) throw new Error('Invalid argument')
  }

  const requireVault = async (): Promise<string> => {
    const dir = await readVaultDir(configPath())
    if (!dir) throw new Error('No vault selected')
    return dir
  }

  ipcMain.handle(IPC.readPlan, async (_event, path: string) => {
    assertString(path)
    const dir = await requireVault()
    await assertInsideVault(dir, path)
    return readPlan(path)
  })
  ipcMain.handle(IPC.writePlan, async (_event, path: string, raw: string) => {
    assertString(path)
    assertString(raw)
    const dir = await requireVault()
    await assertInsideVault(dir, path)
    return writePlan(path, raw)
  })

  ipcMain.handle(IPC.startGeneration, async (_event, req: GenerateRequest) => {
    assertString(req?.task)
    if (req.model != null) assertString(req.model)
    if (req.effort != null) assertString(req.effort)
    if (req.customInstructions != null && typeof req.customInstructions !== 'string')
      throw new Error('Invalid argument')
    const dirs: string[] = Array.isArray(req.contextDirs) ? req.contextDirs : []
    for (const d of dirs) {
      assertString(d)
      if (!isAbsolute(d)) throw new Error('contextDirs must be absolute')
    }
    // When the E2E fake-agent env var is set, always route through the fake backend
    // regardless of what backendId the renderer requested — so generation flows
    // complete offline without any CLI or network calls.
    const resolvedBackendId = process.env['PLANFOLD_E2E_FAKE_AGENT']
      ? FAKE_BACKEND_ID
      : (req.backendId ?? DEFAULT_BACKEND_ID)
    const backend = getBackend(resolvedBackendId)
    const runId = `run-${++runCounter}`
    const extractor = createPlanExtractor()
    const handle = backend.start(req, (event) => {
      for (const out of extractor.push(event)) {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send(IPC.agentEvent, { runId, event: out })
        }
      }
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
    await assertInsideVault(dir, path)
    await writePlan(path, raw)
    return path
  })

  ipcMain.handle(IPC.pickDirectory, async () => {
    if (!mainWindow) return null
    const result = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory'] })
    return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0]
  })

  ipcMain.handle(IPC.pickAvatar, async () => {
    if (!mainWindow) return null
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp'] }]
    })
    if (result.canceled || result.filePaths.length === 0) return null
    const filePath = result.filePaths[0]
    const dotIdx = filePath.lastIndexOf('.')
    const ext = dotIdx >= 0 ? filePath.slice(dotIdx).toLowerCase() : ''
    const stat = await fs.stat(filePath)
    const validation = validateAvatar({ size: stat.size, ext })
    if (!validation.ok) return null
    const data = await fs.readFile(filePath)
    const mime = extToMime(ext)
    return `data:${mime};base64,${data.toString('base64')}`
  })

  ipcMain.handle(IPC.createPlan, async (_event, title: string, folder?: string) =>
    createPlan(await requireVault(), title, folder)
  )
  ipcMain.handle(IPC.movePlan, async (_event, path: string, folder: string) =>
    movePlan(await requireVault(), path, folder)
  )
  ipcMain.handle(IPC.renamePlan, async (_event, path: string, title: string) =>
    renamePlan(await requireVault(), path, title)
  )
  ipcMain.handle(IPC.deletePlan, async (_event, path: string) =>
    deletePlan(await requireVault(), path)
  )
  ipcMain.handle(IPC.createFolder, async (_event, folder: string) =>
    createFolder(await requireVault(), folder)
  )
  ipcMain.handle(IPC.listFolders, async () => {
    const dir = await readVaultDir(configPath())
    return dir ? listFolders(dir) : []
  })
  ipcMain.handle(
    IPC.setWindowControlsTheme,
    async (_event, theme: 'light' | 'dark') => {
      if (!mainWindow || mainWindow.isDestroyed()) return
      const colors =
        theme === 'dark'
          ? { color: '#1a1714', symbolColor: '#9b9389' }
          : { color: '#fcfbf9', symbolColor: '#6b655c' }
      mainWindow.setTitleBarOverlay(colors)
    }
  )
  ipcMain.handle(IPC.renameFolder, async (_event, folder: string, newName: string) =>
    renameFolder(await requireVault(), folder, newName)
  )
  ipcMain.handle(IPC.deleteFolder, async (_event, folder: string) =>
    deleteFolder(await requireVault(), folder)
  )
  ipcMain.handle(IPC.reveal, async (_event, path: string) => {
    assertString(path)
    const dir = await requireVault()
    await assertInsideVault(dir, path)
    shell.showItemInFolder(path)
  })
  ipcMain.handle(IPC.exportPlan, async (_event, title: string, raw: string) => {
    assertString(title)
    assertString(raw)
    await requireVault()
    if (!mainWindow) return false
    const result = await dialog.showSaveDialog(mainWindow, {
      defaultPath: `${title}.md`,
      filters: [{ name: 'Markdown', extensions: ['md'] }]
    })
    if (result.canceled || !result.filePath) return false
    await fs.writeFile(result.filePath, raw, 'utf8')
    return true
  })
  ipcMain.handle(IPC.setApiKey, (_event, id: string, value: string) => setSecret(id, value))
  ipcMain.handle(IPC.hasApiKey, (_event, id: string) => hasSecret(id))
  ipcMain.handle(IPC.deleteApiKey, (_event, id: string) => deleteSecret(id))
  ipcMain.handle(IPC.listCommands, () => listCommands(homedir(), process.cwd()))
  ipcMain.handle(IPC.listOpenCodeModels, () => discoverOpenCodeModels(homedir(), process.cwd()))
  ipcMain.handle(IPC.discoverModels, async () => {
    const [claude, codex] = await Promise.all([
      discoverAnthropicModels().catch(() => []),
      discoverCodexModels().catch(() => [])
    ])
    return { claude, codex }
  })

  ipcMain.handle(IPC.listBranches, async (_event, path: string) => {
    assertString(path)
    if (!isAbsolute(path)) throw new Error('path must be absolute')
    return listLocalBranches(path)
  })

  ipcMain.handle(IPC.getRemoteConfig, () => loadRemoteConfig(app.getPath('userData')))

  ipcMain.handle(IPC.backendStatus, async () => {
    const entries = listBackends()
    return Promise.all(
      entries.map(async (b) => {
        try {
          const s = getBackend(b.id).status
          if (!s) return { id: b.id, ready: false, detail: 'Status unavailable' }
          return await Promise.resolve(s.call(getBackend(b.id)))
        } catch {
          return { id: b.id, ready: false, detail: 'Status unavailable' }
        }
      })
    )
  })
  ipcMain.handle(IPC.requestAuthCode, (_event, email: string) =>
    requestCode(email, configPath())
  )
  ipcMain.handle(IPC.verifyAuthCode, (_event, email: string, code: string) =>
    verifyCode(email, code, configPath())
  )
  ipcMain.handle(IPC.getAuthUser, () => currentUser(configPath()))
  ipcMain.handle(IPC.authLogout, () => signOut(configPath()))
  ipcMain.handle(IPC.authStatus, () => authStatus(configPath()))

  ipcMain.handle(IPC.changelog, () => fetchChangelog())

  ipcMain.handle(IPC.feedbackSubmit, async (_event, input: FeedbackInput) => {
    if (typeof input?.category !== 'string') throw new Error('Invalid argument')
    if (typeof input?.message !== 'string') throw new Error('Invalid argument')
    return submitFeedback(input)
  })
}

app.whenReady().then(async () => {
  registerIpc()
  createWindow()
  await startVaultWatch()
  app.on('before-quit', () => {
    drainRuns()
    if (vaultWatcher) {
      vaultWatcher()
      vaultWatcher = null
    }
  })
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  drainRuns()
  if (vaultWatcher) {
    vaultWatcher()
    vaultWatcher = null
  }
  if (process.platform !== 'darwin') app.quit()
})
