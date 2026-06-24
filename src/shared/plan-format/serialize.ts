import matter from 'gray-matter'
import type { Block, PlanDoc } from './types'

export function serializeBlock(block: Block): string {
  switch (block.kind) {
    case 'prose':
      return block.markdown.trim()
    case 'fork': {
      const head = block.question ? `:::fork{q="${block.question}"}` : ':::fork'
      const options = block.options.map(
        (o) => `- option(id=${o.id}${o.selected ? ', selected' : ''}) ${o.text}`.trimEnd()
      )
      const why = block.why ? [`why: ${block.why}`] : []
      return [head, ...options, ...why, ':::'].join('\n')
    }
    case 'diagram':
      return [`:::diagram{kind=${block.diagramKind}}`, block.source, ':::'].join('\n')
    case 'tasks':
      return block.items
        .map((it) => {
          const box = it.status === 'done' ? 'x' : it.status === 'doing' ? '/' : ' '
          return `- [${box}] ${it.label}`
        })
        .join('\n')
  }
}

export function serializeBody(blocks: Block[]): string {
  return blocks.map(serializeBlock).join('\n\n').trim() + '\n'
}

export function serializePlan(doc: PlanDoc): string {
  return matter.stringify(serializeBody(doc.blocks), doc.meta)
}
