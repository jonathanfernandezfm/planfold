import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { mapClaudeEvent, describeTool, activityKind } from './map'

const lines = readFileSync(join(__dirname, 'fixtures/sample-stream.jsonl'), 'utf8')
  .split('\n')
  .filter((l) => l.trim())
  .map((l) => JSON.parse(l))

describe('mapClaudeEvent', () => {
  it('maps a text_delta to a text event', () => {
    expect(mapClaudeEvent(lines[1])).toEqual([{ type: 'text', text: '# Migrate auth' }])
  })

  it('maps an assistant tool_use to an activity event with detail', () => {
    expect(mapClaudeEvent(lines[2])).toEqual([
      { type: 'activity', activity: { tool: 'Read', kind: 'read', detail: 'auth/session.ts' } }
    ])
  })

  it('ignores system, result, and unknown events', () => {
    expect(mapClaudeEvent(lines[0])).toEqual([])
    expect(mapClaudeEvent(lines[4])).toEqual([])
    expect(mapClaudeEvent({ type: 'ping' })).toEqual([])
    expect(mapClaudeEvent('not an object')).toEqual([])
  })
})

describe('mapClaudeEvent thinking', () => {
  it('maps a thinking_delta to a thinking event', () => {
    const line = {
      type: 'stream_event',
      event: {
        type: 'content_block_delta',
        index: 0,
        delta: { type: 'thinking_delta', thinking: 'considering…' }
      }
    }
    expect(mapClaudeEvent(line)).toEqual([{ type: 'thinking', text: 'considering…' }])
  })
})

describe('describeTool', () => {
  it('describes common tools from their input', () => {
    expect(describeTool('Read', { file_path: 'a.ts' })).toBe('a.ts')
    expect(describeTool('Grep', { pattern: 'foo' })).toBe('foo')
    expect(describeTool('Glob', { pattern: '**/*.ts' })).toBe('**/*.ts')
    expect(describeTool('Bash', { command: 'ls' })).toBe('ls')
    expect(describeTool('Unknown', {})).toBe('')
  })
})

describe('activityKind', () => {
  it('maps tool names to kinds, defaulting to tool', () => {
    expect(activityKind('Read')).toBe('read')
    expect(activityKind('Grep')).toBe('grep')
    expect(activityKind('Mystery')).toBe('tool')
  })
})
