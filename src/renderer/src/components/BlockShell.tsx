import { AskAiPopover } from './AskAiPopover'

export function BlockShell({
  children,
  onAsk
}: {
  children: React.ReactNode
  onAsk?: (instruction: string) => void
}): JSX.Element {
  return (
    <div className="block-shell">
      {children}
      {onAsk && (
        <div className="block-ask">
          <AskAiPopover
            side="bottom"
            align="end"
            onAsk={onAsk}
            trigger={
              <button type="button" className="block-ask-btn" aria-label="Ask AI to change this section">
                ✦ Ask AI
              </button>
            }
          />
        </div>
      )}
    </div>
  )
}
