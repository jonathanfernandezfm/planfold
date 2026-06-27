import { describe, it, expect, vi } from 'vitest'
import { EventEmitter } from 'events'
import { OpenCodeCliBackend, buildOpenCodeArgs, buildOpenCodeInput } from './opencode-cli-backend'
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

describe('OpenCodeCliBackend', () => {
  it('has the opencode-cli id and label', () => {
    const b = new OpenCodeCliBackend()
    expect(b.id).toBe('opencode-cli')
    expect(b.label).toBe('OpenCode CLI')
  })

  it('spawns opencode with run/--format/json, cwd=dirs[0], shell:true, prompt via stdin', () => {
    const child = fakeChild()
    const stdin = { setDefaultEncoding: vi.fn(), on: vi.fn(), end: vi.fn() }
    ;(child as never as { stdin: unknown }).stdin = stdin
    const spawn = vi.fn().mockReturnValue(child)
    new OpenCodeCliBackend({ spawn: spawn as never, contractContent: 'C' }).start(
      { task: 'T', contextDirs: ['/repo'], backendId: 'opencode-cli' },
      () => {}
    )
    const [cmd, args, opts] = spawn.mock.calls[0]
    expect(cmd).toBe('opencode')
    // No positional PROMPT arg — it must travel via stdin to survive the shell.
    expect(args).toEqual(['run', '--format', 'json'])
    expect(opts).toEqual({ cwd: '/repo', shell: true })
    expect(stdin.end).toHaveBeenCalledTimes(1)
    const input = stdin.end.mock.calls[0][0] as string
    expect(input).toContain('C')
    expect(input).toContain('T')
  })

  it('does not emit any prompt positional (arg-splitting guard)', () => {
    expect(buildOpenCodeArgs({ task: 'multi word task', backendId: 'opencode-cli' })).toEqual([
      'run',
      '--format',
      'json'
    ])
    expect(buildOpenCodeInput({ task: 'multi word task' }, 'C')).toContain('multi word task')
  })

  it('omits --model for a bare model id but forwards provider/model ids', () => {
    expect(buildOpenCodeArgs({ task: 'T', model: 'opencode' })).not.toContain('--model')
    const args = buildOpenCodeArgs({ task: 'T', model: 'anthropic/claude-sonnet-4-6' })
    expect(args).toContain('--model')
    expect(args).toContain('anthropic/claude-sonnet-4-6')
  })

  it('maps xhigh effort to --variant max', () => {
    const args = buildOpenCodeArgs({ task: 'T', effort: 'xhigh' })
    expect(args).toContain('--variant')
    expect(args).toContain('max')
  })

  it('drops low effort (no --variant)', () => {
    expect(buildOpenCodeArgs({ task: 'T', effort: 'low' })).not.toContain('--variant')
  })

  it('maps a text line to a text event and ends with done on close', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    const events: AgentEvent[] = []
    new OpenCodeCliBackend({ spawn: spawn as never, contractContent: 'C' }).start(
      { task: 'T', backendId: 'opencode-cli' },
      (e) => events.push(e)
    )
    child.stdout.emit(
      'data',
      '{"type":"text","timestamp":1,"sessionID":"s","part":{"type":"text","text":"# Plan"}}\n'
    )
    child.emit('close', 0)
    expect(events).toContainEqual({ type: 'text', text: '# Plan' })
    expect(events[events.length - 1]).toEqual({ type: 'done', ok: true })
  })

  it('settles exactly one terminal event when an error line precedes a non-zero close', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    const events: AgentEvent[] = []
    new OpenCodeCliBackend({ spawn: spawn as never, contractContent: 'C' }).start(
      { task: 'T', backendId: 'opencode-cli' },
      (e) => events.push(e)
    )
    child.stdout.emit(
      'data',
      '{"type":"error","timestamp":1,"sessionID":"s","error":{"name":"ProviderError","data":{"message":"No provider configured"}}}\n'
    )
    child.emit('close', 1)
    const terminal = events.filter((e) => e.type === 'error' || e.type === 'done')
    expect(terminal).toHaveLength(1)
    expect(terminal[0]).toEqual({ type: 'error', message: 'No provider configured' })
  })

  it('kills the child and emits an error when timeoutMs elapses', () => {
    vi.useFakeTimers()
    const child = fakeChild()
    const stdin = { setDefaultEncoding: vi.fn(), on: vi.fn(), end: vi.fn() }
    ;(child as never as { stdin: unknown }).stdin = stdin
    const spawn = vi.fn().mockReturnValue(child)
    const events: AgentEvent[] = []
    new OpenCodeCliBackend({ spawn: spawn as never, contractContent: 'C' }).start(
      { task: 'T', timeoutMs: 500, backendId: 'opencode-cli' },
      (e) => events.push(e)
    )
    expect(child.kill).not.toHaveBeenCalled()
    vi.advanceTimersByTime(500)
    expect(child.kill).toHaveBeenCalledTimes(1)
    expect(events).toEqual([{ type: 'error', message: 'Plan generation timed out after 500ms' }])
    child.emit('close', null)
    expect(events).toHaveLength(1)
    vi.useRealTimers()
  })

  it('clears the timeout on cancel so it never fires', () => {
    vi.useFakeTimers()
    const child = fakeChild()
    const stdin = { setDefaultEncoding: vi.fn(), on: vi.fn(), end: vi.fn() }
    ;(child as never as { stdin: unknown }).stdin = stdin
    const spawn = vi.fn().mockReturnValue(child)
    const events: AgentEvent[] = []
    const handle = new OpenCodeCliBackend({ spawn: spawn as never, contractContent: 'C' }).start(
      { task: 'T', timeoutMs: 500, backendId: 'opencode-cli' },
      (e) => events.push(e)
    )
    handle.cancel()
    vi.advanceTimersByTime(1000)
    expect(events).toEqual([])
    vi.useRealTimers()
  })

  it('reports ready when isInstalled returns true', () => {
    const b = new OpenCodeCliBackend({ isInstalled: () => true })
    expect(b.status()).toEqual({ id: 'opencode-cli', ready: true, detail: 'Installed' })
  })

  it('reports not-ready when isInstalled returns false', () => {
    const b = new OpenCodeCliBackend({ isInstalled: () => false })
    expect(b.status()).toEqual({
      id: 'opencode-cli',
      ready: false,
      detail: '`opencode` not found on PATH'
    })
  })
})
