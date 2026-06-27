import { describe, it, expect } from 'vitest'
import { parsePlan, parseBlocks } from './parse'

describe('parsePlan frontmatter', () => {
  it('reads status and extra fields, defaulting status to todo', () => {
    const raw = '---\nstatus: doing\nversion: 4\nrepo: a/b\n---\n\n# Title\n'
    const doc = parsePlan(raw)
    expect(doc.meta.status).toBe('doing')
    expect(doc.meta.version).toBe(4)
    expect(doc.meta.repo).toBe('a/b')
  })

  it('defaults status to "todo" when frontmatter is missing', () => {
    const doc = parsePlan('# Title\n\nbody')
    expect(doc.meta.status).toBe('todo')
  })

  it('normalizes a non-string numeric status to "todo"', () => {
    const doc = parsePlan('---\nstatus: 42\n---\n\n# x\n')
    expect(doc.meta.status).toBe('todo')
  })

  it('normalizes a non-string boolean status to "todo"', () => {
    const doc = parsePlan('---\nstatus: true\n---\n\n# x\n')
    expect(doc.meta.status).toBe('todo')
  })

  it('keeps a valid string status when present', () => {
    const doc = parsePlan('---\nstatus: doing\n---\n\n# x\n')
    expect(doc.meta.status).toBe('doing')
  })
})

