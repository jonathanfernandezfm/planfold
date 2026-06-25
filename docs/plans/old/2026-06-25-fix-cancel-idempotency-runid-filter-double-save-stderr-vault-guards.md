# Fix: Cancel Idempotency, RunId Filter, Double-Save Guard, Stderr, Vault Guards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix 6 critical/important bugs found in code review of Plan 3 (agent streaming + live activity): cancel emitting spurious `done`, stale `done` from cancelled run killing next generation, double-save race, silent stderr, missing vault guards.

**Architecture:** Each fix is surgical and isolated to one file. No new files are needed. Fixes address IPC lifecycle (runner.ts), renderer state management (useGeneration.ts, App.tsx), and security/correctness in main process IPC handlers (index.ts). The `settled` flag in runner.ts is the foundation that makes C1+I1 correct; the runId filter in useGeneration.ts (C2+I5) then becomes a belt-and-suspenders defense.

**Tech Stack:** Electron 34, React 19, TypeScript 5, Vitest 3, @testing-library/react

---

## File Map

| File                                               | Change                                                                                                         |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `src/main/agent/runner.ts`                         | Add `settled` flag (C1+I1), stderr buffering + non-zero exit emits error (I2)                                  |
| `src/renderer/src/streaming/useGeneration.ts`      | Subscribe after `startGeneration` resolves, filter by `runId` (C2+I5), reset raw/activities in `cancel()` (I6) |
| `src/renderer/src/App.tsx`                         | Add `savingRef` guard against double-save (C3)                                                                 |
| `src/main/index.ts`                                | Validate `contextDir` inside vault (I3), assert inside vault for `savePlan` path (I4)                          |
| `src/main/agent/runner.test.ts`                    | Update test: non-zero close now emits `error`, not `done`. Add cancelled path test.                            |
| `src/renderer/src/streaming/useGeneration.test.ts` | Add test: stale runId events are filtered                                                                      |

---

## Task 1: Fix runner.ts — `settled` flag + stderr buffering (C1, I1, I2)

**Files:**

- Modify: `src/main/agent/runner.ts`

**What this fixes:**

- C1/I1: `child.kill()` triggers `close`, which currently always emits `{ type: 'done', ok: false }`. A `settled` flag prevents the `close` handler from firing after cancel.
- I2: stderr is silently discarded. Non-zero exits should emit `{ type: 'error', message: 'Exit N: <stderr>' }` instead of `{ type: 'done', ok: false }`.

- [ ] **Step 1: Read the current runner.ts**

Path: `src/main/agent/runner.ts` (already read above — content is 58 lines, confirmed).

- [ ] **Step 2: Replace runner.ts with the fixed version**

Replace the entire `src/main/agent/runner.ts` with:

```ts
import { spawn as nodeSpawn } from 'child_process'
import { join } from 'path'
import type { AgentEvent, GenerateRequest } from '../../shared/agent'
import { createLineBuffer } from './line-buffer'
import { mapClaudeEvent } from './map'

export interface AgentHandle {
  cancel(): void
}

export interface RunnerDeps {
  spawn?: typeof nodeSpawn
  contractPath?: string
}

export function runAgent(
  req: GenerateRequest,
  onEvent: (event: AgentEvent) => void,
  deps: RunnerDeps = {}
): AgentHandle {
  const spawn = deps.spawn ?? nodeSpawn
  const contractPath = deps.contractPath ?? join(__dirname, 'plan-contract.md')

  const args = [
    '-p',
    req.task,
    '--output-format',
    'stream-json',
    '--verbose',
    '--include-partial-messages',
    '--permission-mode',
    'dontAsk',
    '--allowedTools',
    'Read,Grep,Glob',
    '--append-system-prompt-file',
    contractPath
  ]

  const child = spawn('claude', args, { cwd: req.contextDir ?? process.cwd() })
  const buffer = createLineBuffer()

  let settled = false
  let stderrBuf = ''

  const settle = (event: AgentEvent): void => {
    if (settled) return
    settled = true
    onEvent(event)
  }

  const handleLines = (lines: string[]): void => {
    for (const line of lines) {
      let json: unknown
      try {
        json = JSON.parse(line)
      } catch {
        continue
      }
      for (const event of mapClaudeEvent(json)) onEvent(event)
    }
  }

  child.stdout?.setEncoding('utf8')
  child.stdout?.on('data', (chunk: string) => handleLines(buffer.push(chunk)))

  child.stderr?.setEncoding('utf8')
  child.stderr?.on('data', (chunk: string) => {
    stderrBuf += chunk
  })

  child.on('close', (code: number | null) => {
    handleLines(buffer.flush())
    if (code === 0) {
      settle({ type: 'done', ok: true })
    } else {
      const errMsg = stderrBuf.trim() ? `Exit ${code}: ${stderrBuf.trim()}` : `Exit ${code}`
      settle({ type: 'error', message: errMsg })
    }
  })

  child.on('error', (err: Error) => settle({ type: 'error', message: err.message }))

  return {
    cancel: () => {
      settled = true
      child.kill()
    }
  }
}
```

