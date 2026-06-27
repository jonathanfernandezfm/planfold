// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { eventMatchesBinding, formatBinding, SHORTCUTS } from './registry'

const ev = (init: Partial<KeyboardEvent>): KeyboardEvent =>
  new KeyboardEvent('keydown', init as KeyboardEventInit)

describe('eventMatchesBinding', () => {
  it('matches Ctrl+N on non-mac', () => {
    expect(eventMatchesBinding(ev({ key: 'n', ctrlKey: true }), { key: 'n', mod: true }, false)).toBe(true)
  })
  it('matches Cmd+N on mac', () => {
    expect(eventMatchesBinding(ev({ key: 'n', metaKey: true }), { key: 'n', mod: true }, true)).toBe(true)
  })
  it('does not match Ctrl+N on mac (wrong mod key)', () => {
    expect(eventMatchesBinding(ev({ key: 'n', ctrlKey: true }), { key: 'n', mod: true }, true)).toBe(false)
  })
  it('requires shift when the binding requires it', () => {
    const b = { key: 'd', mod: true, shift: true }
    expect(eventMatchesBinding(ev({ key: 'D', ctrlKey: true, shiftKey: true }), b, false)).toBe(true)
    expect(eventMatchesBinding(ev({ key: 'd', ctrlKey: true }), b, false)).toBe(false)
  })
})

describe('formatBinding', () => {
  it('renders mac glyphs', () => {
    expect(formatBinding({ key: 'd', mod: true, shift: true }, true)).toEqual(['⌘', '⇧', 'D'])
  })
  it('renders text modifiers off-mac', () => {
    expect(formatBinding({ key: ',', mod: true }, false)).toEqual(['Ctrl', ','])
  })
})

describe('SHORTCUTS', () => {
  it('registers quick-open as a global Cmd/Ctrl-K navigation binding', () => {
    const qo = SHORTCUTS.find((s) => s.id === 'quick-open')
    expect(qo).toBeDefined()
    expect(qo).toMatchObject({
      id: 'quick-open',
      category: 'Navigation',
      global: true,
      binding: { key: 'k', mod: true }
    })
  })
})
