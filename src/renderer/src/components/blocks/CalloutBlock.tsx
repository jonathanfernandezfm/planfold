import { memo } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { InfoCircle, WarningCircle, WarningTriangle, LightBulb } from 'iconoir-react'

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
    <div className={'callout callout-' + calloutKind}>
      <div className="callout-h">
        <Icon width={16} height={16} aria-hidden />
      </div>
      <div className="callout-body prose">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
      </div>
    </div>
  )
})