---

## Task 2: Update runner.test.ts (C1, I1, I2)

**Files:**

- Modify: `src/main/agent/runner.test.ts`

**What this fixes:** The existing test `'streams text + activity events then a done event on close'` drives `close` with code 0, which is the non-cancelled path — it still emits `done`. But there's now a new behavior: `close` with non-zero code emits `error`, and cancel prevents any terminal event. Add tests for those two new paths. Also, the existing `error` test must still work (process-error event still emits `error` via `settle`).

- [ ] **Step 1: Read runner.test.ts**

Path: `src/main/agent/runner.test.ts` (already read — 73 lines).

- [ ] **Step 2: Add two new test cases**

Add these two `it` blocks inside the existing `describe('runAgent', ...)` block, after the existing `'emits an error event when the process errors'` test:

```ts
it('emits error with exit code when process exits non-zero', () => {
  const child = fakeChild()
  const spawn = vi.fn().mockReturnValue(child)
  const events: AgentEvent[] = []
  runAgent({ task: 'T' }, (e) => events.push(e), { spawn: spawn as never, contractPath: '/c.md' })
  child.emit('close', 1)
  expect(events).toEqual([{ type: 'error', message: 'Exit 1' }])
})

it('emits nothing after cancel()', () => {
  const child = fakeChild()
  const spawn = vi.fn().mockReturnValue(child)
  const events: AgentEvent[] = []
  const handle = runAgent({ task: 'T' }, (e) => events.push(e), {
    spawn: spawn as never,
    contractPath: '/c.md'
  })
  handle.cancel()
  child.emit('close', null) // kill() triggers close with null
  expect(events).toHaveLength(0)
  expect(child.kill).toHaveBeenCalledOnce()
})
```

Note: `fakeChild` does not have a `stderr` property. The runner code accesses `child.stderr?.setEncoding` and `child.stderr?.on` using optional chaining, so a missing `stderr` is safe. No change to `fakeChild` is needed.

- [ ] **Step 3: Run only runner tests**

```
cd E:\development\projects\planfold && npx vitest run src/main/agent/runner.test.ts
```

Expected: all tests pass (original 3 + 2 new = 5 total).

---

## Task 3: Fix useGeneration.ts — runId filter + cancel reset (C2, I5, I6)

**Files:**

- Modify: `src/renderer/src/streaming/useGeneration.ts`

**What this fixes:**

- C2/I5: `onAgentEvent` is subscribed before `startGeneration` resolves, so `runId` isn't yet known. A stale `done` from a cancelled run-1 arrives before run-2 even starts, and the listener has no runId check to reject it. Fix: subscribe after `startGeneration` resolves, then filter by `runId`.
- I6: `cancel()` leaves stale `raw` and `activities` visible. Fix: reset them in `cancel()`.

- [ ] **Step 1: Replace useGeneration.ts with the fixed version**

Replace the entire `src/renderer/src/streaming/useGeneration.ts` with:

```ts
import { useCallback, useRef, useState } from 'react'
import type { Activity, AgentEvent, GenerateRequest } from '@shared/agent'

export type GenStatus = 'idle' | 'drafting' | 'done' | 'error'

export interface GenerationState {
  raw: string
  activities: Activity[]
  status: GenStatus
  start: (req: GenerateRequest) => Promise<void>
  cancel: () => void
}

export function useGeneration(): GenerationState {
  const [raw, setRaw] = useState('')
  const [activities, setActivities] = useState<Activity[]>([])
  const [status, setStatus] = useState<GenStatus>('idle')
  const runIdRef = useRef<string | null>(null)
  const unsubRef = useRef<(() => void) | null>(null)

  const cleanup = useCallback((): void => {
    unsubRef.current?.()
    unsubRef.current = null
  }, [])

  const apply = useCallback(
    (event: AgentEvent): void => {
      if (event.type === 'text') setRaw((r) => r + event.text)
      else if (event.type === 'activity') setActivities((a) => [...a, event.activity])
      else if (event.type === 'done') {
        setStatus('done')
        cleanup()
      } else if (event.type === 'error') {
        setStatus('error')
        cleanup()
      }
    },
    [cleanup]
  )

  const start = useCallback(
    async (req: GenerateRequest): Promise<void> => {
      setRaw('')
      setActivities([])
      setStatus('drafting')
      const currentRunId = await window.planfold.startGeneration(req)
      runIdRef.current = currentRunId
      unsubRef.current = window.planfold.onAgentEvent((msg) => {
        if (msg.runId !== currentRunId) return
        apply(msg.event)
      })
    },
    [apply]
  )

  const cancel = useCallback((): void => {
    if (runIdRef.current) window.planfold.cancelGeneration(runIdRef.current)
    runIdRef.current = null
    setRaw('')
    setActivities([])
    setStatus('idle')
    cleanup()
  }, [cleanup])

  return { raw, activities, status, start, cancel }
}
```

