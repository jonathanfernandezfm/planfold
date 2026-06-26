import { memo, Fragment } from 'react'
import { cn } from '../../ui/lib/cn'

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
    <div
      className="grid items-stretch gap-0"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
    >
      {actors.map((a, i) => (
        <div
          key={'a' + i}
          className="border-b border-dashed border-line px-1.5 pb-2 pt-1 text-center font-mono text-[11px] font-semibold text-ink-soft"
          style={{ gridColumn: i + 1, gridRow: 1 }}
        >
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
            <div
              key={'c' + c}
              className="relative min-h-[30px] before:absolute before:inset-y-0 before:left-1/2 before:border-l before:border-dashed before:border-line before:content-['']"
              style={{ gridColumn: c, gridRow: row }}
            />
          )
        }
        return (
          <Fragment key={i}>
            <div
              className={cn(
                'seq-msg',
                m.reply ? 'reply' : 'solid',
                "relative flex min-h-[30px] items-center justify-center px-1",
                "before:absolute before:inset-x-0 before:top-1/2 before:border-t before:border-ink-soft before:content-['']",
                m.reply ? 'before:border-dashed' : 'before:border-solid',
                "after:absolute after:top-1/2 after:h-0 after:w-0 after:-translate-y-1/2 after:border-y-4 after:border-y-transparent after:content-['']",
                rtl
                  ? 'after:left-0 after:border-r-[6px] after:border-r-ink-soft'
                  : 'after:right-0 after:border-l-[6px] after:border-l-ink-soft'
              )}
              style={{ gridColumn: `${lo1} / ${hi1 + 1}`, gridRow: row }}
            >
              <span className="relative z-[1] bg-card px-2 font-ui text-[12.5px] text-ink">
                {m.msg}
              </span>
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
      <div className="vblock my-6 rounded-[14px] border border-line bg-card p-[18px]">
        <div className="mb-[14px] font-mono text-[11px] text-ink-soft">@diagram · sequence</div>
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
    <div className="vblock my-6 rounded-[14px] border border-line bg-card p-[18px]">
      <div className="mb-[14px] font-mono text-[11px] text-ink-soft">@diagram · {diagramKind}</div>
      <div className="flex flex-wrap items-center justify-center">
        {nodes.map((n, i) => {
          const accent = n.endsWith('*')
          const label = accent ? n.slice(0, -1).trim() : n
          return (
            <span key={i} className="inline-flex items-center">
              <span
                className={cn(
                  'rounded-[10px] border border-line bg-card px-[14px] py-[10px] text-[12.5px] font-medium',
                  accent && 'acc border-accent bg-accent-soft text-accent-deep'
                )}
              >
                {label}
              </span>
              {i < nodes.length - 1 && <span className="mx-0.5 h-[1.5px] w-[34px] bg-line" />}
            </span>
          )
        })}
      </div>
    </div>
  )
})
