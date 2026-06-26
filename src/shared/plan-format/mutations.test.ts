import { describe, it, expect } from 'vitest'
import {
  withForkSelection,
  withTaskStatus,
  withStatus,
  withProseEdit,
  withCriteriaToggle,
  withQuestionToggle,
  withMatrixWinner
} from './mutations'
import type { PlanDoc } from './types'

function sampleDoc(): PlanDoc {
  return {
    meta: { status: 'todo' },
    blocks: [
      { kind: 'prose', markdown: '# Title' },
      {
        kind: 'fork',
        question: 'Q?',
        options: [
          { id: 'a', text: 'A', selected: true },
          { id: 'b', text: 'B', selected: false }
        ]
      },
      {
        kind: 'tasks',
        items: [
          { label: 'one', status: 'todo' },
          { label: 'two', status: 'todo' }
        ]
      }
    ]
  }
}

describe('withForkSelection', () => {
  it('selects exactly one option and clears the rest', () => {
    const next = withForkSelection(sampleDoc(), 1, 'b')
    const fork = next.blocks[1]
    if (fork.kind !== 'fork') throw new Error('expected fork')
    expect(fork.options.map((o) => o.selected)).toEqual([false, true])
  })

  it('does not mutate the input document', () => {
    const doc = sampleDoc()
    withForkSelection(doc, 1, 'b')
    const fork = doc.blocks[1]
    if (fork.kind !== 'fork') throw new Error('expected fork')
    expect(fork.options[0].selected).toBe(true)
  })

  it('ignores a non-fork target index', () => {
    const next = withForkSelection(sampleDoc(), 0, 'b')
    expect(next.blocks[0]).toEqual({ kind: 'prose', markdown: '# Title' })
  })
})

describe('withTaskStatus', () => {
  it('updates a single task item status', () => {
    const next = withTaskStatus(sampleDoc(), 2, 1, 'done')
    const tasks = next.blocks[2]
    if (tasks.kind !== 'tasks') throw new Error('expected tasks')
    expect(tasks.items.map((t) => t.status)).toEqual(['todo', 'done'])
  })

  it('does not mutate the input document', () => {
    const doc = sampleDoc()
    withTaskStatus(doc, 2, 0, 'done')
    const tasks = doc.blocks[2]
    if (tasks.kind !== 'tasks') throw new Error('expected tasks')
    expect(tasks.items[0].status).toBe('todo')
  })
})

describe('withStatus', () => {
  it('sets the plan status in meta', () => {
    expect(withStatus(sampleDoc(), 'doing').meta.status).toBe('doing')
  })
})

describe('withProseEdit', () => {
  it('replaces a prose block markdown without mutating the input', () => {
    const doc = {
      meta: { status: 'todo' },
      blocks: [{ kind: 'prose', markdown: '# Old' } as const]
    }
    const next = withProseEdit(doc, 0, '# New\n\nbody')
    expect(next.blocks[0]).toEqual({ kind: 'prose', markdown: '# New\n\nbody' })
    expect(doc.blocks[0]).toEqual({ kind: 'prose', markdown: '# Old' })
  })

  it('ignores a non-prose target index', () => {
    const doc: PlanDoc = {
      meta: { status: 'todo' },
      blocks: [{ kind: 'tasks', items: [{ label: 'a', status: 'todo' }] }]
    }
    expect(withProseEdit(doc, 0, 'x').blocks[0]).toEqual(doc.blocks[0])
  })
})

describe('withCriteriaToggle', () => {
  function docWithCriteria(): PlanDoc {
    return {
      meta: { status: 'todo' },
      blocks: [
        { kind: 'prose', markdown: '# Title' },
        {
          kind: 'criteria',
          items: [
            { label: 'first', met: false },
            { label: 'second', met: true }
          ]
        }
      ]
    }
  }

  it('flips only the target criteria item', () => {
    const next = withCriteriaToggle(docWithCriteria(), 1, 0, true)
    const block = next.blocks[1]
    if (block.kind !== 'criteria') throw new Error('expected criteria')
    expect(block.items.map((c) => c.met)).toEqual([true, true])
  })

  it('does not mutate the input document', () => {
    const doc = docWithCriteria()
    withCriteriaToggle(doc, 1, 0, true)
    const block = doc.blocks[1]
    if (block.kind !== 'criteria') throw new Error('expected criteria')
    expect(block.items[0].met).toBe(false)
  })

  it('ignores a non-criteria target index', () => {
    const next = withCriteriaToggle(docWithCriteria(), 0, 0, true)
    expect(next.blocks[0]).toEqual({ kind: 'prose', markdown: '# Title' })
  })
})

describe('withQuestionToggle', () => {
  function docWithQuestions(): PlanDoc {
    return {
      meta: { status: 'todo' },
      blocks: [
        { kind: 'prose', markdown: '# Title' },
        {
          kind: 'questions',
          items: [
            { id: 'q1', text: 'Hydration?', resolved: false },
            { id: 'q2', text: 'Router root?', resolved: false }
          ]
        }
      ]
    }
  }

  it('flips only the target question resolved flag', () => {
    const next = withQuestionToggle(docWithQuestions(), 1, 0, true)
    const block = next.blocks[1]
    if (block.kind !== 'questions') throw new Error('expected questions')
    expect(block.items.map((q) => q.resolved)).toEqual([true, false])
  })

  it('does not mutate the input document', () => {
    const doc = docWithQuestions()
    withQuestionToggle(doc, 1, 0, true)
    const block = doc.blocks[1]
    if (block.kind !== 'questions') throw new Error('expected questions')
    expect(block.items[0].resolved).toBe(false)
  })

  it('ignores a non-questions target index', () => {
    const next = withQuestionToggle(docWithQuestions(), 0, 0, true)
    expect(next.blocks[0]).toEqual({ kind: 'prose', markdown: '# Title' })
  })
})

describe('withMatrixWinner', () => {
  function docWithMatrix(winner?: string): PlanDoc {
    return {
      meta: { status: 'todo' },
      blocks: [
        { kind: 'prose', markdown: '# Title' },
        {
          kind: 'matrix',
          question: 'Q?',
          criteria: ['cost'],
          options: [
            { id: 'a', text: 'A', cells: ['high'] },
            { id: 'b', text: 'B', cells: ['low'] }
          ],
          ...(winner !== undefined ? { winner } : {})
        }
      ]
    }
  }

  it('sets the winner and leaves options intact', () => {
    const next = withMatrixWinner(docWithMatrix(), 1, 'b')
    const block = next.blocks[1]
    if (block.kind !== 'matrix') throw new Error('expected matrix')
    expect(block.winner).toBe('b')
    expect(block.options.map((o) => o.id)).toEqual(['a', 'b'])
  })

  it('does not mutate the input document', () => {
    const doc = docWithMatrix('a')
    withMatrixWinner(doc, 1, 'b')
    const block = doc.blocks[1]
    if (block.kind !== 'matrix') throw new Error('expected matrix')
    expect(block.winner).toBe('a')
  })

  it('ignores a non-matrix target index', () => {
    const next = withMatrixWinner(docWithMatrix(), 0, 'b')
    expect(next.blocks[0]).toEqual({ kind: 'prose', markdown: '# Title' })
  })
})
