import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@ui'
import type { ChangelogEntry } from '@shared/ipc'

export function ChangelogDialog({
  open,
  onOpenChange
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}): JSX.Element {
  const [entries, setEntries] = useState<ChangelogEntry[] | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    setLoading(true)
    setEntries(null)
    void window.planfold.getChangelog().then((result) => {
      setEntries(result)
      setLoading(false)
    })
  }, [open])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(520px,calc(100vw-32px))] max-h-[70vh] flex flex-col">
        <DialogTitle>Changelog</DialogTitle>
        <DialogDescription>Release notes for Planfold.</DialogDescription>
        <div className="mt-4 flex-1 overflow-y-auto pr-1 [scrollbar-gutter:stable]">
          {loading && (
            <p className="text-[13px] text-ink-soft">Loading changelog…</p>
          )}
          {!loading && entries !== null && entries.length === 0 && (
            <p className="text-[13px] text-ink-soft">
              No changelog available offline. Check back when you are connected.
            </p>
          )}
          {!loading && entries !== null && entries.length > 0 && (
            <ol className="flex flex-col gap-6 list-none pl-0">
              {entries.map((entry) => (
                <li key={entry.version}>
                  <div className="flex items-center gap-3 mb-2">
                    <span className="shrink-0 rounded-[7px] border border-accent-ring bg-accent-soft px-2 py-[3px] font-mono text-[11px] text-accent-text">v{entry.version}</span>
                    {entry.title && (
                      <span className="text-[13px] text-ink font-medium">{entry.title}</span>
                    )}
                    <span className="text-[11px] text-ink-soft ml-auto shrink-0">
                      {entry.date}
                    </span>
                  </div>
                  <ul className="flex flex-col gap-1 pl-4 list-disc marker:text-ink-soft">
                    {entry.notes.map((note, i) => (
                      <li key={i} className="text-[13px] text-ink leading-snug">
                        {note}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
