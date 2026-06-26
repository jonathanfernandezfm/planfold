import { describe, it, expect, vi } from 'vitest'
import { EventEmitter } from 'events'
import { CodexCliBackend, buildCodexArgs } from './codex-cli-backend'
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

  it('spawns codex with exec/--json/read-only/skip-git-repo-check and cwd=dirs[0]', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    new CodexCliBackend({ spawn: spawn as never, contractContent: 'C' }).start(
      { task: 'T', contextDirs: ['/repo'], backendId: 'codex-cli' },
      () => {}
    )
    const [cmd, args, opts] = spawn.mock.calls[0]
    expect(cmd).toBe('codex')
    expect(args.slice(0, 5)).toEqual(['exec', '--json', '--sandbox', 'read-only', '--skip-git-repo-check'])
    const prompt = args[5]
    expect(prompt).toContain('C')
    expect(prompt).toContain('T')
    expect(opts).toEqual({ cwd: '/repo', shell: true })
  })

  it('clamps codex effort to high when xhigh is requested', () => {
    expect(buildCodexArgs({ task: 'T', effort: 'xhigh' }, 'C')).toContain('reasoning_effort=high')
  })

  it('omits --model for a Claude model id but passes Codex ids through', () => {
    expect(buildCodexArgs({ task: 'T', model: 'claude-opus-4-8' }, 'C')).not.toContain('--model')
    const codexArgs = buildCodexArgs({ task: 'T', model: 'gpt-5-codex' }, 'C')
    expect(codexArgs).toContain('--model')
    expect(codexArgs).toContain('gpt-5-codex')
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
})