describe('parseBlocks', () => {
  it('captures a prose block', () => {
    const blocks = parseBlocks('# Title\n\nSome prose.')
    expect(blocks).toEqual([{ kind: 'prose', markdown: '# Title\n\nSome prose.' }])
  })

  it('parses a fork with options, selection, and rationale', () => {
    const body = [
      ':::fork{q="Where should auth state live?"}',
      '- option(id=store) Store + selector',
      '- option(id=context, selected) Context + hook',
      '- option(id=url) URL + loader',
      'why: shallow tree, SSR next',
      ':::'
    ].join('\n')
    const blocks = parseBlocks(body)
    expect(blocks).toHaveLength(1)
    expect(blocks[0]).toEqual({
      kind: 'fork',
      question: 'Where should auth state live?',
      why: 'shallow tree, SSR next',
      options: [
        { id: 'store', text: 'Store + selector', selected: false },
        { id: 'context', text: 'Context + hook', selected: true },
        { id: 'url', text: 'URL + loader', selected: false }
      ]
    })
  })

  it('parses a diagram block', () => {
    const body = ':::diagram{kind=flow}\nA -> B -> C\n:::'
    expect(parseBlocks(body)).toEqual([
      { kind: 'diagram', diagramKind: 'flow', source: 'A -> B -> C' }
    ])
  })

  it('parses a callout block with kind and markdown body', () => {
    const body = ':::callout{kind=warning}\n**Heads up:** clear the cache.\n:::'
    expect(parseBlocks(body)).toEqual([
      { kind: 'callout', calloutKind: 'warning', markdown: '**Heads up:** clear the cache.' }
    ])
  })

  it('defaults a callout with no attributes to kind=note', () => {
    const body = ':::callout\nJust a note.\n:::'
    expect(parseBlocks(body)).toEqual([
      { kind: 'callout', calloutKind: 'note', markdown: 'Just a note.' }
    ])
  })

  it('parses a ref block with file chips (label optional)', () => {
    const body = [
      ':::ref',
      '- file(src/auth/session.ts) Session singleton + token state',
      '- file(src/auth/useAuth.ts) Hook consumers',
      '- file(src/auth/index.ts)',
      ':::'
    ].join('\n')
    expect(parseBlocks(body)).toEqual([
      {
        kind: 'ref',
        files: [
          { path: 'src/auth/session.ts', label: 'Session singleton + token state' },
          { path: 'src/auth/useAuth.ts', label: 'Hook consumers' },
          { path: 'src/auth/index.ts', label: '' }
        ]
      }
    ])
  })

  it('parses a code diff block with optional lang and title', () => {
    const body = [
      ':::code{lang=ts,title="useAuth signature"}',
      '-export function useAuth(): Token { return singleton }',
      '+export function useAuth(): AuthState {',
      '+  return useContext(AuthContext)',
      '+}',
      ':::'
    ].join('\n')
    expect(parseBlocks(body)).toEqual([
      {
        kind: 'code',
        lang: 'ts',
        title: 'useAuth signature',
        diff: [
          '-export function useAuth(): Token { return singleton }',
          '+export function useAuth(): AuthState {',
          '+  return useContext(AuthContext)',
          '+}'
        ].join('\n')
      }
    ])
  })

  it('parses a bare code block (no attributes)', () => {
    const body = ':::code\n+const x = 1\n:::'
    expect(parseBlocks(body)).toEqual([{ kind: 'code', diff: '+const x = 1' }])
  })

  it('parses a contiguous task list with three statuses', () => {
    const body = '- [x] done one\n- [/] doing two\n- [ ] todo three'
    expect(parseBlocks(body)).toEqual([
      {
        kind: 'tasks',
        items: [
          { label: 'done one', status: 'done' },
          { label: 'doing two', status: 'doing' },
          { label: 'todo three', status: 'todo' }
        ]
      }
    ])
  })

  it('parses a criteria block with met and unmet items', () => {
    const body = [':::criteria', '- [ ] Session expires after 15 min idle', '- [x] useAuth returns null until hydrated', ':::'].join('\n')
    expect(parseBlocks(body)).toEqual([
      {
        kind: 'criteria',
        items: [
          { label: 'Session expires after 15 min idle', met: false },
          { label: 'useAuth returns null until hydrated', met: true }
        ]
      }
    ])
  })

  it('parses a questions block with id and resolved flag', () => {
    const body = [
      ':::questions',
      '- question(id=q1) Do we need server-side hydration of the token?',
      '- question(id=q2, resolved) Should the context live at router root or app shell?',
      ':::'
    ].join('\n')
    expect(parseBlocks(body)).toEqual([
      {
        kind: 'questions',
        items: [
          { id: 'q1', text: 'Do we need server-side hydration of the token?', resolved: false },
          { id: 'q2', text: 'Should the context live at router root or app shell?', resolved: true }
        ]
      }
    ])
  })

  it('parses a decisions block with id and status (defaulting to proposed)', () => {
    const body = [
      ':::decisions',
      '- decision(id=001, accepted) Adopt Postgres for the primary store',
      '- decision(id=002, rejected) Use Mongo — team lacks operational experience',
      '- decision(id=003) Default to REST until a gRPC need appears',
      ':::'
    ].join('\n')
    expect(parseBlocks(body)).toEqual([
      {
        kind: 'decisions',
        items: [
          { id: '001', title: 'Adopt Postgres for the primary store', status: 'accepted' },
          { id: '002', title: 'Use Mongo — team lacks operational experience', status: 'rejected' },
          { id: '003', title: 'Default to REST until a gRPC need appears', status: 'proposed' }
        ]
      }
    ])
  })

  it('parses a risks block with id and severity (defaulting to low)', () => {
    const body = [
      ':::risks',
      '- risk(id=001, severity=high) Data loss — back up the vault before migration',
      '- risk(id=002, severity=med) Scope creep — strict change control',
      '- risk(id=003, severity=low) Timezone bugs — store timestamps in UTC',
      ':::'
    ].join('\n')
    expect(parseBlocks(body)).toEqual([
      {
        kind: 'risks',
        items: [
          { id: '001', severity: 'high', title: 'Data loss — back up the vault before migration' },
          { id: '002', severity: 'med', title: 'Scope creep — strict change control' },
          { id: '003', severity: 'low', title: 'Timezone bugs — store timestamps in UTC' }
        ]
      }
    ])
  })

  it('parses a timeline block with done flag and optional date', () => {
    const body = [
      ':::timeline',
      '- phase() done Discovery — user interviews @ 2026-06-01',
      '- phase() Build core — implement the editor @ 2026-07-01',
      '- phase() Launch',
      ':::'
    ].join('\n')
    expect(parseBlocks(body)).toEqual([
      {
        kind: 'timeline',
        items: [
          { label: 'Discovery — user interviews', date: '2026-06-01', done: true },
          { label: 'Build core — implement the editor', date: '2026-07-01', done: false },
          { label: 'Launch', done: false }
        ]
      }
    ])
  })

  it('parses a matrix block with criteria, options, cells, and winner', () => {
    const body = [
      ':::matrix{q="Auth state location?"}',
      'criteria: simplicity, SSR-fit, refactor-cost',
      '- option(id=store) Store + selector | high | low | med',
      '- option(id=context) Context + hook | high | high | low',
      '- option(id=url) URL + loader | low | high | high',
      'winner: context',
      ':::'
    ].join('\n')
    expect(parseBlocks(body)).toEqual([
      {
        kind: 'matrix',
        question: 'Auth state location?',
        criteria: ['simplicity', 'SSR-fit', 'refactor-cost'],
        options: [
          { id: 'store', text: 'Store + selector', cells: ['high', 'low', 'med'] },
          { id: 'context', text: 'Context + hook', cells: ['high', 'high', 'low'] },
          { id: 'url', text: 'URL + loader', cells: ['low', 'high', 'high'] }
        ],
        winner: 'context'
      }
    ])
  })

  it('pads matrix option cells to the criteria count and omits winner when absent', () => {
    const body = [
      ':::matrix',
      'criteria: simplicity, fit, cost',
      '- option(id=a) A | high',
      ':::'
    ].join('\n')
    expect(parseBlocks(body)).toEqual([
      {
        kind: 'matrix',
        question: '',
        criteria: ['simplicity', 'fit', 'cost'],
        options: [{ id: 'a', text: 'A', cells: ['high', '', ''] }],
        winner: undefined
      }
    ])
  })

  it('keeps prose, fork, and tasks as separate ordered blocks', () => {
    const body = [
      'Intro prose.',
      '',
      ':::fork{q="Q?"}',
      '- option(id=a, selected) A',
      '- option(id=b) B',
      ':::',
      '',
      '- [ ] first step'
    ].join('\n')
    const blocks = parseBlocks(body)
    expect(blocks.map((b) => b.kind)).toEqual(['prose', 'fork', 'tasks'])
  })
})