---

## Task 4: Update useGeneration.test.ts (C2, I5, I6)

**Files:**

- Modify: `src/renderer/src/streaming/useGeneration.test.ts`

**What this fixes:** The existing test now needs to work with the new subscription timing (subscribe after `startGeneration` resolves). The existing test already uses `await act(async () => { await result.current.start(...) })`, so the subscription will have been created by the time `emit` is called. The test is already passing `runId: 'run-1'` which matches the mock `startGeneration` return value. Add a test for stale runId filtering and a test for `cancel()` clearing state.

- [ ] **Step 1: Read useGeneration.test.ts**

Path: `src/renderer/src/streaming/useGeneration.test.ts` (already read — 41 lines).

- [ ] **Step 2: Add two new test cases**

Append these two `it` blocks inside the existing `describe('useGeneration', ...)` block:

```ts
it('ignores events for a different runId', async () => {
  const { result } = renderHook(() => useGeneration())

  await act(async () => {
    await result.current.start({ task: 'plan it' })
  })

  act(() => {
    emit({ runId: 'run-99', event: { type: 'text', text: 'stale text' } })
    emit({ runId: 'run-99', event: { type: 'done', ok: false } })
  })

  expect(result.current.raw).toBe('')
  expect(result.current.status).toBe('drafting')
})

it('cancel() resets raw and activities to empty', async () => {
  const { result } = renderHook(() => useGeneration())

  await act(async () => {
    await result.current.start({ task: 'plan it' })
  })

  act(() => {
    emit({ runId: 'run-1', event: { type: 'text', text: '# Hello' } })
    emit({
      runId: 'run-1',
      event: { type: 'activity', activity: { tool: 'Read', kind: 'read', detail: 'f.ts' } }
    })
  })
  expect(result.current.raw).toBe('# Hello')
  expect(result.current.activities).toHaveLength(1)

  act(() => result.current.cancel())

  expect(result.current.raw).toBe('')
  expect(result.current.activities).toHaveLength(0)
  expect(result.current.status).toBe('idle')
})
```

- [ ] **Step 3: Run only useGeneration tests**

```
cd E:\development\projects\planfold && npx vitest run src/renderer/src/streaming/useGeneration.test.ts
```

Expected: all tests pass (original 1 + 2 new = 3 total).

---

## Task 5: Fix App.tsx — double-save guard (C3)

**Files:**

- Modify: `src/renderer/src/App.tsx`

**What this fixes:** The `useEffect` watching `gen.status === 'done'` has no in-flight guard. Re-renders before `setMode('view')` completes can trigger a second call to `savePlan`, creating a duplicate file. A `savingRef` prevents re-entry.

- [ ] **Step 1: Add `useRef` to the import and add `savingRef`**

In `src/renderer/src/App.tsx`, change line 1:

```ts
import { useCallback, useEffect, useRef, useState } from 'react'
```

Then, after `const gen = useGeneration()` (line 23), add:

```ts
const savingRef = useRef(false)
```

- [ ] **Step 2: Update the auto-save useEffect**

Replace the existing auto-save `useEffect` (lines 37–46):

```ts
// when a streaming run finishes, save it to the vault and open it
useEffect(() => {
  if (mode !== 'stream' || gen.status !== 'done') return
  const title = titleFromRaw(gen.raw, task || 'Untitled plan')
  window.planfold.savePlan(title, gen.raw).then(async (path) => {
    await refresh()
    setSelectedPath(path)
    setRaw(gen.raw)
    setMode('view')
  })
}, [mode, gen.status, gen.raw, task, refresh])
```

with:

```ts
// when a streaming run finishes, save it to the vault and open it
useEffect(() => {
  if (mode !== 'stream' || gen.status !== 'done' || savingRef.current) return
  savingRef.current = true
  const title = titleFromRaw(gen.raw, task || 'Untitled plan')
  window.planfold.savePlan(title, gen.raw).then(async (path) => {
    savingRef.current = false
    await refresh()
    setSelectedPath(path)
    setRaw(gen.raw)
    setMode('view')
  })
}, [mode, gen.status, gen.raw, task, refresh])
```

