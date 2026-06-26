import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@ui'
import { SHORTCUTS, formatBinding, type ShortcutCategory } from '../shortcuts/registry'

const CATEGORY_ORDER: ShortcutCategory[] = ['Plans', 'Navigation', 'General']

export function KeyboardShortcutsDialog({
  open,
  onOpenChange
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}): JSX.Element {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(480px,calc(100vw-32px))]">
        <DialogTitle>Keyboard shortcuts</DialogTitle>
        <DialogDescription>Work faster with these key bindings.</DialogDescription>
        <div className="mt-5 flex flex-col gap-5">
          {CATEGORY_ORDER.map((category) => {
            const items = SHORTCUTS.filter((s) => s.category === category)
            if (items.length === 0) return null
            return (
              <section key={category}>
                <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-ink-soft">
                  {category}
                </h3>
                <ul className="flex flex-col divide-y divide-line/50">
                  {items.map((s) => (
                    <li
                      key={s.id}
                      className="flex items-center justify-between py-2.5 text-[13px] text-ink"
                    >
                      <span className="leading-none">{s.description}</span>
                      <span className="flex shrink-0 items-center gap-1 pl-4">
                        {formatBinding(s.binding).map((token, i) => (
                          <kbd
                            key={i}
                            className="inline-flex items-center justify-center rounded-md border border-line bg-[var(--rail-bg)] px-2 py-1 font-mono text-[11px] font-medium leading-none tracking-tight text-ink-soft shadow-[0_1px_0_0_var(--line)] transition-colors"
                          >
                            {token}
                          </kbd>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      </DialogContent>
    </Dialog>
  )
}
