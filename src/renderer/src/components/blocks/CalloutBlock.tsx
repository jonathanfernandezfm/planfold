import { memo } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { InfoCircle, WarningCircle, WarningTriangle, LightBulb } from 'iconoir-react'
import { cn } from '../../ui/lib/cn'

const ICONS: Record<string, typeof InfoCircle> = {
  note: InfoCircle,
  warning: WarningCircle,
  risk: WarningTriangle,
  tip: LightBulb
}

export const CalloutBlock = memo(function CalloutBlock({
  calloutKind,
  markdown
}: {
  calloutKind: string
  markdown: string
}): JSX.Element {
  const Icon = ICONS[calloutKind] ?? InfoCircle
  return (
    <div
      className={cn(
        'callout callout-' + calloutKind,
        'my-6 flex gap-3 rounded-xl border border-l-[3px] border-line border-l-ink-soft bg-card px-4 py-[13px]',
        (calloutKind === 'warning' || calloutKind === 'risk') && 'border-l-accent',
        calloutKind === 'tip' && 'border-l-done'
      )}
    >
      <div className="flex flex-none items-start pt-0.5 text-ink-soft [&_svg]:block">
        <Icon width={16} height={16} aria-hidden />
      </div>
      <div className="callout-body prose min-w-0 flex-1">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
      </div>
    </div>
  )
})
