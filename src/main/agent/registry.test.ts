import { describe, it, expect, beforeEach } from 'vitest'
import { registerBackend, getBackend, listBackends, _resetRegistry } from './registry'
import type { AgentBackend } from './backend'

function fakeBackend(id: string, label = id): AgentBackend {
  return { id, label, start: () => ({ cancel: () => {} }) }
}

describe('backend registry', () => {
  beforeEach(() => _resetRegistry())

  it('returns a registered backend by id', () => {
    const b = fakeBackend('claude-cli', 'Claude CLI')
    registerBackend(b)
    expect(getBackend('claude-cli')).toBe(b)
  })

  it('throws on an unknown backend id', () => {
    expect(() => getBackend('nope')).toThrow(/Unknown agent backend: nope/)
  })

  it('a second registration with the same id replaces the first', () => {
    const a = fakeBackend('x', 'A')
    const b = fakeBackend('x', 'B')
    registerBackend(a)
    registerBackend(b)
    expect(getBackend('x')).toBe(b)
  })

  it('listBackends reports id + label', () => {
    registerBackend(fakeBackend('claude-cli', 'Claude CLI'))
    expect(listBackends()).toEqual([{ id: 'claude-cli', label: 'Claude CLI' }])
  })
})
