import { memo, useCallback } from 'react'
import { Copy } from 'iconoir-react'

function lineClass(line: string): string {
  if (line.startsWith('+')) return 'add'
  if (line.startsWith('-')) return 'del'
  return 'ctx'
}

export const CodeBlock = memo(function CodeBlock({
  lang,
  title,
  diff
}: {
  lang?: string
  title?: string
  diff: string
}): JSX.Element {
  const copy = useCallback(() => {
    void navigator.clipboard?.writeText(diff)
  }, [diff])

  return (
    <div className="code-block" data-lang={lang ?? ''}>
      {(title || lang) && (
        <div className="code-title">
          {title && <span className="code-title-text">{title}</span>}
          {lang && <span className="code-lang">{lang}</span>}
        </div>
      )}
      <pre className="code-diff">
        {diff.split('\n').map((line, i) => (
          <code key={i} className={'code-line ' + lineClass(line)}>
            {line || ' '}
          </code>
        ))}
      </pre>
      <button type="button" className="code-copy" onClick={copy} aria-label="Copy diff">
        <Copy width={13} height={13} aria-hidden />
      </button>
    </div>
  )
})
