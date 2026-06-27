import { describe, it, expect } from 'vitest'
import { computePlanStats, orderedStatuses } from './planStats'

describe('computePlanStats', () => {
  it('returns zero stats for empty input', () => {
    const s = computePlanStats([])
    expect(s).toEqual({ total: 0, byStatus: {}, byFolder: {}, folderCount: 0 })
  })

  it('aggregates status and folder counts', () => {
    const s = computePlanStats([
      { path: 'a', relPath: 'a.md', folder: '', title: 'A', status: 'done' },
      { path: 'b', relPath: 'x/b.md', folder: 'x', title: 'B', status: 'Doing' },
      { path: 'c', relPath: 'x/c.md', folder: 'x', title: 'C', status: 'todo' }
    ])
    expect(s.total).toBe(3)
    expect(s.byStatus).toEqual({ done: 1, doing: 1, todo: 1 })
    expect(s.byFolder).toEqual({ '': 1, x: 2 })
    expect(s.folderCount).toBe(1)
  })

  it('lowercases mixed-case statuses', () => {
    const s = computePlanStats([
      { path: 'a', relPath: 'a.md', folder: '', title: 'A', status: 'DONE' },
      { path: 'b', relPath: 'b.md', folder: '', title: 'B', status: 'Done' }
    ])
    expect(s.byStatus).toEqual({ done: 2 })
  })

  it('treats missing/empty status as unknown', () => {
    const s = computePlanStats([
      { path: 'a', relPath: 'a.md', folder: '', title: 'A', status: '' }
    ])
    expect(s.byStatus).toEqual({ unknown: 1 })
  })

  it('excludes root folder from folderCount', () => {
    const s = computePlanStats([
      { path: 'a', relPath: 'a.md', folder: '', title: 'A', status: 'todo' },
      { path: 'b', relPath: 'x/b.md', folder: 'x', title: 'B', status: 'todo' },
      { path: 'c', relPath: 'y/c.md', folder: 'y', title: 'C', status: 'todo' }
    ])
    expect(s.folderCount).toBe(2)
  })
})

describe('orderedStatuses', () => {
  it('puts todo/doing/done first, then extras alphabetically', () => {
    const result = orderedStatuses({ done: 5, blocked: 2, todo: 3, doing: 1, archive: 1 })
    expect(result).toEqual([
      ['todo', 3],
      ['doing', 1],
      ['done', 5],
      ['archive', 1],
      ['blocked', 2]
    ])
  })

  it('skips missing known statuses', () => {
    const result = orderedStatuses({ done: 2, todo: 1 })
    expect(result).toEqual([
      ['todo', 1],
      ['done', 2]
    ])
  })

  it('returns empty array for empty input', () => {
    expect(orderedStatuses({})).toEqual([])
  })
})
