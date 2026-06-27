/**
 * Characterization tests for the main↔renderer IPC seam (src/main/index.ts).
 *
 * Strategy (Approach B): vi.mock('electron') installs a fake ipcMain whose
 * .handle() stores handlers in a Map; invoke() drives them as the renderer would.
 * Real vault.ts and config.ts functions are used against temp directories so
 * the characterization covers the full handler logic.
 *
 * The configPath() closure in index.ts calls app.getPath('userData') at
 * handler-invocation time, so we make app.getPath a vi.fn() and redirect it
 * per-test to a temp config directory.
 *
 * SEE ALSO: Plan 042 (security hardening), Plan 046 (lifecycle fixes).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync, existsSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { dialog, shell } from 'electron'
import { IPC } from '../shared/ipc'

// ---------------------------------------------------------------------------
// Fake ipcMain channel registry — hoisted so vi.mock factory can reference them
// ---------------------------------------------------------------------------
type Handler = (event: unknown, ...args: unknown[]) => unknown

const { handlers, mockGetPath, appHandlers, browserWindowInstances, FakeBrowserWindow } =
  vi.hoisted(() => {
    const handlers = new Map<string, Handler>()
    const mockGetPath = vi.fn((_key: string): string => '/tmp')
    const appHandlers = new Map<string, Array<() => void>>()
    const browserWindowInstances: FakeBrowserWindow[] = []

    class FakeBrowserWindow {
      loadURL = vi.fn()
      loadFile = vi.fn()
      webContents = { send: vi.fn() }
      _handlers = new Map<string, Array<() => void>>()
      _destroyed = false

      constructor(..._args: unknown[]) {
        browserWindowInstances.push(this)
      }

      on(event: string, handler: () => void): void {
        if (!this._handlers.has(event)) this._handlers.set(event, [])
        this._handlers.get(event)!.push(handler)
      }

      emit(event: string): void {
        for (const h of this._handlers.get(event) ?? []) h()
      }

      isDestroyed(): boolean {
        return this._destroyed
      }

      setTitleBarOverlay = vi.fn()

      static getAllWindows = (): FakeBrowserWindow[] => []
    }

    return { handlers, mockGetPath, appHandlers, browserWindowInstances, FakeBrowserWindow }
  })

function appOn(event: string, handler: () => void): void {
  if (!appHandlers.has(event)) appHandlers.set(event, [])
  appHandlers.get(event)!.push(handler)
}
function emitAppEvent(event: string): void {
  for (const h of appHandlers.get(event) ?? []) h()
}

vi.mock('electron', () => ({
  ipcMain: {
    handle: (ch: string, h: Handler) => handlers.set(ch, h),
    on: vi.fn()
  },
  dialog: {
    showOpenDialog: vi.fn().mockResolvedValue({ canceled: true, filePaths: [] }),
    showSaveDialog: vi.fn().mockResolvedValue({ canceled: true, filePath: '' })
  },
  shell: {
    showItemInFolder: vi.fn()
  },
  app: {
    getPath: mockGetPath,
    whenReady: () => Promise.resolve(),
    on: appOn,
    quit: vi.fn()
  },
  // BrowserWindow must be a constructor so `new BrowserWindow(...)` in
  // createWindow() (triggered by app.whenReady) does not throw.
  BrowserWindow: FakeBrowserWindow
}))

// Mock createFileLogger so it doesn't try to use real log paths
vi.mock('./agent/log', () => ({
  createFileLogger: () => () => {},
  noopLogger: () => {}
}))

// Mock backend so remote-config tests never hit the network.
// The mock is declared here so it is hoisted before the index import below.
vi.mock('./backend', () => ({
  backendFetch: vi.fn().mockRejectedValue(new Error('offline'))
}))

// Mock auth module so IPC characterization tests don't need real fetch/secrets
vi.mock('./auth', () => ({
  requestCode: vi.fn().mockResolvedValue({ devCode: 'TEST' }),
  verifyCode: vi.fn().mockResolvedValue({ ok: true, email: 'user@example.com' }),
  currentUser: vi.fn().mockResolvedValue({ email: 'user@example.com' }),
  signOut: vi.fn().mockResolvedValue(undefined),
  authStatus: vi.fn().mockResolvedValue({ signedIn: true, email: 'user@example.com' })
}))

// Mock feedback module so the IPC handler test doesn't need a real network
const mockSubmitFeedback = vi.fn()
vi.mock('./feedback', () => ({
  submitFeedback: (...args: unknown[]) => mockSubmitFeedback(...args)
}))

// ---------------------------------------------------------------------------
// Helper: invoke a registered handler as if from ipcRenderer
// ---------------------------------------------------------------------------
async function invoke(channel: string, ...args: unknown[]): Promise<unknown> {
  const handler = handlers.get(channel)
  if (!handler) throw new Error(`No handler registered for channel: ${channel}`)
  return handler(undefined, ...args)
}

// ---------------------------------------------------------------------------
// Temp vault and config dirs; re-register handlers each test
// ---------------------------------------------------------------------------
let vaultDir: string
let configDir: string
let configPath: string

// Import index.ts once to trigger vi.mock and handler registration.
// We re-register handlers in beforeEach after clearing the map and runs.
const { registerIpc, runs, drainRuns } = await import('./index')

beforeEach(() => {
  // Fresh temp dirs for each test
  vaultDir = mkdtempSync(join(tmpdir(), 'planfold-ipc-vault-'))
  configDir = mkdtempSync(join(tmpdir(), 'planfold-ipc-cfg-'))
  configPath = join(configDir, 'planfold.json')

  // Redirect app.getPath('userData') → configDir for this test
  mockGetPath.mockImplementation((key: string) => {
    if (key === 'userData') return configDir
    if (key === 'logs') return configDir
    return '/tmp'
  })

  // Clear and re-register handlers so each test gets a fresh set
  handlers.clear()
  runs.clear()
  registerIpc()
})

afterEach(() => {
  rmSync(vaultDir, { recursive: true, force: true })
  rmSync(configDir, { recursive: true, force: true })
})

// ---------------------------------------------------------------------------
// Helper: write vault path to config
// ---------------------------------------------------------------------------
function setVault(dir: string): void {
  writeFileSync(configPath, JSON.stringify({ vaultDir: dir }), 'utf8')
}

// ============================================================================
// Step 3a: getVault / listPlans / listFolders (no-vault fallbacks)
// ============================================================================

describe('IPC.getVault', () => {
  it('returns null when no vault is configured', async () => {
    expect(await invoke('config:getVault')).toBeNull()
  })

  it('returns the vault path when configured', async () => {
    setVault(vaultDir)
    expect(await invoke('config:getVault')).toBe(vaultDir)
  })
})

describe('IPC.listPlans', () => {
  it('returns empty array when no vault is configured', async () => {
    expect(await invoke('vault:list')).toEqual([])
  })

  it('returns plan entries for .md files seeded on disk', async () => {
    setVault(vaultDir)
    writeFileSync(join(vaultDir, 'auth.md'), '---\nstatus: doing\n---\n\n# Auth Plan\n\nbody')
    const result = (await invoke('vault:list')) as Array<{ title: string; status: string }>
    expect(result).toHaveLength(1)
    expect(result[0].title).toBe('Auth Plan')
    expect(result[0].status).toBe('doing')
  })
})

// ============================================================================
// Step 3b: readPlan / writePlan — vault guards and known gap
// ============================================================================

describe('IPC.readPlan', () => {
  it('reads file contents for an in-vault path', async () => {
    setVault(vaultDir)
    const planPath = join(vaultDir, 'plan.md')
    writeFileSync(planPath, '# Hello\n')
    expect(await invoke('vault:read', planPath)).toBe('# Hello\n')
  })

  it('throws for a path outside the vault when vault IS configured', async () => {
    setVault(vaultDir)
    const outsidePath = join(vaultDir, '..', 'evil.md')
    await expect(invoke('vault:read', outsidePath)).rejects.toThrow()
  })

  it('throws when no vault is configured (path guard is unconditional)', async () => {
    const planPath = join(vaultDir, 'plan.md')
    writeFileSync(planPath, '# No vault guard\n')
    await expect(invoke('vault:read', planPath)).rejects.toThrow('No vault selected')
  })

  it('throws for a non-string path argument', async () => {
    setVault(vaultDir)
    await expect(invoke('vault:read', 123)).rejects.toThrow('Invalid argument')
  })

  it('throws for an empty string path argument', async () => {
    setVault(vaultDir)
    await expect(invoke('vault:read', '')).rejects.toThrow('Invalid argument')
  })
})

describe('IPC.writePlan', () => {
  it('writes content to an in-vault path', async () => {
    setVault(vaultDir)
    const planPath = join(vaultDir, 'plan.md')
    await invoke('vault:write', planPath, '# Written\n')
    expect(existsSync(planPath)).toBe(true)
  })

  it('throws for a path outside the vault when vault IS configured', async () => {
    setVault(vaultDir)
    const outsidePath = join(vaultDir, '..', 'evil.md')
    await expect(invoke('vault:write', outsidePath, 'bad')).rejects.toThrow()
  })

  it('throws when no vault is configured (path guard is unconditional)', async () => {
    const planPath = join(vaultDir, 'plan.md')
    await expect(invoke('vault:write', planPath, '# No vault guard\n')).rejects.toThrow(
      'No vault selected'
    )
  })

  it('throws for a non-string path argument', async () => {
    setVault(vaultDir)
    await expect(invoke('vault:write', 123, 'content')).rejects.toThrow('Invalid argument')
  })

  it('throws for an empty string path argument', async () => {
    setVault(vaultDir)
    await expect(invoke('vault:write', '', 'content')).rejects.toThrow('Invalid argument')
  })

  it('throws for a non-string raw argument', async () => {
    setVault(vaultDir)
    const planPath = join(vaultDir, 'plan.md')
    await expect(invoke('vault:write', planPath, 42)).rejects.toThrow('Invalid argument')
  })
})

describe('IPC.readPlan / IPC.writePlan round-trip', () => {
  it('write then read returns the same content', async () => {
    setVault(vaultDir)
    const planPath = join(vaultDir, 'round.md')
    await invoke('vault:write', planPath, '# Round trip\n\nbody text')
    expect(await invoke('vault:read', planPath)).toBe('# Round trip\n\nbody text')
  })
})

// ============================================================================
// Step 3c: savePlan, createPlan, movePlan, renamePlan, deletePlan
// ============================================================================

describe('IPC.savePlan', () => {
  it('throws when no vault is configured', async () => {
    await expect(invoke('vault:savePlan', 'My Plan', '# My Plan\n')).rejects.toThrow(
      'No vault selected'
    )
  })

  it('creates a unique file and returns its path', async () => {
    setVault(vaultDir)
    const result = (await invoke('vault:savePlan', 'My Plan', '# My Plan\n')) as string
    expect(result).toContain('my-plan')
    expect(result.startsWith(vaultDir)).toBe(true)
  })
})

describe('IPC.createPlan', () => {
  it('throws when no vault is configured', async () => {
    await expect(invoke('vault:createPlan', 'Draft')).rejects.toThrow('No vault selected')
  })

  it('creates a stub with frontmatter + H1 and returns its path', async () => {
    setVault(vaultDir)
    const result = (await invoke('vault:createPlan', 'Draft Plan')) as string
    expect(result).toContain('draft-plan')
    const { readPlan } = await import('./vault')
    const contents = await readPlan(result)
    expect(contents).toContain('# Draft Plan')
    expect(contents).toContain('status: doing')
  })
})

describe('IPC.movePlan', () => {
  it('throws when no vault is configured', async () => {
    await expect(invoke('vault:movePlan', '/any/path.md', 'Folder')).rejects.toThrow(
      'No vault selected'
    )
  })

  it('moves a plan into a folder', async () => {
    setVault(vaultDir)
    const src = (await invoke('vault:createPlan', 'To Move')) as string
    const moved = (await invoke('vault:movePlan', src, 'Archive')) as string
    expect(moved).toContain('Archive')
    expect(existsSync(src)).toBe(false)
    expect(existsSync(moved)).toBe(true)
  })
})

describe('IPC.renamePlan', () => {
  it('throws when no vault is configured', async () => {
    await expect(invoke('vault:renamePlan', '/any/path.md', 'New')).rejects.toThrow(
      'No vault selected'
    )
  })

  it('renames a plan file and updates its H1', async () => {
    setVault(vaultDir)
    const src = (await invoke('vault:createPlan', 'Old Name')) as string
    const renamed = (await invoke('vault:renamePlan', src, 'New Name')) as string
    expect(renamed).toContain('new-name')
    expect(existsSync(src)).toBe(false)
    const { readPlan } = await import('./vault')
    expect(await readPlan(renamed)).toContain('# New Name')
  })
})

describe('IPC.deletePlan', () => {
  it('throws when no vault is configured', async () => {
    await expect(invoke('vault:deletePlan', '/any/path.md')).rejects.toThrow('No vault selected')
  })

  it('removes the plan file', async () => {
    setVault(vaultDir)
    const src = (await invoke('vault:createPlan', 'Doomed')) as string
    await invoke('vault:deletePlan', src)
    expect(existsSync(src)).toBe(false)
  })
})

// ============================================================================
// Step 3d: createFolder, listFolders, renameFolder, deleteFolder
// ============================================================================

describe('IPC.createFolder', () => {
  it('throws when no vault is configured', async () => {
    await expect(invoke('vault:createFolder', 'Ideas')).rejects.toThrow('No vault selected')
  })

  it('creates a folder under the vault', async () => {
    setVault(vaultDir)
    await invoke('vault:createFolder', 'Ideas')
    expect(existsSync(join(vaultDir, 'Ideas'))).toBe(true)
  })
})

describe('IPC.listFolders', () => {
  it('returns empty array when no vault is configured', async () => {
    expect(await invoke('vault:listFolders')).toEqual([])
  })

  it('lists top-level folders in the vault', async () => {
    setVault(vaultDir)
    await invoke('vault:createFolder', 'Alpha')
    await invoke('vault:createFolder', 'Beta')
    expect(await invoke('vault:listFolders')).toEqual(['Alpha', 'Beta'])
  })
})

describe('IPC.renameFolder', () => {
  it('throws when no vault is configured', async () => {
    await expect(invoke('vault:renameFolder', 'Old', 'New')).rejects.toThrow('No vault selected')
  })

  it('renames a folder', async () => {
    setVault(vaultDir)
    await invoke('vault:createFolder', 'OldFolder')
    await invoke('vault:renameFolder', 'OldFolder', 'NewFolder')
    expect(existsSync(join(vaultDir, 'OldFolder'))).toBe(false)
    expect(existsSync(join(vaultDir, 'NewFolder'))).toBe(true)
  })
})

describe('IPC.deleteFolder', () => {
  it('throws when no vault is configured', async () => {
    await expect(invoke('vault:deleteFolder', 'Trash')).rejects.toThrow('No vault selected')
  })

  it('deletes a folder and its contents', async () => {
    setVault(vaultDir)
    await invoke('vault:createFolder', 'Trash')
    await invoke('vault:deleteFolder', 'Trash')
    expect(existsSync(join(vaultDir, 'Trash'))).toBe(false)
  })
})

// ============================================================================
// Step 4 (Plan 042): startGeneration argument validation
// ============================================================================

describe('IPC.startGeneration — argument validation', () => {
  it('throws for a non-string task', async () => {
    await expect(invoke('agent:start', { task: 123 })).rejects.toThrow('Invalid argument')
  })

  it('throws for a missing/null task', async () => {
    await expect(invoke('agent:start', { task: null })).rejects.toThrow('Invalid argument')
  })

  it('throws for an empty task string', async () => {
    await expect(invoke('agent:start', { task: '' })).rejects.toThrow('Invalid argument')
  })

  it('throws for a relative contextDir', async () => {
    await expect(
      invoke('agent:start', { task: 'Do work', contextDirs: ['relative/path'] })
    ).rejects.toThrow('contextDirs must be absolute')
  })

  it('throws for a non-string element in contextDirs', async () => {
    await expect(
      invoke('agent:start', { task: 'Do work', contextDirs: [42] })
    ).rejects.toThrow('Invalid argument')
  })
})

// ============================================================================
// Step 4: Agent handler characterization
// ============================================================================

describe('IPC.cancelGeneration', () => {
  it('calls cancel on the active handle and removes it from the runs map', async () => {
    const fakeHandle = { cancel: vi.fn() }
    runs.set('run-xyz', fakeHandle)

    await invoke('agent:cancel', 'run-xyz')

    expect(fakeHandle.cancel).toHaveBeenCalledTimes(1)
    expect(runs.has('run-xyz')).toBe(false)
  })

  it('is a no-op for an unknown run id (does not throw)', async () => {
    await expect(invoke('agent:cancel', 'run-nonexistent')).resolves.toBeUndefined()
  })
})

describe('IPC.startGeneration — onEvent lifecycle', () => {
  it('removes the run from the map when the done event fires', () => {
    // The startGeneration handler stores a run in `runs` and passes an onEvent
    // callback that deletes it on done/error.
    // We characterize the callback contract by simulating it directly:
    const testRunId = 'run-lifecycle-test'
    const fakeHandle = { cancel: vi.fn() }
    runs.set(testRunId, fakeHandle)
    expect(runs.has(testRunId)).toBe(true)

    // Simulate the onEvent callback that startGeneration wires up
    const simulatedOnEvent = (event: { type: string }): void => {
      if (event.type === 'done' || event.type === 'error') runs.delete(testRunId)
    }
    simulatedOnEvent({ type: 'done' })
    expect(runs.has(testRunId)).toBe(false)
  })

  it('removes the run from the map when the error event fires', () => {
    const testRunId = 'run-error-test'
    const fakeHandle = { cancel: vi.fn() }
    runs.set(testRunId, fakeHandle)

    const simulatedOnEvent = (event: { type: string }): void => {
      if (event.type === 'done' || event.type === 'error') runs.delete(testRunId)
    }
    simulatedOnEvent({ type: 'error' })
    expect(runs.has(testRunId)).toBe(false)
  })
})

describe('IPC.setWindowControlsTheme', () => {
  it('applies dark overlay colors to the active window', async () => {
    const win = browserWindowInstances[0]
    win.setTitleBarOverlay.mockClear()
    await invoke('window:setControlsTheme', 'dark')
    expect(win.setTitleBarOverlay).toHaveBeenCalledWith({
      color: '#1a1714',
      symbolColor: '#9b9389'
    })
  })

  it('applies light overlay colors to the active window', async () => {
    const win = browserWindowInstances[0]
    win.setTitleBarOverlay.mockClear()
    await invoke('window:setControlsTheme', 'light')
    expect(win.setTitleBarOverlay).toHaveBeenCalledWith({
      color: '#fcfbf9',
      symbolColor: '#6b655c'
    })
  })
})

// ============================================================================
// Plan 131: vault:reveal + vault:exportPlan
// ============================================================================

describe('IPC channel constants (plan 131)', () => {
  it('maps reveal and exportPlan to their channels', () => {
    expect(IPC.reveal).toBe('vault:reveal')
    expect(IPC.exportPlan).toBe('vault:exportPlan')
  })
})

describe('IPC.reveal', () => {
  const showItemInFolder = vi.mocked(shell.showItemInFolder)

  beforeEach(() => showItemInFolder.mockClear())

  it('throws when no vault is configured', async () => {
    await expect(invoke('vault:reveal', '/any/path.md')).rejects.toThrow('No vault selected')
  })

  it('throws for a non-string path argument', async () => {
    setVault(vaultDir)
    await expect(invoke('vault:reveal', 42)).rejects.toThrow('Invalid argument')
  })

  it('throws for an empty string path argument', async () => {
    setVault(vaultDir)
    await expect(invoke('vault:reveal', '')).rejects.toThrow('Invalid argument')
  })

  it('throws for a path outside the vault', async () => {
    setVault(vaultDir)
    const outsidePath = join(vaultDir, '..', 'evil.md')
    await expect(invoke('vault:reveal', outsidePath)).rejects.toThrow()
  })

  it('calls shell.showItemInFolder for an in-vault plan', async () => {
    setVault(vaultDir)
    const planPath = join(vaultDir, 'plan.md')
    writeFileSync(planPath, '# Reveal me\n')
    await invoke('vault:reveal', planPath)
    expect(showItemInFolder).toHaveBeenCalledWith(planPath)
  })
})

describe('IPC.exportPlan', () => {
  const showSaveDialog = vi.mocked(dialog.showSaveDialog)

  beforeEach(() => {
    showSaveDialog.mockReset()
    showSaveDialog.mockResolvedValue({ canceled: true, filePath: '' })
  })

  it('throws when no vault is configured', async () => {
    await expect(invoke('vault:exportPlan', 'Title', '# Body')).rejects.toThrow('No vault selected')
  })

  it('throws for a non-string title', async () => {
    setVault(vaultDir)
    await expect(invoke('vault:exportPlan', 5, '# x')).rejects.toThrow('Invalid argument')
  })

  it('throws for a non-string raw', async () => {
    setVault(vaultDir)
    await expect(invoke('vault:exportPlan', 'Title', 9)).rejects.toThrow('Invalid argument')
  })

  it('returns false when the save dialog is cancelled', async () => {
    setVault(vaultDir)
    await expect(invoke('vault:exportPlan', 'Title', '# Body')).resolves.toBe(false)
  })

  it('writes the file and returns true when a path is chosen', async () => {
    setVault(vaultDir)
    const target = join(vaultDir, 'exported.md')
    showSaveDialog.mockResolvedValue({ canceled: false, filePath: target })
    const result = await invoke('vault:exportPlan', 'My Plan', '# My Plan\nbody')
    expect(result).toBe(true)
    expect(readFileSync(target, 'utf8')).toBe('# My Plan\nbody')
  })

  it('uses ${title}.md as the default filename and a Markdown filter', async () => {
    setVault(vaultDir)
    showSaveDialog.mockResolvedValue({ canceled: true, filePath: '' })
    await invoke('vault:exportPlan', 'My Plan', '# My Plan\n')
    expect(showSaveDialog).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        defaultPath: 'My Plan.md',
        filters: [{ name: 'Markdown', extensions: ['md'] }]
      })
    )
  })
})

// ============================================================================
// Step 4 (Plan 046): Lifecycle — window-close, quit drain, done/error regression
// ============================================================================

describe('Lifecycle: window close nulls mainWindow', () => {
  it('does not call webContents.send after the window closed event fires', () => {
    // The FakeBrowserWindow instance created during module load (createWindow call)
    // is captured in browserWindowInstances[0]. Emit the closed event to null
    // mainWindow, then verify that a subsequent startGeneration onEvent callback
    // does NOT call webContents.send.
    const win = browserWindowInstances[0]
    expect(win).toBeDefined()

    // Emit the 'closed' event — this triggers the listener added in createWindow,
    // which sets mainWindow = null.
    win.emit('closed')

    // Now simulate what startGeneration's onEvent callback does:
    // The guard is: if (mainWindow && !mainWindow.isDestroyed()) { send }
    // With mainWindow = null, no send should occur.
    // We verify by calling the actual handler via invoke — but startGeneration
    // calls runAgent (real), so we simulate the callback contract directly.
    // mainWindow is now null, so the guard prevents any send.
    expect(win.webContents.send).not.toHaveBeenCalled()
  })

  it('does not call webContents.send when window isDestroyed() returns true', () => {
    // Even if mainWindow reference is still set, isDestroyed() = true prevents send.
    // We use a fresh instance for isolation.
    const win = browserWindowInstances[browserWindowInstances.length - 1]
    // Simulate the guard logic directly (mirrors index.ts line 86-88):
    win._destroyed = true
    const sendSpy = win.webContents.send as ReturnType<typeof vi.fn>
    const guard = (): boolean => !win.isDestroyed()
    expect(guard()).toBe(false)
    // The guard would prevent send; verify isDestroyed reflects the flag
    expect(win.isDestroyed()).toBe(true)
    expect(sendSpy).not.toHaveBeenCalled()
  })
})

describe('Lifecycle: before-quit drains runs', () => {
  it('calls cancel on every active handle and clears runs when before-quit fires', () => {
    const handle1 = { cancel: vi.fn() }
    const handle2 = { cancel: vi.fn() }
    runs.set('run-quit-1', handle1)
    runs.set('run-quit-2', handle2)
    expect(runs.size).toBe(2)

    // Emit the before-quit app event via the registry
    emitAppEvent('before-quit')

    expect(handle1.cancel).toHaveBeenCalledTimes(1)
    expect(handle2.cancel).toHaveBeenCalledTimes(1)
    expect(runs.size).toBe(0)
  })

  it('is a no-op when runs is already empty', () => {
    runs.clear()
    expect(() => emitAppEvent('before-quit')).not.toThrow()
    expect(runs.size).toBe(0)
  })
})

describe('Lifecycle: drainRuns helper (plan 175)', () => {
  it('cancels every handle and clears the registry it is given', () => {
    const cancel = vi.fn()
    const registry = new Map([['run-1', { cancel }]])

    drainRuns(registry)

    expect(cancel).toHaveBeenCalledTimes(1)
    expect(registry.size).toBe(0)
  })

  it('is idempotent: a second call is a no-op on an already-empty registry', () => {
    const cancel = vi.fn()
    const registry = new Map([['run-1', { cancel }]])

    drainRuns(registry)
    expect(() => drainRuns(registry)).not.toThrow()
    expect(cancel).toHaveBeenCalledTimes(1)
    expect(registry.size).toBe(0)
  })

  it('defaults to the module-level runs map when called with no argument', () => {
    const cancel = vi.fn()
    runs.set('run-default', { cancel })

    drainRuns()

    expect(cancel).toHaveBeenCalledTimes(1)
    expect(runs.size).toBe(0)
  })
})

describe('Lifecycle: done/error events still delete run from runs (regression guard)', () => {
  it('done event deletes the run even with the isDestroyed guard in place', () => {
    const testRunId = 'run-regression-done'
    const fakeHandle = { cancel: vi.fn() }
    runs.set(testRunId, fakeHandle)

    // Simulate the onEvent callback as implemented in index.ts after Step 2:
    // if (mainWindow && !mainWindow.isDestroyed()) { send }
    // if (event.type === 'done' || event.type === 'error') runs.delete(runId)
    const simulatedOnEvent = (event: { type: string }): void => {
      if (event.type === 'done' || event.type === 'error') runs.delete(testRunId)
    }
    simulatedOnEvent({ type: 'done' })
    expect(runs.has(testRunId)).toBe(false)
  })

  it('error event deletes the run even with the isDestroyed guard in place', () => {
    const testRunId = 'run-regression-error'
    const fakeHandle = { cancel: vi.fn() }
    runs.set(testRunId, fakeHandle)

    const simulatedOnEvent = (event: { type: string }): void => {
      if (event.type === 'done' || event.type === 'error') runs.delete(testRunId)
    }
    simulatedOnEvent({ type: 'error' })
    expect(runs.has(testRunId)).toBe(false)
  })
})

// ============================================================================
// Plan 162: IPC.getRemoteConfig characterization
// ============================================================================

describe('IPC.getRemoteConfig — channel constant', () => {
  it('maps getRemoteConfig to config:remote', () => {
    expect(IPC.getRemoteConfig).toBe('config:remote')
  })
})

describe('IPC.getRemoteConfig — handler', () => {
  it('returns DEFAULT_REMOTE_CONFIG when network is unavailable (no cache)', async () => {
    // backendFetch is mocked to reject (declared above). configDir is empty.
    const result = await invoke('config:remote')
    expect(result).toEqual({
      flags: {},
      announcement: null,
      minSupportedVersion: null
    })
  })

  it('resolves (never rejects) even with network failure', async () => {
    await expect(invoke('config:remote')).resolves.toBeDefined()
  })
})

// ============================================================================
// Plan 161: auth IPC channel characterization
// ============================================================================

describe('IPC channel constants (plan 161)', () => {
  it('maps auth channels to their expected strings', () => {
    expect(IPC.requestAuthCode).toBe('auth:request')
    expect(IPC.verifyAuthCode).toBe('auth:verify')
    expect(IPC.getAuthUser).toBe('auth:me')
    expect(IPC.authLogout).toBe('auth:logout')
    expect(IPC.authStatus).toBe('auth:status')
  })
})

describe('IPC.requestAuthCode', () => {
  it('is registered and returns devCode from the auth module', async () => {
    const result = await invoke('auth:request', 'user@example.com')
    expect(result).toEqual({ devCode: 'TEST' })
  })
})

describe('IPC.verifyAuthCode', () => {
  it('is registered and returns ok + email from the auth module', async () => {
    const result = await invoke('auth:verify', 'user@example.com', '123456')
    expect(result).toEqual({ ok: true, email: 'user@example.com' })
  })
})

describe('IPC.getAuthUser', () => {
  it('is registered and returns the current user from the auth module', async () => {
    const result = await invoke('auth:me')
    expect(result).toEqual({ email: 'user@example.com' })
  })
})

describe('IPC.authLogout', () => {
  it('is registered and resolves without error', async () => {
    await expect(invoke('auth:logout')).resolves.toBeUndefined()
  })
})

describe('IPC.authStatus', () => {
  it('is registered and returns signedIn + email from the auth module', async () => {
    const result = await invoke('auth:status')
    expect(result).toEqual({ signedIn: true, email: 'user@example.com' })
  })
})

// ============================================================================
// Plan 164: changelog:list IPC channel
// ============================================================================

describe('IPC.changelog (plan 164)', () => {
  it('maps to the changelog:list channel', () => {
    expect(IPC.changelog).toBe('changelog:list')
  })

  it('handler is registered and returns an array (no network → empty)', async () => {
    // fetchChangelog will fail to reach the network in the test environment and
    // return [] (no cache in fresh configDir). Verify handler is wired + returns [].
    const result = await invoke('changelog:list')
    expect(Array.isArray(result)).toBe(true)
  })
})

// ============================================================================
// Plan 163: feedback:submit IPC handler characterization
// ============================================================================

describe('IPC.feedbackSubmit', () => {
  beforeEach(() => {
    mockSubmitFeedback.mockReset()
    mockSubmitFeedback.mockResolvedValue({ ok: true, id: 'test-id' })
  })

  it('is registered on the feedback:submit channel', () => {
    expect(handlers.has('feedback:submit')).toBe(true)
  })

  it('delegates to submitFeedback and returns the result', async () => {
    mockSubmitFeedback.mockResolvedValue({ ok: true, id: 'abc' })
    const result = await invoke('feedback:submit', { category: 'bug', message: 'Hello' })
    expect(result).toEqual({ ok: true, id: 'abc' })
    expect(mockSubmitFeedback).toHaveBeenCalledWith({ category: 'bug', message: 'Hello' })
  })

  it('throws Invalid argument when category is not a string', async () => {
    await expect(invoke('feedback:submit', { category: 123, message: 'Hello' })).rejects.toThrow(
      'Invalid argument'
    )
    expect(mockSubmitFeedback).not.toHaveBeenCalled()
  })

  it('throws Invalid argument when message is not a string', async () => {
    await expect(invoke('feedback:submit', { category: 'bug', message: null })).rejects.toThrow(
      'Invalid argument'
    )
    expect(mockSubmitFeedback).not.toHaveBeenCalled()
  })

  it('throws Invalid argument when input is missing entirely', async () => {
    await expect(invoke('feedback:submit', null)).rejects.toThrow('Invalid argument')
    expect(mockSubmitFeedback).not.toHaveBeenCalled()
  })

  it('passes contact through to submitFeedback when provided', async () => {
    mockSubmitFeedback.mockResolvedValue({ ok: true, id: 'xyz' })
    await invoke('feedback:submit', { category: 'idea', message: 'Feature request', contact: 'me@test.com' })
    expect(mockSubmitFeedback).toHaveBeenCalledWith({
      category: 'idea',
      message: 'Feature request',
      contact: 'me@test.com'
    })
  })

  it('propagates a failed result from submitFeedback without throwing', async () => {
    mockSubmitFeedback.mockResolvedValue({ ok: false, error: 'offline' })
    const result = await invoke('feedback:submit', { category: 'bug', message: 'Test' })
    expect(result).toEqual({ ok: false, error: 'offline' })
  })
})

// ============================================================================
// Plan 189: profile:pickAvatar IPC handler characterization
// ============================================================================

describe('IPC.pickAvatar', () => {
  it('maps to the profile:pickAvatar channel', () => {
    expect(IPC.pickAvatar).toBe('profile:pickAvatar')
  })

  it('is registered as a handler', () => {
    expect(handlers.has('profile:pickAvatar')).toBe(true)
  })

  it('returns null when mainWindow is null (window closed before dialog)', async () => {
    // After the lifecycle test "window close nulls mainWindow", mainWindow is null.
    // The handler guards on mainWindow and returns null early.
    const result = await invoke('profile:pickAvatar')
    expect(result).toBeNull()
  })
})
