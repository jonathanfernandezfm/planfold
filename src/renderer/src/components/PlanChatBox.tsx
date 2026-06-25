import { useState } from 'react'

export function PlanChatBox({
  onSubmit,
  disabled
}: {
  onSubmit: (instruction: string) => void
  disabled?: boolean
}): JSX.Element {
  const [text, setText] = useState('')
  const trimmed = text.trim()

  const submit = (): void => {
    if (!trimmed) return
    onSubmit(trimmed)
    setText('')
  }

  return (
    <div className="chatbox">
      <textarea
        className="chatbox-input"
        placeholder="Ask AI to change this plan…"
        value={text}
        disabled={disabled}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') submit()
        }}
      />
      <button type="button" className="chatbox-go" disabled={disabled || trimmed === ''} onClick={submit}>
        Send
      </button>
    </div>
  )
}
