import { describe, it, expect } from 'vitest'
import { stableAndPending } from './stable-pending'

describe('stableAndPending', () => {
  it('treats fully-closed content as entirely stable', () => {
    const raw = '# Title\n\n:::fork{q="Q?"}\n- option(id=a, selected) A\n:::\n\nmore'
    expect(stableAndPending(raw)).toEqual({ stable: raw, pending: '' })
  })

  it('moves an unterminated block into pending', () => {
    const raw = '# Title\n\nintro\n\n:::fork{q="Q?"}\n- option(id=a) A'
    const { stable, pending } = stableAndPending(raw)
    expect(stable).toBe('# Title\n\nintro\n')
    expect(pending).toBe(':::fork{q="Q?"}\n- option(id=a) A')
  })

  it('keeps a newer unfinished callout fence pending', () => {
    const raw = '# Title\n\nintro\n\n:::callout{kind=warning}\ntext'
    const { stable, pending } = stableAndPending(raw)
    expect(stable).toBe('# Title\n\nintro\n')
    expect(pending).toBe(':::callout{kind=warning}\ntext')
  })

  it('returns everything stable when there is no open block', () => {
    expect(stableAndPending('just prose')).toEqual({ stable: 'just prose', pending: '' })
  })
})
