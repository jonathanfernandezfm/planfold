import { useEffect, useState } from 'react'
import { Spark } from 'iconoir-react'
import { AskAiPopover } from './AskAiPopover'

export function SelectionAsk({
  containerRef,
  onAsk
}: {
  containerRef: React.RefObject<HTMLElement>
  onAsk: (instruction: string, focus: string) => void
}): JSX.Element | null {
  const [sel, setSel] = useState<{ text: string; top: number; left: number } | null>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const update = (): void => {
      if (open) return
      const s = document.getSelection()
      const container = containerRef.current
      if (!s || s.isCollapsed || !container) {
        setSel(null)
        return
      }
      const text = s.toString().trim()
      const anchor = s.anchorNode
      if (!text || !anchor || !container.contains(anchor)) {
        setSel(null)
        return
      }
      const rect = s.getRangeAt(0).getBoundingClientRect()
      setSel({ text, top: rect.top, left: rect.right })
    }
    document.addEventListener('selectionchange', update)
    window.addEventListener('scroll', update, true)
    return () => {
      document.removeEventListener('selectionchange', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [containerRef, open])

  if (!sel) return null

  return (
    <div className="z-40" style={{ position: 'fixed', top: sel.top - 6, left: sel.left + 6 }}>
      <AskAiPopover
        open={open}
        onOpenChange={setOpen}
        side="top"
        align="start"
        onAsk={(instruction) => onAsk(instruction, sel.text)}
        trigger={
          <button
            type="button"
            className="inline-flex cursor-pointer items-center gap-[5px] rounded-lg border-none bg-accent px-2 py-1.5 font-ui text-xs leading-none text-white shadow-[0_6px_18px_rgba(91,83,224,0.3)] transition-[transform_0.05s_ease,opacity_0.12s_ease] hover:-translate-y-px"
            aria-label="Ask AI to change selection"
          >
            <Spark width={14} height={14} aria-hidden />
          </button>
        }
      />
    </div>
  )
}
