import type { Block, PlanDoc } from './types'

function stringifyFrontmatter(meta: Record<string, unknown>, body: string): string {
  const lines = Object.entries(meta)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n')
  return `---\n${lines}\n---\n\n${body}`
}

/** Escape a value for use inside a double-quoted attribute (`q="..."`). */
function escapeAttr(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

export function serializeBlock(block: Block): string {
  switch (block.kind) {
    case 'prose':
      return block.markdown.trim()
    case 'fork': {
      const head = block.question ? `:::fork{q="${escapeAttr(block.question)}"}` : ':::fork'
      const options = block.options.map((o) =>
        `- option(id=${o.id}${o.selected ? ', selected' : ''}) ${o.text}`.trimEnd()
      )
      const why = block.why ? [`why: ${block.why}`] : []
      return [head, ...options, ...why, ':::'].join('\n')
    }
    case 'diagram':
      return [`:::diagram{kind=${block.diagramKind}}`, block.source, ':::'].join('\n')
    case 'callout':
      return [
        `:::callout{kind=${block.calloutKind}}`,
        block.markdown.trim(),
        ':::'
      ].join('\n')
    case 'ref':
      return [
        ':::ref',
        ...block.files.map((f) => `- file(${f.path}) ${f.label}`.trimEnd()),
        ':::'
      ].join('\n')
    case 'code': {
      const attrs: string[] = []
      if (block.lang) attrs.push(`lang=${block.lang}`)
      if (block.title) attrs.push(`title="${escapeAttr(block.title)}"`)
      const head = attrs.length ? `:::code{${attrs.join(',')}}` : ':::code'
      return [head, block.diff.trim(), ':::'].join('\n')
    }
    case 'criteria':
      return [
        ':::criteria',
        ...block.items.map((it) => `- [${it.met ? 'x' : ' '}] ${it.label}`),
        ':::'
      ].join('\n')
    case 'questions':
      return [
        ':::questions',
        ...block.items.map(
          (q) => `- question(id=${q.id}${q.resolved ? ', resolved' : ''}) ${q.text}`
        ),
        ':::'
      ].join('\n')
    case 'decisions':
      return [
        ':::decisions',
        ...block.items.map(
          (d) =>
            `- decision(id=${d.id}${d.status !== 'proposed' ? `, ${d.status}` : ''}) ${d.title}`
        ),
        ':::'
      ].join('\n')
    case 'risks':
      return [
        ':::risks',
        ...block.items.map((r) => `- risk(id=${r.id}, severity=${r.severity}) ${r.title}`),
        ':::'
      ].join('\n')
    case 'timeline':
      return [
        ':::timeline',
        ...block.items.map(
          (p) =>
            `- phase() ${p.done ? 'done ' : ''}${p.label}${p.date ? ` @ ${p.date}` : ''}`
        ),
        ':::'
      ].join('\n')
    case 'matrix': {
      const head = block.question ? `:::matrix{q="${escapeAttr(block.question)}"}` : ':::matrix'
      const crit = block.criteria.length ? [`criteria: ${block.criteria.join(', ')}`] : []
      const opts = block.options.map(
        (o) => `- option(id=${o.id}) ${o.text} | ${o.cells.join(' | ')}`
      )
      const win = block.winner ? [`winner: ${block.winner}`] : []
      return [head, ...crit, ...opts, ...win, ':::'].join('\n')
    }
    case 'tasks':
      return block.items
        .map((it) => {
          const box = it.status === 'done' ? 'x' : it.status === 'doing' ? '/' : ' '
          return `- [${box}] ${it.label}`
        })
        .join('\n')
    default: {
      const _exhaustive: never = block
      throw new Error(`unknown block kind: ${JSON.stringify((block as { kind?: string }).kind)}`)
    }
  }
}

export function serializeBody(blocks: Block[]): string {
  return blocks.map(serializeBlock).join('\n\n').trim() + '\n'
}

export function serializePlan(doc: PlanDoc): string {
  return stringifyFrontmatter(doc.meta as Record<string, unknown>, serializeBody(doc.blocks))
}
