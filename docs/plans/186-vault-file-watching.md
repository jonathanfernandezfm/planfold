# 186 — Watch the vault directory and auto-refresh on external file changes

**Planned at:** `7980b54`
**Priority:** P2 | **Effort:** M

---

## Problem

The app loads the vault plan list once on startup (and on explicit user actions),
but never updates when files are added, removed, or renamed in the vault directory
by an external tool (e.g. the CLI, a file manager, git, a sync service). The user
must manually trigger a refresh action to see the changes.

---

## Current state (drift check)

| File | Location | Notes |
|---|---|---|
| `src/main/index.ts` | `app.whenReady` block (lines 291–305) | No fs watcher created; `readVaultDir` called only in handlers |
| `src/shared/ipc.ts` | `IPC` const (lines 93–131), `PlanfoldApi` interface (lines 53–91) | No `vaultChanged` channel or `onVaultChanged` method |
| `src/preload/index.ts` | `api` object (lines 6–48) | No `onVaultChanged` implementation |
| `src/renderer/src/App.tsx` | `refresh` callback (~line 170), startup effect (~line 211) | No subscription to vault-changed events |

Run `git diff 7980b54..HEAD -- src/main/index.ts src/shared/ipc.ts src/preload/index.ts src/renderer/src/App.tsx` before starting.

---

## Implementation steps

### 1. Create `src/main/vault-watcher.ts`

Export `watchVault(dir: string, onChange: () => void): () => void`.

- Use `fs.watch(dir, { recursive: true }, ...)` (recursive is supported on
  Windows and macOS; see Maintenance note for Linux caveat).
- Debounce events with ~200 ms so a burst of OS events triggers a single
  `onChange` call.
- Wrap the `fs.watch` call in `try/catch`; on failure log the error and return a
  no-op disposer — the feature degrades gracefully.
- The returned disposer closes the watcher and clears any pending debounce timer.

### 2. Add `IPC.vaultChanged` and `onVaultChanged` to `src/shared/ipc.ts`

- Add `vaultChanged: 'vault:changed'` to the `IPC` map.
- Add `onVaultChanged(callback: () => void): () => void` to the `PlanfoldApi`
  interface.

### 3. Wire the watcher in `src/main/index.ts`

- Declare a module-level `let vaultWatcher: (() => void) | null = null`.
- Add a `startVaultWatch()` helper that:
  1. Calls the existing disposer if `vaultWatcher` is non-null.
  2. Reads the current vault dir via `readVaultDir(configPath())`.
  3. If a dir is present, calls `watchVault(dir, () => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(IPC.vaultChanged) })` and stores the disposer.
- Call `startVaultWatch()` after `createWindow()` inside `app.whenReady`.
- Call `startVaultWatch()` again at the end of the `pickVault` handler after
  `writeVaultDir` (so switching vaults re-targets the watcher).
- Dispose the watcher on `before-quit` (alongside `drainRuns()`) and on
  `window-all-closed` (alongside `drainRuns()`).

### 4. Implement `onVaultChanged` in `src/preload/index.ts`

Mirror the existing `onAgentEvent` pattern:
```ts
onVaultChanged: (callback) => {
  const listener = (): void => callback()
  ipcRenderer.on(IPC.vaultChanged, listener)
  return () => ipcRenderer.removeListener(IPC.vaultChanged, listener)
}
```

### 5. Subscribe in `src/renderer/src/App.tsx`

Add a `useEffect` after the existing startup vault effect:
```ts
useEffect(() => {
  const off = window.planfold.onVaultChanged(() => { void refresh() })
  return off
}, [refresh])
```

---

## Out of scope

- Linux support for `{ recursive: true }` (not supported by the kernel; the
  feature degrades to a no-op on Linux — see Maintenance note).
- Watching individual files for content changes (plan-editor writes already call
  `refresh()` explicitly via `flushWrites`).
- Throttling IPC messages for very high-frequency vault directories.

---

## Verification

```
pnpm typecheck   # must exit 0
pnpm test        # must exit 0 (including the new vault-watcher test)
```

---

## Test plan

**File:** `src/main/vault-watcher.test.ts` (node env, real OS temp dir)

1. Create a real temp dir.
2. Start `watchVault` against it.
3. Write a new `.md` file into the dir.
4. Poll (up to 2 s) until `onChange` has been called at least once; assert ≥ 1 call.
5. Assert debounce: write multiple files in quick succession, then wait for quiet;
   assert `onChange` call count is far less than the file count.
6. Call the disposer.
7. Write another file.
8. Wait 500 ms; assert `onChange` call count has not increased.

The test uses a flat (non-recursive) temp dir for stability, exercising the same
debounce + disposer logic without relying on OS recursive-watch reliability in CI.

**IPC characterization updates:** `src/shared/ipc.test.ts` — add `vaultChanged`
to the key-existence check and the namespace test; add `onVaultChanged` to the
`EXPECTED_API_METHODS` array and adjust the total invoke-channel count.

---

## Maintenance note

`fs.watch` with `{ recursive: true }` is **not supported on Linux** — Node.js
will throw `Error [ERR_FEATURE_UNAVAILABLE_ON_PLATFORM]`. The `try/catch` in
`watchVault` silently returns a no-op disposer in that case, so the app starts
normally on Linux but does not auto-refresh. A future plan could add inotify
support via `chokidar` for Linux users.
