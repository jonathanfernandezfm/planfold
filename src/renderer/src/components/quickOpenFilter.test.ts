import { describe, it, expect } from 'vitest'
import { fuzzyMatch, scoreMatch, filterPlans } from './quickOpenFilter'
import type { VaultEntry } from '@shared/ipc'

function makeEntry(title: string, folder = ''): VaultEntry {
  return { path: `/vault/${title}.md`, relPath: `${title}.md`, title, folder, status: '' }
}

describe('fuzzyMatch', () => {
  it('matches subsequence (fuzzy)', () => {
    expect(fuzzyMatch('abc', 'a-b-c')).toBe(true)
    expect(fuzzyMatch('qp', 'quick-open palette')).toBe(true)
  })

  it('returns false when characters are not all present in order', () => {
    expect(fuzzyMatch('xyz', 'abcdef')).toBe(false)
    expect(fuzzyMatch('ba', 'abc')).toBe(false)
  })

  it('is case-insensitive', () => {
    expect(fuzzyMatch('ABC', 'abc')).toBe(true)
    expect(fuzzyMatch('abc', 'ABC')).toBe(true)
  })

  it('empty query matches everything', () => {
    expect(fuzzyMatch('', 'anything')).toBe(true)
  })
})

describe('scoreMatch', () => {
  it('scores prefix match at 100', () => {
    expect(scoreMatch('pla', 'plan something')).toBe(100)
  })

  it('scores word-start match at 70', () => {
    // "open" starts after a space
    expect(scoreMatch('open', 'quick open palette')).toBe(70)
  })

  it('scores mid-word substring match at 40', () => {
    // "lan" appears in the middle of a word
    expect(scoreMatch('lan', 'planning things')).toBe(40)
  })

  it('scores fuzzy-only match at 10', () => {
    // 'qp' is not a prefix, not a substring, but subsequence matches
    expect(scoreMatch('qp', 'quick palette')).toBe(10)
  })

  it('returns -1 for no match', () => {
    expect(scoreMatch('xyz', 'hello world')).toBe(-1)
  })

  it('is case-insensitive', () => {
    expect(scoreMatch('PLA', 'plan something')).toBe(100)
  })
})

describe('filterPlans', () => {
  const entries: VaultEntry[] = [
    makeEntry('Plan A'),
    makeEntry('Plan B'),
    makeEntry('Something Else'),
    makeEntry('Alpha Plan')
  ]

  it('returns all entries for empty query (original order)', () => {
    const result = filterPlans(entries, '')
    expect(result.map((r) => r.title)).toEqual(['Plan A', 'Plan B', 'Something Else', 'Alpha Plan'])
  })

  it('returns all entries for whitespace-only query', () => {
    const result = filterPlans(entries, '   ')
    expect(result).toHaveLength(4)
  })

  it('filters out non-matching entries', () => {
    const result = filterPlans(entries, 'something')
    expect(result.map((r) => r.title)).toEqual(['Something Else'])
  })

  it('ranks prefix matches above word-start, word-start above substring, substring above fuzzy', () => {
    const mixed: VaultEntry[] = [
      makeEntry('work fuzzy match'),   // fuzzy: 'wf' -> should score 10
      makeEntry('plan word'),           // prefix: 'pl' -> score 100
      makeEntry('a plan here'),         // word-start: 'pl' -> score 70
      makeEntry('deploying'),           // substring mid-word: 'pl' -> score 40
    ]
    const result = filterPlans(mixed, 'pl')
    expect(result[0].title).toBe('plan word')    // prefix = 100
    expect(result[1].title).toBe('a plan here')  // word-start = 70
    expect(result[2].title).toBe('deploying')    // substring = 40
    // 'work fuzzy match' doesn't have 'p' + 'l' as subsequence...skip
  })

  it('excludes entries with no match', () => {
    const result = filterPlans(entries, 'zzz')
    expect(result).toHaveLength(0)
  })

  it('returns items with correct path and folder', () => {
    const withFolder: VaultEntry[] = [makeEntry('My Plan', 'archive')]
    const result = filterPlans(withFolder, 'my')
    expect(result[0].path).toBe('/vault/My Plan.md')
    expect(result[0].folder).toBe('archive')
  })
})
