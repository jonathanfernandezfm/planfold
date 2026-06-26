import type { AgentEvent } from '../../shared/agent'

/** Sentinel pair the agent wraps its final deliverable in. Exported so the
 *  contract spec (runner.ts) and the classifier can never drift apart. */
export const PLAN_FENCE = {
  start: '<<<PLANFOLD_PLAN>>>',
  end: '<<<END_PLANFOLD_PLAN>>>'
} as const

/** Spec injected into the agent system prompt. Mirrors editProtocolSpec() in
 *  src/shared/plan-format/edits.ts — prompt and parser share one source. */
export function outputProtocolSpec(): string {
  return [
    'OUTPUT DELIVERY — You may explore and think out loud first; that scratch text is shown to the user but is NOT saved into the plan.',
    'The FINAL deliverable must be emitted exactly once, as your last output, wrapped between these two sentinel lines (each on its own line):',
    PLAN_FENCE.start,
    '<the full deliverable — the plan document, or for edits your SEARCH/REPLACE blocks>',
    PLAN_FENCE.end,
    'Rules:',
    `1. Everything you write BEFORE ${PLAN_FENCE.start} is treated as scratch/thinking and is discarded from the saved plan.`,
    `2. Open ${PLAN_FENCE.start} on its own line only when you are ready to emit the deliverable. Emit the deliverable, then ${PLAN_FENCE.end} on its own line, then stop.`,
    `3. Never put either sentinel inside the deliverable. The text between the sentinels is captured verbatim.`,
    '4. Output nothing after the closing sentinel.'
  ].join('\n')
}

type State = 'before' | 'inside' | 'after'

export interface PlanExtractor {
  /** Feed an incoming AgentEvent; returns the events to forward to the renderer. */
  push(event: AgentEvent): AgentEvent[]
}

export function createPlanExtractor(): PlanExtractor {
  let state: State = 'before'
  let held = '' // unclassified tail that may begin a partial sentinel
  let beforeBuf = '' // commentary accumulated in 'before'

  const classifyText = (chunk: string): AgentEvent[] => {
    const out: AgentEvent[] = []
    let buf = held + chunk
    held = ''
    while (state !== 'after') {
      const sentinel = state === 'before' ? PLAN_FENCE.start : PLAN_FENCE.end
      const idx = buf.indexOf(sentinel)
      if (idx === -1) {
        const keep = sentinel.length - 1
        const safe = buf.length > keep ? buf.slice(0, buf.length - keep) : ''
        held = buf.length > keep ? buf.slice(buf.length - keep) : buf
        if (state === 'before') beforeBuf += safe
        else if (safe) out.push({ type: 'text', text: safe })
        return out
      }
      const segment = buf.slice(0, idx)
      buf = buf.slice(idx + sentinel.length)
      if (state === 'before') {
        beforeBuf += segment
        if (beforeBuf) out.push({ type: 'thinking', text: beforeBuf })
        beforeBuf = ''
        state = 'inside'
      } else {
        if (segment) out.push({ type: 'text', text: segment })
        state = 'after'
      }
    }
    held = '' // 'after': discard any remainder
    return out
  }

  const finish = (): AgentEvent[] => {
    const out: AgentEvent[] = []
    if (state === 'before') {
      beforeBuf += held
      held = ''
      if (beforeBuf.trim()) out.push({ type: 'text', text: beforeBuf })
      beforeBuf = ''
    } else if (state === 'inside') {
      if (held) out.push({ type: 'text', text: held })
      held = ''
    }
    state = 'after'
    return out
  }

  return {
    push(event) {
      if (event.type === 'text') return classifyText(event.text)
      if (event.type === 'done' || event.type === 'error') return [...finish(), event]
      return [event] // thinking / activity pass through unchanged
    }
  }
}
