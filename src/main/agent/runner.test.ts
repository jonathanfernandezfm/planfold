import { describe, it, expect, vi } from 'vitest'
import { EventEmitter } from 'events'
import { runAgent } from './runner'
import type { AgentEvent } from '../../shared/agent'

function fakeChild() {
  const child = new EventEmitter() as EventEmitter & {
    stdout: EventEmitter & { setEncoding: () => void }
    stderr: EventEmitter & { setEncoding: () => void }
    kill: () => void
  }
  const stdout = new EventEmitter() as EventEmitter & { setEncoding: () => void }
  stdout.setEncoding = () => {}
  child.stdout = stdout
  const stderr = new EventEmitter() as EventEmitter & { setEncoding: () => void }
  stderr.setEncoding = () => {}
  child.stderr = stderr
  child.kill = vi.fn()
  return child
}

describe('runAgent', () => {
  it('streams text + activity events then a done event on close', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    const events: AgentEvent[] = []

    runAgent({ task: 'Plan auth migration' }, (e) => events.push(e), {
      spawn: spawn as never,
      contractContent: 'you are a planner'
    })

    child.stdout.emit(
      'data',
      '{"type":"stream_event","event":{"type":"content_block_delta","delta":{"type":"text_delta","text":"# Plan"}}}\n'
    )
    child.stdout.emit(
      'data',
      '{"type":"assistant","message":{"content":[{"type":"tool_use","name":"Read","input":{"file_path":"a.ts"}}]}}\n'
    )
    child.emit('close', 0)

    expect(events).toEqual([
      { type: 'text', text: '# Plan' },
      { type: 'activity', activity: { tool: 'Read', kind: 'read', detail: 'a.ts' } },
      { type: 'done', ok: true }
    ])
  })

  it('passes the expected claude flags and cwd', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    runAgent({ task: 'T', contextDir: '/repo' }, () => {}, { spawn: spawn as never, contractContent: 'SYSTEM' })

    const [cmd, args, opts] = spawn.mock.calls[0]
    expect(cmd).toBe('claude')
    expect(args).toEqual([
      '-p', 'T',
      '--output-format', 'stream-json',
      '--verbose',
      '--include-partial-messages',
      '--permission-mode', 'dontAsk',
      '--allowedTools', 'Read,Grep,Glob',
      '--append-system-prompt', 'SYSTEM'
    ])
    expect(opts).toEqual({ cwd: '/repo' })
  })

  it('emits an error event when the process errors', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    const events: AgentEvent[] = []
    runAgent({ task: 'T' }, (e) => events.push(e), { spawn: spawn as never, contractContent: 'SYSTEM' })
    child.emit('error', new Error('spawn failed'))
    expect(events).toEqual([{ type: 'error', message: 'spawn failed' }])
  })

  it('does not emit done after cancel', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    const events: AgentEvent[] = []
    const handle = runAgent({ task: 'T' }, (e) => events.push(e), { spawn: spawn as never, contractContent: 'SYSTEM' })
    handle.cancel()
    child.emit('close', 0)
    expect(events).toEqual([])
  })
})
