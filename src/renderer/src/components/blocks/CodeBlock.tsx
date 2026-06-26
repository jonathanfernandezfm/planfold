import { memo, useCallback } from 'react'
import { Copy } from 'iconoir-react'
import { cn } from '../../ui/lib/cn'

function lineClass(line: string): string {
  if (line.startsWith('+')) return 'add bg-[rgba(76,160,106,0.14)] text-prose'
  if (line.startsWith('-')) return 'del bg-[rgba(162,59,59,0.12)] text-ink-soft'
  return 'ctx text-ink-soft'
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
    <div
      className="group relative my-6 overflow-x-auto rounded-xl border border-line bg-rail"
      data-lang={lang ?? ''}
    >
      {(title || lang) && (
        <div className="flex items-center gap-2 border-b border-line bg-subtle px-[14px] py-[9px]">
          {title && <span className="text-[12.5px] font-medium text-ink">{title}</span>}
          {lang && <span className="ml-auto font-mono text-[11px] text-ink-soft">{lang}</span>}
        </div>
      )}
      <pre className="m-0 py-[10px] font-mono text-[12.5px] leading-[1.55]">
        {diff.split('\n').map((line, i) => (
          <code key={i} className={cn('code-line block whitespace-pre px-[14px]', lineClass(line))}>
            {line || ' '}
          </code>
        ))}
      </pre>
      <button
        type="button"
        className="absolute right-2 top-2 inline-flex h-[26px] w-[26px] cursor-pointer items-center justify-center rounded-[7px] border border-line bg-card p-0 text-ink-soft opacity-0 transition-[opacity,color] duration-[120ms] hover:text-ink group-hover:opacity-100 group-focus-within:opacity-100"
        onClick={copy}
        aria-label="Copy diff"
      >
        <Copy width={13} height={13} aria-hidden />
      </button>
    </div>
  )
})
