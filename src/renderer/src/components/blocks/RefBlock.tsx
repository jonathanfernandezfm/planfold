import { memo } from 'react'
import { Page } from 'iconoir-react'
import type { RefItem } from '@shared/plan-format'

export const RefBlock = memo(function RefBlock({
  files
}: {
  files: RefItem[]
}): JSX.Element {
  return (
    <div className="my-[18px] flex flex-wrap gap-2">
      {files.map((f, i) => (
        <span
          key={i}
          className="ref-chip inline-flex items-center gap-[7px] rounded-[9px] border border-line bg-card px-[11px] py-[6px] text-[12.5px] text-ink-soft transition-[background] duration-[120ms] hover:bg-hover [&_svg]:flex-none [&_svg]:text-ink-soft"
          title="opening files is coming soon"
        >
          <Page width={14} height={14} aria-hidden />
          <span className="font-mono text-[12px] text-ink">{f.path}</span>
          {f.label && <span className="label text-ink-soft">{f.label}</span>}
        </span>
      ))}
    </div>
  )
})
