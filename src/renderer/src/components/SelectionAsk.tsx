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
    <div className="sel-ask" style={{ position: 'fixed', top: sel.top - 6, left: sel.left + 6 }}>
      <AskAiPopover
        open={open}
        onOpenChange={setOpen}
        side="top"
        align="start"
        onAsk={(instruction) => onAsk(instruction, sel.text)}
        trigger={
          <button type="button" className="sel-ask-btn" aria-label="Ask AI to change selection">
            <Spark width={14} height={14} aria-hidden />
          </button>
        }
      />
    </div>
  )
}
