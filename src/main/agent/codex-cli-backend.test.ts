import { describe, it, expect, vi } from 'vitest'
import { EventEmitter } from 'events'
import { CodexCliBackend, buildCodexArgs, buildCodexInput } from './codex-cli-backend'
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

describe('CodexCliBackend', () => {
  it('has the codex-cli id and label', () => {
    const b = new CodexCliBackend()
    expect(b.id).toBe('codex-cli')
    expect(b.label).toBe('Codex CLI')
  })

  it('spawns codex with exec/--json/read-only/skip-git-repo-check and cwd=dirs[0], prompt via stdin', () => {
    const child = fakeChild()
    const stdin = { setDefaultEncoding: vi.fn(), on: vi.fn(), end: vi.fn() }
    ;(child as never as { stdin: unknown }).stdin = stdin
    const spawn = vi.fn().mockReturnValue(child)
    new CodexCliBackend({ spawn: spawn as never, contractContent: 'C' }).start(
      { task: 'T', contextDirs: ['/repo'], backendId: 'codex-cli' },
      () => {}
    )
    const [cmd, args, opts] = spawn.mock.calls[0]
    expect(cmd).toBe('codex')
    // No positional PROMPT arg — it must travel via stdin to survive cmd.exe.
    expect(args).toEqual(['exec', '--json', '--sandbox', 'read-only', '--skip-git-repo-check'])
    expect(opts).toEqual({ cwd: '/repo', shell: true })
    expect(stdin.end).toHaveBeenCalledTimes(1)
    const input = stdin.end.mock.calls[0][0] as string
    expect(input).toContain('C')
    expect(input).toContain('T')
  })

  it('does not emit any prompt positional (arg-splitting guard)', () => {
    expect(buildCodexArgs({ task: 'multi word task', backendId: 'codex-cli' })).toEqual([
      'exec',
      '--json',
      '--sandbox',
      'read-only',
      '--skip-git-repo-check'
    ])
    expect(buildCodexInput({ task: 'multi word task' }, 'C')).toContain('multi word task')
  })

  it('clamps codex effort to high when xhigh is requested', () => {
    expect(buildCodexArgs({ task: 'T', effort: 'xhigh' })).toContain('reasoning_effort=high')
  })

  it('omits --model for a Claude model id but passes Codex ids through', () => {
    expect(buildCodexArgs({ task: 'T', model: 'claude-opus-4-8' })).not.toContain('--model')
    const codexArgs = buildCodexArgs({ task: 'T', model: 'gpt-5.5' })
    expect(codexArgs).toContain('--model')
    expect(codexArgs).toContain('gpt-5.5')
  })

  it('maps an agent_message line to a text event and ends with done on close', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    const events: AgentEvent[] = []
    new CodexCliBackend({ spawn: spawn as never, contractContent: 'C' }).start(
      { task: 'T', backendId: 'codex-cli' },
      (e) => events.push(e)
    )
    child.stdout.emit(
      'data',
      '{"type":"item.completed","item":{"id":"i","type":"agent_message","text":"# Plan"}}\n'
    )
    child.emit('close', 0)
    expect(events).toContainEqual({ type: 'text', text: '# Plan' })
    expect(events[events.length - 1]).toEqual({ type: 'done', ok: true })
  })

  it('appends validated extraArgs to the codex arg list', () => {
    const child = fakeChild()
    const stdin = { setDefaultEncoding: vi.fn(), on: vi.fn(), end: vi.fn() }
    ;(child as never as { stdin: unknown }).stdin = stdin
    const spawn = vi.fn().mockReturnValue(child)
    new CodexCliBackend({ spawn: spawn as never, contractContent: 'C' }).start(
      { task: 'T', extraArgs: ['--verbose', 'rm -rf /'], backendId: 'codex-cli' },
      () => {}
    )
    const args = spawn.mock.calls[0][1] as string[]
    const baseEnd = args.indexOf('--skip-git-repo-check')
    expect(args.slice(baseEnd + 1)).toEqual(['--verbose'])
  })

  it('kills the child and emits an error when timeoutMs elapses', () => {
    vi.useFakeTimers()
    const child = fakeChild()
    const stdin = { setDefaultEncoding: vi.fn(), on: vi.fn(), end: vi.fn() }
    ;(child as never as { stdin: unknown }).stdin = stdin
    const spawn = vi.fn().mockReturnValue(child)
    const events: AgentEvent[] = []
    new CodexCliBackend({ spawn: spawn as never, contractContent: 'C' }).start(
      { task: 'T', timeoutMs: 500, backendId: 'codex-cli' },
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
    const handle = new CodexCliBackend({ spawn: spawn as never, contractContent: 'C' }).start(
      { task: 'T', timeoutMs: 500, backendId: 'codex-cli' },
      (e) => events.push(e)
    )
    handle.cancel()
    vi.advanceTimersByTime(1000)
    expect(events).toEqual([])
    vi.useRealTimers()
  })
})
