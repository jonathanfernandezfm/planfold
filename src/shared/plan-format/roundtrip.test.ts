import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { parsePlan } from './parse'
import { serializePlan } from './serialize'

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
