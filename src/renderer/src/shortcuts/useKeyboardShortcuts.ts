import { useEffect, useRef } from 'react'
import { SHORTCUTS, eventMatchesBinding, type ShortcutId } from './registry'

export type ShortcutHandlers = Partial<Record<ShortcutId, () => void>>

export function useKeyboardShortcuts(handlers: ShortcutHandlers): void {
  const handlersRef = useRef(handlers)
  useEffect(() => {
    handlersRef.current = handlers
  })

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      for (const s of SHORTCUTS) {
        if (!s.global) continue
        const handler = handlersRef.current[s.id]
        if (!handler) continue
        if (eventMatchesBinding(e, s.binding)) {
          e.preventDefault()
          handler()
          return
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
