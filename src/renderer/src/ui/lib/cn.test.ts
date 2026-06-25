import { describe, it, expect } from 'vitest'
import { cn } from './cn'

describe('cn', () => {
  it('joins truthy class names and drops falsy ones', () => {
    expect(cn('a', false, 'b', undefined, 'c')).toBe('a b c')
  })

  it('lets later Tailwind classes win conflicts', () => {
    expect(cn('px-2 text-ink', 'px-4')).toBe('text-ink px-4')
  })
})
