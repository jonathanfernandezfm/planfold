import { describe, it, expect } from 'vitest'
import { serializeBlock, serializeBody, serializePlan } from './serialize'
import type { Block, PlanDoc } from './types'

describe('serializeBlock', () => {
  it('serializes a fork in canonical form', () => {
    const block: Block = {
      kind: 'fork',
      question: 'Where should auth state live?',
      why: 'shallow tree, SSR next',
      options: [
        { id: 'store', text: 'Store + selector', selected: false },
        { id: 'context', text: 'Context + hook', selected: true }
      ]
    }
    expect(serializeBlock(block)).toBe(
      [
        ':::fork{q="Where should auth state live?"}',
        '- option(id=store) Store + selector',
        '- option(id=context, selected) Context + hook',
        'why: shallow tree, SSR next',
        ':::'
      ].join('\n')
    )
  })

  it('serializes a task list with three statuses', () => {
    const block: Block = {
      kind: 'tasks',
      items: [
        { label: 'done one', status: 'done' },
        { label: 'doing two', status: 'doing' },
        { label: 'todo three', status: 'todo' }
      ]
    }
    expect(serializeBlock(block)).toBe('- [x] done one\n- [/] doing two\n- [ ] todo three')
  })

  it('serializes a diagram', () => {
    const block: Block = { kind: 'diagram', diagramKind: 'flow', source: 'A -> B' }
    expect(serializeBlock(block)).toBe(':::diagram{kind=flow}\nA -> B\n:::')
  })

  it('serializes a callout', () => {
    const block: Block = {
      kind: 'callout',
      calloutKind: 'warning',
      markdown: '**Heads up:** clear the cache.'
    }
    expect(serializeBlock(block)).toBe(
      [':::callout{kind=warning}', '**Heads up:** clear the cache.', ':::'].join('\n')
    )
  })

  it('serializes a ref block, trimming trailing space on label-less chips', () => {
    const block: Block = {
      kind: 'ref',
      files: [
        { path: 'src/auth/session.ts', label: 'Session singleton' },
        { path: 'src/auth/index.ts', label: '' }
      ]
    }
    expect(serializeBlock(block)).toBe(
      [
        ':::ref',
        '- file(src/auth/session.ts) Session singleton',
        '- file(src/auth/index.ts)',
        ':::'
      ].join('\n')
    )
  })

  it('serializes a code block with lang and title', () => {
    const block: Block = {
      kind: 'code',
      lang: 'ts',
      title: 'useAuth signature',
      diff: '-old\n+new'
    }
    expect(serializeBlock(block)).toBe(
      ':::code{lang=ts,title="useAuth signature"}\n-old\n+new\n:::'
    )
  })

  it('escapes quotes and backslashes in code titles', () => {
    const block: Block = {
      kind: 'code',
      title: 'Use "quoted" path \\ temp',
      diff: '+line'
    }
    expect(serializeBlock(block)).toBe(
      ':::code{title="Use \\"quoted\\" path \\\\ temp"}\n+line\n:::'
    )
  })

  it('serializes a bare code block (no attributes)', () => {
    const block: Block = { kind: 'code', diff: '+x' }
    expect(serializeBlock(block)).toBe(':::code\n+x\n:::')
  })

  it('serializes a criteria block with met and unmet items', () => {
    const block: Block = {
      kind: 'criteria',
      items: [
        { label: 'Session expires after 15 min idle', met: false },
        { label: 'useAuth returns null until hydrated', met: true }
      ]
    }
    expect(serializeBlock(block)).toBe(
      [':::criteria', '- [ ] Session expires after 15 min idle', '- [x] useAuth returns null until hydrated', ':::'].join('\n')
    )
  })

  it('serializes a questions block, only emitting resolved when set', () => {
    const block: Block = {
      kind: 'questions',
      items: [
        { id: 'q1', text: 'Do we need server-side hydration?', resolved: false },
        { id: 'q2', text: 'Router root or app shell?', resolved: true }
      ]
    }
    expect(serializeBlock(block)).toBe(
      [
        ':::questions',
        '- question(id=q1) Do we need server-side hydration?',
        '- question(id=q2, resolved) Router root or app shell?',
        ':::'
      ].join('\n')
    )
  })

  it('serializes a decisions block, only emitting non-proposed statuses', () => {
    const block: Block = {
      kind: 'decisions',
      items: [
        { id: '001', title: 'Adopt Postgres for the primary store', status: 'accepted' },
        { id: '002', title: 'Use Mongo — team lacks ops experience', status: 'rejected' },
        { id: '003', title: 'Default to REST until a gRPC need appears', status: 'proposed' }
      ]
    }
    expect(serializeBlock(block)).toBe(
      [
        ':::decisions',
        '- decision(id=001, accepted) Adopt Postgres for the primary store',
        '- decision(id=002, rejected) Use Mongo — team lacks ops experience',
        '- decision(id=003) Default to REST until a gRPC need appears',
        ':::'
      ].join('\n')
    )
  })

  it('serializes a timeline block, emitting done flag and optional date', () => {
    const block: Block = {
      kind: 'timeline',
      items: [
        { label: 'Discovery — user interviews', date: '2026-06-01', done: true },
        { label: 'Build core — implement the editor', date: '2026-07-01', done: false },
        { label: 'Launch', done: false }
      ]
    }
    expect(serializeBlock(block)).toBe(
      [
        ':::timeline',
        '- phase() done Discovery — user interviews @ 2026-06-01',
        '- phase() Build core — implement the editor @ 2026-07-01',
        '- phase() Launch',
        ':::'
      ].join('\n')
    )
  })

  it('serializes a matrix with question, criteria, options, and winner', () => {
    const block: Block = {
      kind: 'matrix',
      question: 'Auth state location?',
      criteria: ['simplicity', 'SSR-fit', 'refactor-cost'],
      options: [
        { id: 'store', text: 'Store + selector', cells: ['high', 'low', 'med'] },
        { id: 'context', text: 'Context + hook', cells: ['high', 'high', 'low'] }
      ],
      winner: 'context'
    }
    expect(serializeBlock(block)).toBe(
      [
        ':::matrix{q="Auth state location?"}',
        'criteria: simplicity, SSR-fit, refactor-cost',
        '- option(id=store) Store + selector | high | low | med',
        '- option(id=context) Context + hook | high | high | low',
        'winner: context',
        ':::'
      ].join('\n')
    )
  })

  it('serializes a matrix without question or winner (bare head, no winner line)', () => {
    const block: Block = {
      kind: 'matrix',
      question: '',
      criteria: ['cost'],
      options: [{ id: 'a', text: 'A', cells: ['high'] }]
    }
    expect(serializeBlock(block)).toBe(
      [':::matrix', 'criteria: cost', '- option(id=a) A | high', ':::'].join('\n')
    )
  })

  it('throws on an unknown block kind', () => {
    const bogus = { kind: 'nope', markdown: 'x' } as unknown as Parameters<typeof serializeBlock>[0]
    expect(() => serializeBlock(bogus)).toThrow(/unknown block kind/)
  })

  it('escapes quotes and backslashes in matrix questions', () => {
    const block: Block = {
      kind: 'matrix',
      question: 'Use "quoted" path \\ temp?',
      criteria: ['fit'],
      options: [{ id: 'a', text: 'A', cells: ['high'] }]
    }
    expect(serializeBlock(block)).toBe(
      ':::matrix{q="Use \\"quoted\\" path \\\\ temp?"}\ncriteria: fit\n- option(id=a) A | high\n:::'
    )
  })
})

describe('serializeBlock fork escaping', () => {
  it('escapes a double quote in the question', () => {
    const out = serializeBlock({
      kind: 'fork',
      question: 'Use "strict"?',
      options: []
    })
    expect(out.split('\n')[0]).toBe(':::fork{q="Use \\"strict\\"?"}')
  })
})

describe('serializeBody', () => {
  it('joins blocks with a blank line', () => {
    const blocks: Block[] = [
      { kind: 'prose', markdown: '# Title' },
      { kind: 'tasks', items: [{ label: 'one', status: 'todo' }] }
    ]
    expect(serializeBody(blocks)).toBe('# Title\n\n- [ ] one\n')
  })
})

describe('serializePlan', () => {
  it('emits frontmatter + body', () => {
    const doc: PlanDoc = {
      meta: { status: 'doing' },
      blocks: [{ kind: 'prose', markdown: '# Title' }]
    }
    const out = serializePlan(doc)
    expect(out).toContain('status: doing')
    expect(out.trimStart().startsWith('---')).toBe(true)
    expect(out).toContain('# Title')
  })
})
