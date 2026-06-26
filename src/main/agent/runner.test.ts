import { describe, it, expect, vi } from 'vitest'
import { EventEmitter } from 'events'
import { runAgent, buildPrompt, CREATE_CONTRACT, REVISE_CONTRACT, EDIT_CONTRACT } from './runner'
import { PLAN_FENCE } from './plan-extractor'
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

  it('passes base flags and uses the first context dir as cwd', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    runAgent({ task: 'T', contextDirs: ['/repo'] }, () => {}, {
      spawn: spawn as never,
      contractContent: 'C'
    })
    const [cmd, args, opts] = spawn.mock.calls[0]
    expect(cmd).toBe('claude')
    expect(args.slice(0, 12)).toEqual([
      '-p',
      'T',
      '--output-format',
      'stream-json',
      '--verbose',
      '--include-partial-messages',
      '--permission-mode',
      'dontAsk',
      '--allowedTools',
      'Read,Grep,Glob',
      '--append-system-prompt',
      'C'
    ])
    expect(opts).toEqual({ cwd: '/repo', shell: true })
  })

  it('adds --model, --effort, and --add-dir for extra dirs', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    runAgent(
      { task: 'T', model: 'claude-opus-4-8', effort: 'high', contextDirs: ['/a', '/b', '/c'] },
      () => {},
      { spawn: spawn as never, contractContent: 'C' }
    )
    const args = spawn.mock.calls[0][1] as string[]
    expect(args).toContain('--model')
    expect(args[args.indexOf('--model') + 1]).toBe('claude-opus-4-8')
    expect(args[args.indexOf('--effort') + 1]).toBe('high')
    expect(args.filter((a) => a === '--add-dir')).toHaveLength(2)
    expect(args).toContain('/b')
    expect(args).toContain('/c')
    expect(spawn.mock.calls[0][2]).toEqual({ cwd: '/a', shell: true })
  })

  it('in revise mode includes the current plan in the prompt', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    runAgent({ task: 'make it shorter', mode: 'revise', currentPlan: '# Existing' }, () => {}, {
      spawn: spawn as never,
      contractContent: 'C'
    })
    const args = spawn.mock.calls[0][1] as string[]
    const prompt = args[args.indexOf('-p') + 1]
    expect(prompt).toContain('make it shorter')
    expect(prompt).toContain('# Existing')
  })

  it('buildPrompt in edit mode with focus includes the plan, focus, and CURRENT PLAN', () => {
    const prompt = buildPrompt({
      task: 'rename the heading',
      mode: 'edit',
      currentPlan: '# Old heading\n\nbody',
      focus: '# Old heading',
      editScope: 'section'
    })
    expect(prompt).toContain('# Old heading\n\nbody')
    expect(prompt).toContain('# Old heading')
    expect(prompt).toContain('CURRENT PLAN')
  })

  it('buildPrompt in edit mode without focus uses the whole-document guidance', () => {
    const prompt = buildPrompt({
      task: 'add a risks section',
      mode: 'edit',
      currentPlan: '# Plan\n\nbody'
    })
    expect(prompt).toContain('as a whole')
    expect(prompt).toContain('append')
  })

  it('buildPrompt prepends commands on create, one per line, ahead of the task', () => {
    const prompt = buildPrompt({ task: 'plan the feature', commands: ['/writing-plans', '/improve plan'] })
    expect(prompt).toBe('/writing-plans\n/improve plan\n\nplan the feature')
  })

  it('buildPrompt drops blank/whitespace command entries', () => {
    const prompt = buildPrompt({ task: 'do it', commands: ['  ', '/writing-plans'] })
    expect(prompt).toBe('/writing-plans\n\ndo it')
  })

  it('buildPrompt ignores commands in revise mode', () => {
    const prompt = buildPrompt({
      task: 'make it shorter',
      mode: 'revise',
      currentPlan: '# Existing',
      commands: ['/writing-plans']
    })
    expect(prompt).not.toContain('/writing-plans')
    expect(prompt).toContain('# Existing')
  })

  it('in edit mode selects EDIT_CONTRACT as the appended system prompt', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    runAgent({ task: 'tweak', mode: 'edit', currentPlan: '# P' }, () => {}, {
      spawn: spawn as never
    })
    const args = spawn.mock.calls[0][1] as string[]
    const contract = args[args.indexOf('--append-system-prompt') + 1]
    expect(contract).toBe(EDIT_CONTRACT)
  })

  it('emits an error event when the process errors', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    const events: AgentEvent[] = []
    runAgent({ task: 'T' }, (e) => events.push(e), {
      spawn: spawn as never,
      contractContent: 'SYSTEM'
    })
    child.emit('error', new Error('spawn failed'))
    expect(events).toEqual([{ type: 'error', message: 'spawn failed' }])
  })

  it('does not emit done after cancel', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    const events: AgentEvent[] = []
    const handle = runAgent({ task: 'T' }, (e) => events.push(e), {
      spawn: spawn as never,
      contractContent: 'SYSTEM'
    })
    handle.cancel()
    child.emit('close', 0)
    expect(events).toEqual([])
  })
})

describe('agent contracts', () => {
  for (const [name, c] of [
    ['CREATE_CONTRACT', CREATE_CONTRACT],
    ['REVISE_CONTRACT', REVISE_CONTRACT],
    ['EDIT_CONTRACT', EDIT_CONTRACT]
  ] as const) {
    it(`${name} includes the delivery-fence protocol`, () => {
      expect(c).toContain(PLAN_FENCE.start)
      expect(c).toContain(PLAN_FENCE.end)
    })
  }
})
