import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { mapCodexEvent } from './map-codex'
import type { AgentEvent } from '../../shared/agent'

const fixture = readFileSync(join(__dirname, 'fixtures/codex-stream.jsonl'), 'utf8')

describe('mapCodexEvent', () => {
  it('ignores non-object lines', () => {
    expect(mapCodexEvent(null)).toEqual([])
    expect(mapCodexEvent('string')).toEqual([])
  })

  it('maps an agent_message item.completed to a text event', () => {
    const line = JSON.parse(
      '{"type":"item.completed","item":{"id":"i","type":"agent_message","text":"hi"}}'
    )
    expect(mapCodexEvent(line)).toEqual([{ type: 'text', text: 'hi' }])
  })

  it('does NOT emit text on item.started for agent_message', () => {
    const line = JSON.parse(
      '{"type":"item.started","item":{"id":"i","type":"agent_message","text":"partial"}}'
    )
    expect(mapCodexEvent(line)).toEqual([])
  })

  it('maps a command_execution item.started to a bash activity', () => {
    const line = JSON.parse(
      '{"type":"item.started","item":{"id":"i","type":"command_execution","command":"ls"}}'
    )
    expect(mapCodexEvent(line)).toEqual([
      { type: 'activity', activity: { tool: 'command_execution', kind: 'bash', detail: 'ls' } }
    ])
  })

  it('maps turn.failed to an error event', () => {
    const line = JSON.parse('{"type":"turn.failed","message":"boom"}')
    expect(mapCodexEvent(line)).toEqual([{ type: 'error', message: 'boom' }])
  })

  it('parses every line of the captured fixture and yields at least one text event', () => {
    const events: AgentEvent[] = []
    for (const raw of fixture.split('\n')) {
      const trimmed = raw.trim()
      if (!trimmed) continue
      events.push(...mapCodexEvent(JSON.parse(trimmed)))
    }
    expect(events.some((e) => e.type === 'text')).toBe(true)
  })
})
