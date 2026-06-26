import { describe, it, expect, vi } from 'vitest'
import { render, fireEvent } from '@testing-library/react'
import { useKeyboardShortcuts, type ShortcutHandlers } from './useKeyboardShortcuts'

function Harness({ handlers }: { handlers: ShortcutHandlers }): JSX.Element {
  useKeyboardShortcuts(handlers)
  return <div>harness</div>
}

describe('useKeyboardShortcuts', () => {
  it('invokes the handler for a matching global shortcut (Ctrl+N → new-plan)', () => {
    const onNew = vi.fn()
    render(<Harness handlers={{ 'new-plan': onNew }} />)
    fireEvent.keyDown(window, { key: 'n', ctrlKey: true })
    expect(onNew).toHaveBeenCalledTimes(1)
  })

  it('ignores keys with no registered handler', () => {
    const onNew = vi.fn()
    render(<Harness handlers={{ 'new-plan': onNew }} />)
    fireEvent.keyDown(window, { key: ',', ctrlKey: true }) // open-settings, not provided
    expect(onNew).not.toHaveBeenCalled()
  })

  it('does not fire a mod shortcut without the mod key', () => {
    const onNew = vi.fn()
    render(<Harness handlers={{ 'new-plan': onNew }} />)
    fireEvent.keyDown(window, { key: 'n' })
    expect(onNew).not.toHaveBeenCalled()
  })
})
