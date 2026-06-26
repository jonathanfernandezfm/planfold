import { describe, it, expect } from 'vitest'
import type { AgentEvent } from '../../shared/agent'
import { createPlanExtractor, PLAN_FENCE } from './plan-extractor'

function run(events: AgentEvent[]): AgentEvent[] {
  const ext = createPlanExtractor()
  const out: AgentEvent[] = []
  for (const e of events) out.push(...ext.push(e))
  return out
}

function textOf(events: AgentEvent[]): string {
  return events
    .filter((e): e is { type: 'text'; text: string } => e.type === 'text')
    .map((e) => e.text)
    .join('')
}

function thinkingOf(events: AgentEvent[]): string {
  return events
    .filter((e): e is { type: 'thinking'; text: string } => e.type === 'thinking')
    .map((e) => e.text)
    .join('')
}

describe('createPlanExtractor', () => {
  it('emits no text until done, then flushes the whole stream as one text (fallback)', () => {
    const out = run([
      { type: 'text', text: 'Hello ' },
      { type: 'text', text: 'world' },
      { type: 'done', ok: true }
    ])
    expect(out).toEqual([
      { type: 'text', text: 'Hello world' },
      { type: 'done', ok: true }
    ])
  })

  it('routes commentary to thinking and the fenced deliverable to text', () => {
    const out = run([
      { type: 'text', text: 'Let me explore.\n' },
      { type: 'text', text: `${PLAN_FENCE.start}\n# Title\nbody\n${PLAN_FENCE.end}` },
      { type: 'done', ok: true }
    ])
    expect(out).toEqual([
      { type: 'thinking', text: 'Let me explore.\n' },
      { type: 'text', text: '\n# Title\nbody\n' },
      { type: 'done', ok: true }
    ])
  })

  it('handles a START sentinel split across two chunks', () => {
    const out = run([
      { type: 'text', text: '<<<PLANFO' },
      { type: 'text', text: 'LD_PLAN>>>\nplan' },
      { type: 'done', ok: true }
    ])
    expect(out).toEqual([
      { type: 'text', text: '\nplan' },
      { type: 'done', ok: true }
    ])
    expect(textOf(out)).toBe('\nplan')
    expect(thinkingOf(out)).toBe('')
  })

  it('handles an END sentinel split across two chunks and discards trailing text', () => {
    const out = run([
      { type: 'text', text: `${PLAN_FENCE.start}keep` },
      { type: 'text', text: '<<<END_PLANFOLD' },
      { type: 'text', text: '_PLAN>>>trailing junk' },
      { type: 'done', ok: true }
    ])
    expect(out).toEqual([
      { type: 'text', text: 'keep' },
      { type: 'done', ok: true }
    ])
  })

  it('captures inside text when the fence is opened but never closed', () => {
    const out = run([
      { type: 'text', text: `notes${PLAN_FENCE.start}partial plan` },
      { type: 'done', ok: true }
    ])
    expect(out).toEqual([
      { type: 'thinking', text: 'notes' },
      { type: 'text', text: 'partial plan' },
      { type: 'done', ok: true }
    ])
  })

  it('discards content emitted after the END sentinel', () => {
    const out = run([
      { type: 'text', text: `${PLAN_FENCE.start}keep${PLAN_FENCE.end}junk` },
      { type: 'done', ok: true }
    ])
    expect(out).toEqual([
      { type: 'text', text: 'keep' },
      { type: 'done', ok: true }
    ])
    expect(textOf(out)).toBe('keep')
  })

  it('passes thinking, activity, and error events through unchanged', () => {
    const out = run([
      { type: 'thinking', text: 'x' },
      { type: 'activity', activity: { tool: 'Read', kind: 'read', detail: 'a.ts' } }
    ])
    expect(out).toEqual([
      { type: 'thinking', text: 'x' },
      { type: 'activity', activity: { tool: 'Read', kind: 'read', detail: 'a.ts' } }
    ])

    const errOut = run([{ type: 'error', message: 'boom' }])
    expect(errOut).toEqual([{ type: 'error', message: 'boom' }])
  })

  it('emits no text event for a whitespace-only before buffer on done', () => {
    const out = run([
      { type: 'text', text: '   ' },
      { type: 'done', ok: true }
    ])
    expect(out).toEqual([{ type: 'done', ok: true }])
  })

  it('captures SEARCH/REPLACE edit blocks as the deliverable in edit mode', () => {
    const deliverable = '<<<<<<< SEARCH\nold\n=======\nnew\n>>>>>>> REPLACE'
    const out = run([
      { type: 'text', text: 'Let me check the plan.\n' },
      { type: 'text', text: `${PLAN_FENCE.start}\n${deliverable}\n${PLAN_FENCE.end}` },
      { type: 'done', ok: true }
    ])
    expect(thinkingOf(out)).toBe('Let me check the plan.\n')
    expect(textOf(out)).toBe(`\n${deliverable}\n`)
  })

  it('treats a second START sentinel inside the deliverable as literal text', () => {
    const out = run([
      {
        type: 'text',
        text: `${PLAN_FENCE.start}plan ${PLAN_FENCE.start} more${PLAN_FENCE.end}`
      },
      { type: 'done', ok: true }
    ])
    expect(textOf(out)).toBe(`plan ${PLAN_FENCE.start} more`)
  })
})