---

## Task 6: Fix main/index.ts — vault guards (I3, I4)

**Files:**

- Modify: `src/main/index.ts`

**What this fixes:**

- I3: `startGeneration` accepts `req.contextDir` from the renderer (untrusted) without validating it is inside the vault.
- I4: `savePlan` derives a path with `uniquePlanPath` (which always generates vault-relative paths) but doesn't call `assertInsideVault` for consistency and belt-and-suspenders safety.

- [ ] **Step 1: Fix `startGeneration` to validate `contextDir`**

Replace the `startGeneration` handler in `src/main/index.ts` (lines 65–73):

```ts
ipcMain.handle(IPC.startGeneration, (_event, req: GenerateRequest) => {
  const runId = `run-${++runCounter}`
  const handle = runAgent(req, (event) => {
    mainWindow?.webContents.send(IPC.agentEvent, { runId, event })
    if (event.type === 'done' || event.type === 'error') runs.delete(runId)
  })
  runs.set(runId, handle)
  return runId
})
```

with:

```ts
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
```

- [ ] **Step 2: Fix `savePlan` to assert path inside vault**

Replace the `savePlan` handler in `src/main/index.ts` (lines 80–86):

```ts
ipcMain.handle(IPC.savePlan, async (_event, title: string, raw: string) => {
  const dir = await readVaultDir(configPath())
  if (!dir) throw new Error('No vault selected')
  const path = await uniquePlanPath(dir, title)
  await writePlan(path, raw)
  return path
})
```

with:

```ts
ipcMain.handle(IPC.savePlan, async (_event, title: string, raw: string) => {
  const dir = await readVaultDir(configPath())
  if (!dir) throw new Error('No vault selected')
  const path = await uniquePlanPath(dir, title)
  assertInsideVault(dir, path)
  await writePlan(path, raw)
  return path
})
```

---

## Task 7: Run all tests and typecheck

**Files:** None (verification only)

- [ ] **Step 1: Run full test suite**

```
cd E:\development\projects\planfold && npm test
```

Expected output: `71 passed` (original) plus the 4 new tests from Tasks 2 and 4 = `75 passed`. All green.

- [ ] **Step 2: Run typecheck**

```
cd E:\development\projects\planfold && npm run typecheck
```

Expected: No errors.

---

## Task 8: Commit

- [ ] **Step 1: Stage all changed files**

```bash
git add src/main/agent/runner.ts src/main/agent/runner.test.ts src/renderer/src/streaming/useGeneration.ts src/renderer/src/streaming/useGeneration.test.ts src/renderer/src/App.tsx src/main/index.ts
```

- [ ] **Step 2: Commit**

```bash
git commit -m "fix(agent): cancel idempotency, runId filter, double-save guard, stderr, vault guards"
```

Expected: commit succeeds with the 6 changed files.

---

## Self-Review

**Spec coverage:**

- C1 + I1 (spurious `done` after cancel) → Task 1 (`settled` flag + cancel sets `settled = true` before `kill()`)
- C2 + I5 (stale `done` from cancelled run kills next generation) → Task 3 (subscribe after `startGeneration`, filter by `runId`)
- C3 (double-save) → Task 5 (`savingRef` guard)
- I2 (stderr silently discarded) → Task 1 (stderr buffer + non-zero exit emits `error` with message)
- I3 (contextDir not validated) → Task 6 (`assertInsideVault` before `runAgent`)
- I4 (savePlan missing assertInsideVault) → Task 6 (`assertInsideVault` after `uniquePlanPath`)
- I6 (cancel leaves stale raw/activities) → Task 3 (`setRaw('')`, `setActivities([])` in `cancel()`)

All 6 findings covered. No gaps.

**Placeholder scan:** No "TBD", "TODO", "implement later", "fill in details", "add appropriate error handling", or "similar to Task N" found. All code steps are complete.

**Type consistency:**

- `settle` is called with `AgentEvent` union members (`{ type: 'done', ok: true }`, `{ type: 'error', message: string }`) — matches `AgentEvent` type in `src/shared/agent.ts`.
- `runIdRef.current` is `string | null` — `currentRunId` from `startGeneration` is `string` — filter `msg.runId !== currentRunId` is valid (comparing `string` to `string`).
- `savingRef` is `useRef(false)` → `MutableRefObject<boolean>` — `.current` is `boolean`, used correctly.
- `assertInsideVault(dir, path)` — `dir` is `string` (from `readVaultDir` which returns `string | null`, but `if (!dir) throw` already guards). Signature: `assertInsideVault(vaultDir: string, filePath: string): void`. Types match.
