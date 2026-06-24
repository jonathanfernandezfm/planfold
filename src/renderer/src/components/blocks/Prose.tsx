import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

export function Prose({ markdown }: { markdown: string }): JSX.Element {
  return (
    <div className="prose">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
    </div>
  )
}
