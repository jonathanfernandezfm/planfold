import { describe, it, expect, vi } from 'vitest'
import { noopLogger, createLogger } from './log'

describe('logger', () => {
  it('noopLogger does nothing', () => {
    expect(() => noopLogger('x', { a: 1 })).not.toThrow()
  })

  it('createLogger forwards a formatted line to its sink', () => {
    const sink = vi.fn()
    const log = createLogger(sink)
    log('spawn', { model: 'opus' })
    expect(sink).toHaveBeenCalledTimes(1)
    expect(sink.mock.calls[0][0]).toContain('spawn')
    expect(sink.mock.calls[0][0]).toContain('opus')
  })
})
