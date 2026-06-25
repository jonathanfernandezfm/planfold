import { memo } from 'react'

export const DiagramBlock = memo(function DiagramBlock({
  diagramKind,
  source
}: {
  diagramKind: string
  source: string
}): JSX.Element {
  const nodes = source
    .replace(/\n/g, ' ')
    .split('->')
    .map((s) => s.trim())
    .filter(Boolean)

  return (
    <div className="vblock">
      <div className="vt">@diagram · {diagramKind}</div>
      <div className="flow">
        {nodes.map((n, i) => {
          const accent = n.endsWith('*')
          const label = accent ? n.slice(0, -1).trim() : n
          return (
            <span key={i} className="flow-item">
              <span className={'nbox' + (accent ? ' acc' : '')}>{label}</span>
              {i < nodes.length - 1 && <span className="arr" />}
            </span>
          )
        })}
      </div>
    </div>
  )
})
