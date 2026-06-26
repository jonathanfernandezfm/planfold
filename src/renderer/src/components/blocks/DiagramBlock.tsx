import { memo, Fragment } from 'react'

interface SeqMessage {
  from: string
  to: string
  reply: boolean
  msg: string
  fromIdx: number
  toIdx: number
}

const SEQ_LINE = /^([^\s-]+)\s*(->|-->)\s*([^\s:]+):?\s*(.*)$/

function parseSequence(source: string): { actors: string[]; messages: SeqMessage[] } {
  const actors: string[] = []
  const indexOf = (a: string): number => {
    const existing = actors.indexOf(a)
    if (existing !== -1) return existing
    actors.push(a)
    return actors.length - 1
  }
  const messages: SeqMessage[] = []
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const m = SEQ_LINE.exec(line)
    if (!m) continue
    const [, from, arrow, to, msg] = m
    messages.push({
      from,
      to,
      reply: arrow === '-->',
      msg: msg.trim(),
      fromIdx: indexOf(from),
      toIdx: indexOf(to)
    })
  }
  return { actors, messages }
}

function SequenceDiagram({ source }: { source: string }): JSX.Element {
  const { actors, messages } = parseSequence(source)
  const cols = Math.max(actors.length, 1)
  return (
    <div className="sequence" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {actors.map((a, i) => (
        <div key={'a' + i} className="seq-actor" style={{ gridColumn: i + 1, gridRow: 1 }}>
          {a}
        </div>
      ))}
      {messages.map((m, i) => {
        const row = i + 2
        const lo1 = Math.min(m.fromIdx, m.toIdx) + 1
        const hi1 = Math.max(m.fromIdx, m.toIdx) + 1
        const rtl = m.fromIdx > m.toIdx
        const cells: JSX.Element[] = []
        for (let c = 1; c <= actors.length; c++) {
          if (c >= lo1 && c <= hi1) continue
          cells.push(
            <div key={'c' + c} className="seq-cell" style={{ gridColumn: c, gridRow: row }} />
          )
        }
        return (
          <Fragment key={i}>
            <div
              className={'seq-msg' + (m.reply ? ' reply' : ' solid') + (rtl ? ' rtl' : ' ltr')}
              style={{ gridColumn: `${lo1} / ${hi1 + 1}`, gridRow: row }}
            >
              <span className="seq-msg-label">{m.msg}</span>
            </div>
            {cells}
          </Fragment>
        )
      })}
    </div>
  )
}

export const DiagramBlock = memo(function DiagramBlock({
  diagramKind,
  source
}: {
  diagramKind: string
  source: string
}): JSX.Element {
  if (diagramKind === 'sequence') {
    return (
      <div className="vblock">
        <div className="vt">@diagram · sequence</div>
        <SequenceDiagram source={source} />
      </div>
    )
  }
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
