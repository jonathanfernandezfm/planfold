import type { PlanDoc, TaskStatus } from './types'

export function withForkSelection(doc: PlanDoc, blockIndex: number, optionId: string): PlanDoc {
  const blocks = doc.blocks.map((block, i) => {
    if (i !== blockIndex || block.kind !== 'fork') return block
    return {
      ...block,
      options: block.options.map((o) => ({ ...o, selected: o.id === optionId }))
    }
  })
  return { ...doc, blocks }
}

export function withTaskStatus(
  doc: PlanDoc,
  blockIndex: number,
  itemIndex: number,
  status: TaskStatus
): PlanDoc {
  const blocks = doc.blocks.map((block, i) => {
    if (i !== blockIndex || block.kind !== 'tasks') return block
    return {
      ...block,
      items: block.items.map((it, j) => (j === itemIndex ? { ...it, status } : it))
    }
  })
  return { ...doc, blocks }
}

export function withStatus(doc: PlanDoc, status: string): PlanDoc {
  return { ...doc, meta: { ...doc.meta, status } }
}

export function withProseEdit(doc: PlanDoc, blockIndex: number, markdown: string): PlanDoc {
  const blocks = doc.blocks.map((block, i) =>
    i === blockIndex && block.kind === 'prose' ? { ...block, markdown } : block
  )
  return { ...doc, blocks }
}

export function withCriteriaToggle(
  doc: PlanDoc,
  blockIndex: number,
  itemIndex: number,
  met: boolean
): PlanDoc {
  const blocks = doc.blocks.map((block, i) => {
    if (i !== blockIndex || block.kind !== 'criteria') return block
    return {
      ...block,
      items: block.items.map((it, j) => (j === itemIndex ? { ...it, met } : it))
    }
  })
  return { ...doc, blocks }
}

export function withQuestionToggle(
  doc: PlanDoc,
  blockIndex: number,
  itemIndex: number,
  resolved: boolean
): PlanDoc {
  const blocks = doc.blocks.map((block, i) => {
    if (i !== blockIndex || block.kind !== 'questions') return block
    return {
      ...block,
      items: block.items.map((it, j) => (j === itemIndex ? { ...it, resolved } : it))
    }
  })
  return { ...doc, blocks }
}

export function withMatrixWinner(doc: PlanDoc, blockIndex: number, optionId: string): PlanDoc {
  const blocks = doc.blocks.map((block, i) => {
    if (i !== blockIndex || block.kind !== 'matrix') return block
    return { ...block, winner: optionId }
  })
  return { ...doc, blocks }
}
