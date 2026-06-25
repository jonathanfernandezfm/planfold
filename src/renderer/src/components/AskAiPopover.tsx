import { useState } from 'react'
import { Popover, PopoverTrigger, PopoverContent, Button, Textarea } from '@ui'

const PRESETS = ['Improve the writing', 'Make it more concise', 'Fix grammar & clarity']

export function AskAiPopover({
  trigger,
  onAsk,
  side = 'top',
  align = 'end',
  open,
  onOpenChange
}: {
  trigger: React.ReactNode
  onAsk: (instruction: string) => void
  side?: 'top' | 'bottom' | 'left' | 'right'
  align?: 'start' | 'center' | 'end'
  open?: boolean
  onOpenChange?: (open: boolean) => void
}): JSX.Element {
  const [internalOpen, setInternalOpen] = useState(false)
  const isOpen = open ?? internalOpen
  const setOpen = onOpenChange ?? setInternalOpen
  const [text, setText] = useState('')

  const submit = (instruction: string): void => {
    const t = instruction.trim()
    if (!t) return
    onAsk(t)
    setText('')
    setOpen(false)
  }

  return (
    <Popover open={isOpen} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent side={side} align={align} className="askai-pop">
        <Textarea
          className="askai-input"
          autoFocus
          rows={2}
          placeholder="Ask AI to change this…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') submit(text)
          }}
        />
        <div className="askai-presets">
          {PRESETS.map((p) => (
            <Button key={p} type="button" variant="ghost" size="sm" onClick={() => submit(p)}>
              {p}
            </Button>
          ))}
        </div>
        <div className="askai-actions">
          <Button type="button" size="sm" disabled={!text.trim()} onClick={() => submit(text)}>
            Send
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
