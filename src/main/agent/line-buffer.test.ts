import { describe, it, expect } from 'vitest'
import { createLineBuffer } from './line-buffer'

describe('createLineBuffer', () => {
  it('emits complete lines and holds the partial tail', () => {
    const buf = createLineBuffer()
    expect(buf.push('a\nb\nc')).toEqual(['a', 'b'])
    expect(buf.push('de\n')).toEqual(['cde'])
  })

  it('skips blank lines', () => {
    const buf = createLineBuffer()
    expect(buf.push('a\n\n\nb\n')).toEqual(['a', 'b'])
  })

  it('flush returns the remaining partial, then nothing', () => {
    const buf = createLineBuffer()
    buf.push('tail')
    expect(buf.flush()).toEqual(['tail'])
    expect(buf.flush()).toEqual([])
  })
})
