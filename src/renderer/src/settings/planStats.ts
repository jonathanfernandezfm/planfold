import type { VaultEntry } from '@shared/ipc'

export interface PlanStats {
  total: number
  /** status (lowercased) -> count, e.g. { todo: 3, doing: 1, done: 5 } */
  byStatus: Record<string, number>
  /** folder -> count; root plans grouped under '' */
  byFolder: Record<string, number>
  /** distinct folder count (excluding the implicit root '') */
  folderCount: number
}

export function computePlanStats(entries: VaultEntry[]): PlanStats {
  const byStatus: Record<string, number> = {}
  const byFolder: Record<string, number> = {}
  for (const e of entries) {
    const status = (e.status || 'unknown').toLowerCase()
    byStatus[status] = (byStatus[status] ?? 0) + 1
    byFolder[e.folder] = (byFolder[e.folder] ?? 0) + 1
  }
  const folderCount = Object.keys(byFolder).filter((f) => f !== '').length
  return { total: entries.length, byStatus, byFolder, folderCount }
}

/** Ordered status rows for display: known statuses first, then the rest. */
export const STATUS_ORDER = ['todo', 'doing', 'done'] as const

export function orderedStatuses(byStatus: Record<string, number>): [string, number][] {
  const known = STATUS_ORDER.filter((s) => byStatus[s] != null).map(
    (s) => [s, byStatus[s]] as [string, number]
  )
  const extra = Object.entries(byStatus)
    .filter(([s]) => !STATUS_ORDER.includes(s as (typeof STATUS_ORDER)[number]))
    .sort((a, b) => a[0].localeCompare(b[0]))
  return [...known, ...extra]
}
