import { describe, it, expect } from 'vitest'
import { mapOpenCodeEvent } from './map-opencode'

describe('mapOpenCodeEvent', () => {
  it('ignores non-object lines', () => {
    expect(mapOpenCodeEvent(null)).toEqual([])
    expect(mapOpenCodeEvent('string')).toEqual([])
  })

  it('maps a text event to a text AgentEvent', () => {
    const line = JSON.parse(
      '{"type":"text","timestamp":1,"sessionID":"s","part":{"type":"text","text":"# Plan","time":{"end":1}}}'
    )
    expect(mapOpenCodeEvent(line)).toEqual([{ type: 'text', text: '# Plan' }])
  })

  it('does not emit text when the part has no text', () => {
    const line = JSON.parse('{"type":"text","part":{"type":"text","text":""}}')
    expect(mapOpenCodeEvent(line)).toEqual([])
  })

  it('maps a reasoning event to a thinking AgentEvent', () => {
    const line = JSON.parse(
      '{"type":"reasoning","timestamp":1,"sessionID":"s","part":{"type":"reasoning","text":"Considering the format.","time":{"end":1}}}'
    )
    expect(mapOpenCodeEvent(line)).toEqual([{ type: 'thinking', text: 'Considering the format.' }])
  })

  it('maps a tool_use bash event to a bash activity using state.title', () => {
    const line = JSON.parse(
      '{"type":"tool_use","timestamp":1,"sessionID":"s","part":{"type":"tool","tool":"bash","state":{"status":"completed","title":"ls -la","input":{"command":"ls -la"}}}}'
    )
    expect(mapOpenCodeEvent(line)).toEqual([
      { type: 'activity', activity: { tool: 'bash', kind: 'bash', detail: 'ls -la' } }
    ])
  })

  it('falls back to a useful input field when state.title is absent', () => {
    const line = JSON.parse(
      '{"type":"tool_use","part":{"type":"tool","tool":"read","state":{"status":"completed","input":{"filePath":"src/main.ts"}}}}'
    )
    expect(mapOpenCodeEvent(line)).toEqual([
      { type: 'activity', activity: { tool: 'read', kind: 'read', detail: 'src/main.ts' } }
    ])
  })

  it('classifies an edit tool as an edit activity', () => {
    const line = JSON.parse(
      '{"type":"tool_use","part":{"type":"tool","tool":"edit","state":{"status":"completed","title":"Edit foo.ts"}}}'
    )
    expect(mapOpenCodeEvent(line)).toEqual([
      { type: 'activity', activity: { tool: 'edit', kind: 'edit', detail: 'Edit foo.ts' } }
    ])
  })

  it('classifies an unknown tool as a generic tool activity', () => {
    const line = JSON.parse('{"type":"tool_use","part":{"type":"tool","tool":"webfetch","state":{}}}')
    expect(mapOpenCodeEvent(line)).toEqual([
      { type: 'activity', activity: { tool: 'webfetch', kind: 'tool', detail: 'webfetch' } }
    ])
  })

  it('maps an error event to an error AgentEvent, preferring data.message', () => {
    const line = JSON.parse(
      '{"type":"error","timestamp":1,"sessionID":"s","error":{"name":"ProviderError","data":{"message":"No provider configured"}}}'
    )
    expect(mapOpenCodeEvent(line)).toEqual([{ type: 'error', message: 'No provider configured' }])
  })

  it('falls back to error.name when no data.message is present', () => {
    const line = JSON.parse('{"type":"error","error":{"name":"AbortError"}}')
    expect(mapOpenCodeEvent(line)).toEqual([{ type: 'error', message: 'AbortError' }])
  })

  it('returns [] for unknown and step boundary lines', () => {
    expect(mapOpenCodeEvent(JSON.parse('{"type":"step_start","part":{}}'))).toEqual([])
    expect(mapOpenCodeEvent(JSON.parse('{"type":"step_finish","part":{}}'))).toEqual([])
    expect(mapOpenCodeEvent(JSON.parse('{"type":"message.updated","properties":{}}'))).toEqual([])
    expect(mapOpenCodeEvent(JSON.parse('{}'))).toEqual([])
  })

  it('parses a multi-line NDJSON stream into an ordered event list', () => {
    const stream = [
      '{"type":"tool_use","part":{"type":"tool","tool":"glob","state":{"status":"completed","title":"Glob"}}}',
      '{"type":"reasoning","part":{"type":"reasoning","text":"thinking..."}}',
      '{"type":"text","part":{"type":"text","text":"# Plan"}}',
      '{"type":"step_finish","part":{}}'
    ].join('\n')
    const events = []
    for (const raw of stream.split('\n')) {
      const trimmed = raw.trim()
      if (!trimmed) continue
      events.push(...mapOpenCodeEvent(JSON.parse(trimmed)))
    }
    expect(events).toEqual([
      { type: 'activity', activity: { tool: 'glob', kind: 'glob', detail: 'Glob' } },
      { type: 'thinking', text: 'thinking...' },
      { type: 'text', text: '# Plan' }
    ])
  })
})
