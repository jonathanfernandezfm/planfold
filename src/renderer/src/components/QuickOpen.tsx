import { useEffect, useMemo, useRef, useState } from 'react'
import type { VaultEntry } from '@shared/ipc'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@ui'
import { filterPlans } from './quickOpenFilter'
import { cn } from '../ui/lib/cn'

interface QuickOpenProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  entries: VaultEntry[]
  onSelect: (path: string) => void
}

export function QuickOpen({ open, onOpenChange, entries, onSelect }: QuickOpenProps): JSX.Element {
  const [query, setQuery] = useState('')
  const [highlightedIdx, setHighlightedIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  // Track last pointer position so scroll-induced mousemove events (where the
  // pointer did not actually move) do not hijack keyboard-driven highlight.
  const lastPointerPos = useRef<{ x: number; y: number } | null>(null)

  // Reset state when dialog opens
  useEffect(() => {
    if (open) {
      setQuery('')
      setHighlightedIdx(0)
      lastPointerPos.current = null
      // Focus after Radix animation frame
      requestAnimationFrame(() => {
        inputRef.current?.focus()
      })
    }
  }, [open])

  const results = useMemo(() => filterPlans(entries, query), [entries, query])

  // Clamp highlighted index when results change
  useEffect(() => {
    setHighlightedIdx((idx) => (results.length === 0 ? 0 : Math.min(idx, results.length - 1)))
  }, [results.length])

  // Scroll highlighted item into view
  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const item = list.children[highlightedIdx] as HTMLElement | undefined
    item?.scrollIntoView({ block: 'nearest' })
  }, [highlightedIdx])

  const selectItem = (path: string): void => {
    onSelect(path)
    onOpenChange(false)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlightedIdx((idx) => (results.length === 0 ? 0 : (idx + 1) % results.length))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlightedIdx((idx) =>
        results.length === 0 ? 0 : (idx - 1 + results.length) % results.length
      )
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const item = results[highlightedIdx]
      if (item) selectItem(item.path)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      onOpenChange(false)
    }
  }

  const handleItemMouseMove = (e: React.MouseEvent, idx: number): void => {
    const prev = lastPointerPos.current
    if (prev && prev.x === e.clientX && prev.y === e.clientY) {
      // Pointer coordinates unchanged — this event was fired because the list
      // scrolled under a stationary cursor. Do not override keyboard highlight.
      return
    }
    lastPointerPos.current = { x: e.clientX, y: e.clientY }
    setHighlightedIdx(idx)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(560px,calc(100vw-32px))] p-0 overflow-hidden">
        <DialogTitle className="sr-only">Quick open</DialogTitle>
        <DialogDescription className="sr-only">
          Type to filter plans, use arrow keys to navigate, Enter to open.
        </DialogDescription>
        <div className="px-3 py-2.5">
          <input
            ref={inputRef}
            type="text"
            placeholder="Search plans…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setHighlightedIdx(0)
            }}
            onKeyDown={handleKeyDown}
            className="w-full rounded-[9px] border border-line bg-code px-[11px] py-2 font-ui text-[13.5px] text-ink placeholder:text-ink-soft outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
        </div>
        <div className="border-t border-line max-h-[340px] overflow-y-auto [scrollbar-gutter:stable]">
          {results.length === 0 ? (
            <div className="px-4 py-6 text-center text-[13px] text-ink-soft">
              No matching plans.
            </div>
          ) : (
            <ul ref={listRef} role="listbox" aria-label="Plans" className="py-1.5 pl-0">
              {results.map((item, idx) => (
                <li
                  key={item.path}
                  role="option"
                  aria-selected={idx === highlightedIdx}
                  className={cn(
                    'flex cursor-pointer items-center justify-between px-4 py-2.5 text-[13px] transition-colors',
                    idx === highlightedIdx
                      ? 'bg-accent-soft text-accent'
                      : 'text-ink hover:bg-hover'
                  )}
                  onMouseMove={(e) => handleItemMouseMove(e, idx)}
                  onClick={() => selectItem(item.path)}
                >
                  <span className="min-w-0 truncate leading-none">{item.title}</span>
                  {item.folder && (
                    <span className="ml-4 shrink-0 text-[11px] text-ink-soft">{item.folder}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
