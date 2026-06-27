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
      <PopoverContent side={side} align={align} className="min-w-[280px] gap-2 p-2.5">
        <Textarea
          className="w-full resize-none border border-line bg-card text-ink placeholder:text-ink-soft px-[9px] py-[7px] font-ui text-[13px] leading-[1.4] outline-none rounded-lg focus:border-focus focus:shadow-[0_0_0_3px_rgba(91,83,224,0.1)]"
          autoFocus
          rows={2}
          placeholder="Ask AI to change this…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') submit(text)
          }}
        />
        <div className="flex flex-wrap gap-1">
          {PRESETS.map((p) => (
            <Button key={p} type="button" variant="ghost" size="sm" onClick={() => submit(p)}>
              {p}
            </Button>
          ))}
        </div>
        <div className="flex justify-end">
          <Button type="button" size="sm" disabled={!text.trim()} onClick={() => submit(text)}>
            Send
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
