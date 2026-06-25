import { memo, useRef } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import TurndownService from 'turndown'
import { Primitive } from '@ui'

const turndown = new TurndownService({
  headingStyle: 'atx',
  bulletListMarker: '-',
  codeBlockStyle: 'fenced'
})

export const ProseEditable = memo(function ProseEditable({
  markdown,
  onEdit
}: {
  markdown: string
  onEdit: (markdown: string) => void
}): JSX.Element {
  const ref = useRef<HTMLDivElement>(null)

  const commit = (): void => {
    const el = ref.current
    if (!el) return
    const next = turndown.turndown(el.innerHTML).trim()
    if (next !== markdown.trim()) onEdit(next)
  }

  // contentEditable owns the DOM while focused; React only re-renders when `markdown`
  // changes (after commit), so editing is never interrupted.
  return (
    <Primitive.div
      ref={ref}
      className="prose editable-inline"
      contentEditable
      suppressContentEditableWarning
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          if (ref.current) ref.current.blur()
        }
      }}
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
    </Primitive.div>
  )
})
