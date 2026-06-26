import { memo } from 'react'
import { Page } from 'iconoir-react'
import type { RefItem } from '@shared/plan-format'

export const RefBlock = memo(function RefBlock({
  files
}: {
  files: RefItem[]
}): JSX.Element {
  return (
    <div className="ref">
      {files.map((f, i) => (
        <span key={i} className="ref-chip" title="opening files is coming soon">
          <Page width={14} height={14} aria-hidden />
          <span className="path">{f.path}</span>
          {f.label && <span className="label">{f.label}</span>}
        </span>
      ))}
    </div>
  )
})
