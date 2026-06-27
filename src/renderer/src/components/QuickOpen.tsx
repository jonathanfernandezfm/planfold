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

  // Reset state when dialog opens
  useEffect(() => {
    if (open) {
      setQuery('')
      setHighlightedIdx(0)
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(560px,calc(100vw-32px))] p-0 overflow-hidden">
        <DialogTitle className="sr-only">Quick open</DialogTitle>
        <DialogDescription className="sr-only">
          Type to filter plans, use arrow keys to navigate, Enter to open.
        </DialogDescription>
        <div className="border-b border-line px-4 py-3">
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
            className="w-full bg-transparent text-[14px] text-ink placeholder:text-ink-soft outline-none"
          />
        </div>
        <div className="max-h-[360px] overflow-y-auto [scrollbar-gutter:stable]">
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
                  onMouseEnter={() => setHighlightedIdx(idx)}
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
