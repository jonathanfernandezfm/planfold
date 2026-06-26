import { Spark } from 'iconoir-react'
import { AskAiPopover } from './AskAiPopover'

export function BlockShell({
  children,
  onAsk
}: {
  children: React.ReactNode
  onAsk?: (instruction: string) => void
}): JSX.Element {
  return (
    <div className="block-shell group relative my-[22px] first:mt-0 last:mb-0">
      {children}
      {onAsk && (
        <div className="pointer-events-none absolute right-0 top-1 opacity-0 transition-opacity duration-[120ms] ease-in group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
          <AskAiPopover
            side="bottom"
            align="end"
            onAsk={onAsk}
            trigger={
              <button
                type="button"
                className="inline-flex cursor-pointer items-center gap-[5px] rounded-lg border-none bg-accent px-2 py-1.5 font-ui text-xs leading-none text-white shadow-[0_6px_18px_rgba(91,83,224,0.3)] transition-[transform_0.05s_ease,opacity_0.12s_ease] hover:-translate-y-px"
                aria-label="Ask AI to change this section"
              >
                <Spark
                  width={12}
                  height={12}
                  aria-hidden
                  style={{ display: 'inline-block', verticalAlign: '-1px' }}
                />{' '}
                Ask AI
              </button>
            }
          />
        </div>
      )}
    </div>
  )
}
