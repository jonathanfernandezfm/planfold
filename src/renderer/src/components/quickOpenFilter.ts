import type { VaultEntry } from '@shared/ipc'

export interface QuickOpenItem {
  path: string
  title: string
  folder: string
}

/** Subsequence (fuzzy) match of `query` against `title` (case-insensitive). */
export function fuzzyMatch(query: string, title: string): boolean {
  const q = query.toLowerCase()
  const t = title.toLowerCase()
  let i = 0
  for (const ch of t) {
    if (i < q.length && ch === q[i]) i++
  }
  return i === q.length
}

/** Higher is better; -1 means no match. Prefix > word-start > substring > fuzzy. */
export function scoreMatch(query: string, title: string): number {
  const q = query.toLowerCase()
  const t = title.toLowerCase()
  if (t.startsWith(q)) return 100
  const idx = t.indexOf(q)
  if (idx === 0) return 100
  if (idx > 0) return /\s/.test(t[idx - 1]) ? 70 : 40
  return fuzzyMatch(q, t) ? 10 : -1
}

/** Filter + rank entries by a query. Empty query returns all, original order. */
export function filterPlans(entries: VaultEntry[], query: string): QuickOpenItem[] {
  const items = entries.map((e) => ({ path: e.path, title: e.title, folder: e.folder }))
  const q = query.trim()
  if (!q) return items
  const scored = items
    .map((it) => ({ it, score: scoreMatch(q, it.title) }))
    .filter((s) => s.score >= 0)
    .sort((a, b) => b.score - a.score || a.it.title.localeCompare(b.it.title))
  return scored.map((s) => s.it)
}
