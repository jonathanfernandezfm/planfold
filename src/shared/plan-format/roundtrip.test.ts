import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { parsePlan } from './parse'
import { serializePlan } from './serialize'
import type { PlanDoc } from './types'

const fixture = readFileSync(join(__dirname, 'fixtures/canonical-plan.md'), 'utf8')
const extended = readFileSync(join(__dirname, 'fixtures/extended-blocks.md'), 'utf8')

describe('round-trip', () => {
  it('parse → serialize → parse is a fixed point on canonical input', () => {
    const once = parsePlan(fixture)
    const reparsed = parsePlan(serializePlan(once))
    expect(reparsed.blocks).toEqual(once.blocks)
    expect(reparsed.meta).toEqual(once.meta)
  })

  it('preserves block order and kinds', () => {
    const doc = parsePlan(fixture)
    expect(doc.blocks.map((b) => b.kind)).toEqual(['prose', 'fork', 'diagram', 'tasks'])
  })

  it('parse → serialize → parse is a fixed point on the extended-blocks fixture', () => {
    const once = parsePlan(extended)
    const reparsed = parsePlan(serializePlan(once))
    expect(reparsed.blocks).toEqual(once.blocks)
    expect(reparsed.meta).toEqual(once.meta)
  })
})

it('round-trips a fork question containing quotes and backslashes', () => {
  const doc: PlanDoc = {
    meta: { status: 'todo' },
    blocks: [
      {
        kind: 'fork',
        question: 'Enable "strict" mode (path C:\\src)?',
        options: [
          { id: 'a', text: 'Yes', selected: true },
          { id: 'b', text: 'No', selected: false }
        ]
      }
    ]
  }
  const reparsed = parsePlan(serializePlan(doc))
  expect(reparsed.blocks).toEqual(doc.blocks)
})

it('round-trips code titles and matrix questions containing quotes and backslashes', () => {
  const doc: PlanDoc = {
    meta: { status: 'todo' },
    blocks: [
      {
        kind: 'code',
        title: 'Use "quoted" path \\ temp',
        diff: '+line'
      },
      {
        kind: 'matrix',
        question: 'Use "quoted" path \\ temp?',
        criteria: ['fit'],
        options: [{ id: 'a', text: 'A', cells: ['high'] }]
      }
    ]
  }
  const reparsed = parsePlan(serializePlan(doc))
  expect(reparsed.blocks).toEqual(doc.blocks)
})

it('round-trips a decisions block (proposed/accepted/rejected)', () => {
  const doc: PlanDoc = {
    meta: { status: 'doing' },
    blocks: [
      {
        kind: 'decisions',
        items: [
          { id: '001', title: 'Adopt Postgres for the primary store', status: 'accepted' },
          { id: '002', title: 'Use Mongo — team lacks ops experience', status: 'rejected' },
          { id: '003', title: 'Default to REST until a gRPC need appears', status: 'proposed' }
        ]
      }
    ]
  }
  const reparsed = parsePlan(serializePlan(doc))
  expect(reparsed.blocks).toEqual(doc.blocks)
})

it('round-trips a risks block (high/med/low severities)', () => {
  const doc: PlanDoc = {
    meta: { status: 'doing' },
    blocks: [
      {
        kind: 'risks',
        items: [
          { id: '001', severity: 'high', title: 'Data loss — back up the vault before migration' },
          { id: '002', severity: 'med', title: 'Scope creep — strict change control' },
          { id: '003', severity: 'low', title: 'Timezone bugs — store timestamps in UTC' }
        ]
      }
    ]
  }
  const reparsed = parsePlan(serializePlan(doc))
  expect(reparsed.blocks).toEqual(doc.blocks)
})

it('round-trips a timeline block (done/not-done, with/without date)', () => {
  const doc: PlanDoc = {
    meta: { status: 'doing' },
    blocks: [
      {
        kind: 'timeline',
        items: [
          { label: 'Discovery — user interviews', date: '2026-06-01', done: true },
          { label: 'Build core — implement the editor', date: '2026-07-01', done: false },
          { label: 'Launch', done: false }
        ]
      }
    ]
  }
  const reparsed = parsePlan(serializePlan(doc))
  expect(reparsed.blocks).toEqual(doc.blocks)
})
