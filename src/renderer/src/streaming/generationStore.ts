/**
 * Module-level multi-run generation store.
 *
 * Supports multiple concurrent plan generations keyed by plan path. Each run
 * has its own slot; starting plan B never disposes or cancels plan A's run.
 *
 * Follows the useSyncExternalStore pattern used by useSettings.ts.
 *
 * Fast-event safety (mirrors useGeneration.ts reasoning): startGeneration is
 * awaited AFTER installing the shared IPC listener, so events emitted by the
 * backend before the promise resolves are not lost. During the async gap we
 * track a "pending" slot by path; once the runId arrives we bind it and replay
 * any buffered events.
 */
import type { Activity, AgentEvent, GenerateRequest } from '@shared/agent'

export type GenStatus = 'idle' | 'drafting' | 'done' | 'error'

export interface RunSlot {
  /** The plan path this run belongs to. */
  path: string
  /** Stable runId assigned by the main process after startGeneration resolves. */
  runId: string | null
  status: GenStatus
  raw: string
  thinking: string
  activities: Activity[]
}

// ---------- Module-level state -------------------------------------------------

/** Map from plan path → active RunSlot. Only paths with an active/recent run are present. */
let slots: Map<string, RunSlot> = new Map()
const storeListeners = new Set<() => void>()

function notify(): void {
  for (const l of storeListeners) l()
}

function getSlots(): Map<string, RunSlot> {
  return slots
}

function subscribe(cb: () => void): () => void {
  storeListeners.add(cb)
  return () => storeListeners.delete(cb)
}

// ---------- Per-IPC subscription -----------------------------------------------

/**
 * A single shared onAgentEvent subscription (registered once, lazily) that
 * routes incoming events to the correct slot by runId.
 */
let sharedUnsubscribe: (() => void) | null = null

/** Map from runId → path, so we can route events to the right slot. */
const runIdToPath = new Map<string, string>()

/**
 * Paths whose startGeneration call is still in-flight (runId not yet known).
 * Events for unknown runIds are queued per path until the runId resolves.
 * Key = path, value = buffered events.
 */
const pendingBuffers = new Map<string, Array<{ runId: string; event: AgentEvent }>>()

function ensureSharedSubscription(): void {
  if (sharedUnsubscribe) return
  sharedUnsubscribe = window.planfold.onAgentEvent(({ runId, event }) => {
    const path = runIdToPath.get(runId)
    if (path) {
      // Known runId: route directly.
      applyEvent(path, runId, event)
    } else {
      // Unknown runId: buffer for any pending path that is awaiting its runId.
      // In practice only one path (or very few) is in this state at a time.
      for (const [pendingPath] of pendingBuffers) {
        const buf = pendingBuffers.get(pendingPath)!
        buf.push({ runId, event })
      }
    }
  })
}

/** @internal — for tests only */
export function _resetStore(): void {
  sharedUnsubscribe?.()
  sharedUnsubscribe = null
  slots = new Map()
  runIdToPath.clear()
  pendingBuffers.clear()
  storeListeners.clear()
  notify()
}

// ---------- Mutations ----------------------------------------------------------

function applyEvent(path: string, runId: string, event: AgentEvent): void {
  const slot = slots.get(path)
  if (!slot || slot.runId !== runId) return

  let next: RunSlot
  if (event.type === 'text') {
    next = { ...slot, raw: slot.raw + event.text }
  } else if (event.type === 'thinking') {
    next = { ...slot, thinking: slot.thinking + event.text }
  } else if (event.type === 'activity') {
    next = { ...slot, activities: [...slot.activities, event.activity] }
  } else if (event.type === 'done') {
    next = { ...slot, status: 'done' }
    runIdToPath.delete(runId)
  } else if (event.type === 'error') {
    next = { ...slot, status: 'error' }
    runIdToPath.delete(runId)
  } else {
    return
  }

  slots = new Map(slots)
  slots.set(path, next)
  notify()
}

/**
 * Start a generation for the given plan path. Returns the runId. Does NOT
 * cancel any existing run for another path. If the same path already has an
 * active run it is replaced (cancel the old one first).
 */
async function startRun(path: string, req: GenerateRequest): Promise<string> {
  ensureSharedSubscription()

  // If there's an existing run for this same path, cancel it first.
  const existing = slots.get(path)
  if (existing?.runId && existing.status === 'drafting') {
    runIdToPath.delete(existing.runId)
    window.planfold.cancelGeneration(existing.runId).catch(() => {})
  }

  // Register a pending buffer BEFORE calling startGeneration so fast events
  // (arriving before the runId is known) are captured.
  pendingBuffers.set(path, [])

  // Reset this slot to drafting.
  const initialSlot: RunSlot = {
    path,
    runId: null,
    status: 'drafting',
    raw: '',
    thinking: '',
    activities: []
  }
  slots = new Map(slots)
  slots.set(path, initialSlot)
  notify()

  let runId: string
  try {
    runId = await window.planfold.startGeneration(req)
  } catch (err) {
    // Start failed: reset slot to idle and clear pending buffer.
    pendingBuffers.delete(path)
    slots = new Map(slots)
    const s = slots.get(path)
    if (s && s.runId === null && s.status === 'drafting') {
      slots.set(path, { ...s, status: 'idle' })
    }
    notify()
    throw err
  }

  // Wire runId into slot and routing map, then replay buffered events.
  runIdToPath.set(runId, path)
  slots = new Map(slots)
  const s = slots.get(path)
  if (s) {
    slots.set(path, { ...s, runId })
  }

  // Replay buffered events that arrived with this runId before we resolved.
  const buffered = pendingBuffers.get(path) ?? []
  pendingBuffers.delete(path)
  for (const { runId: evRunId, event } of buffered) {
    if (evRunId === runId) {
      applyEvent(path, runId, event)
    }
  }

  notify()
  return runId
}

/**
 * Cancel the active run for a path (if any). Clears the slot to idle.
 */
function cancelRun(path: string): void {
  const slot = slots.get(path)
  if (!slot) return
  if (slot.runId) {
    runIdToPath.delete(slot.runId)
    window.planfold.cancelGeneration(slot.runId).catch(() => {})
  }
  pendingBuffers.delete(path)
  slots = new Map(slots)
  slots.set(path, { ...slot, runId: null, status: 'idle', raw: '', thinking: '', activities: [] })
  notify()
}

/**
 * Remove a completed/errored slot for a path (call after the save effect has handled it).
 */
function clearSlot(path: string): void {
  if (!slots.has(path)) return
  slots = new Map(slots)
  slots.delete(path)
  notify()
}

/**
 * Update slot path when a plan is renamed/moved (keeps the run associated with the new path).
 */
function renameSlot(oldPath: string, newPath: string): void {
  const slot = slots.get(oldPath)
  if (!slot) return
  slots = new Map(slots)
  slots.delete(oldPath)
  slots.set(newPath, { ...slot, path: newPath })
  if (slot.runId) {
    runIdToPath.set(slot.runId, newPath)
  }
  notify()
}

// ---------- Public API --------------------------------------------------------

export const generationStore = {
  subscribe,
  getSlots,
  startRun,
  cancelRun,
  clearSlot,
  renameSlot
}
