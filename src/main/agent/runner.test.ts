import { describe, it, expect, vi } from 'vitest'
import { EventEmitter } from 'events'
import {
  runAgent,
  buildPrompt,
  CREATE_CONTRACT,
  REVISE_CONTRACT,
  EDIT_CONTRACT,
  validateExtraArgs
} from './runner'
import { PLAN_FENCE } from './plan-extractor'
import type { AgentEvent } from '../../shared/agent'

function fakeChild() {
  const child = new EventEmitter() as EventEmitter & {
    stdout: EventEmitter & { setEncoding: () => void }
    stderr: EventEmitter & { setEncoding: () => void }
    stdin: { setDefaultEncoding: () => void; on: () => void; end: ReturnType<typeof vi.fn> }
    kill: ReturnType<typeof vi.fn>
  }
  const stdout = new EventEmitter() as EventEmitter & { setEncoding: () => void }
  stdout.setEncoding = () => {}
  child.stdout = stdout
  const stderr = new EventEmitter() as EventEmitter & { setEncoding: () => void }
  stderr.setEncoding = () => {}
  child.stderr = stderr
  child.stdin = { setDefaultEncoding: () => {}, on: () => {}, end: vi.fn() }
  child.kill = vi.fn()
  return child
}

/** Contract-file deps that avoid touching the real filesystem in tests. */
const noFs = {
  writeContractFile: () => '<contract-file>',
  removeContractFile: () => {}
}

describe('runAgent', () => {
  it('streams text + activity events then a done event on close', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    const events: AgentEvent[] = []

    runAgent({ task: 'Plan auth migration' }, (e) => events.push(e), {
      spawn: spawn as never,
      contractContent: 'you are a planner',
      ...noFs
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

  it('passes base flags and uses the first context dir as cwd; prompt via stdin', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    runAgent({ task: 'T', contextDirs: ['/repo'] }, () => {}, {
      spawn: spawn as never,
      contractContent: 'C',
      ...noFs
    })
    const [cmd, args, opts] = spawn.mock.calls[0]
    expect(cmd).toBe('claude')
    // No positional prompt, no inline `--append-system-prompt` text — both
    // would be split by cmd.exe under shell:true.
    expect(args).toEqual([
      '-p',
      '--output-format',
      'stream-json',
      '--verbose',
      '--include-partial-messages',
      '--permission-mode',
      'dontAsk',
      '--allowedTools',
      'Read,Grep,Glob',
      '--append-system-prompt-file',
      '<contract-file>'
    ])
    expect(opts).toEqual({ cwd: '/repo', shell: true })
    expect(child.stdin.end.mock.calls[0]?.[0]).toBe('T')
  })

  it('adds --model, --effort, and --add-dir for extra dirs', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    runAgent(
      { task: 'T', model: 'claude-opus-4-8', effort: 'high', contextDirs: ['/a', '/b', '/c'] },
      () => {},
      { spawn: spawn as never, contractContent: 'C', ...noFs }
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

  it('delivers the revise prompt (incl. current plan) via stdin, not as a positional', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    runAgent({ task: 'make it shorter', mode: 'revise', currentPlan: '# Existing' }, () => {}, {
      spawn: spawn as never,
      contractContent: 'C',
      ...noFs
    })
    const args = spawn.mock.calls[0][1] as string[]
    expect(args).not.toContain('make it shorter')
    const stdinInput = child.stdin.end.mock.calls[0]?.[0] as string
    expect(stdinInput).toContain('make it shorter')
    expect(stdinInput).toContain('# Existing')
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

  it('buildPrompt prepends INSTRUCTIONS block in create mode when customInstructions is set', () => {
    const prompt = buildPrompt({ task: 'plan the feature', customInstructions: 'Always include rollback section' })
    expect(prompt).toBe('--- INSTRUCTIONS ---\nAlways include rollback section\n--- END INSTRUCTIONS ---\n\nplan the feature')
  })

  it('buildPrompt prepends INSTRUCTIONS block in revise mode when customInstructions is set', () => {
    const prompt = buildPrompt({
      task: 'make it shorter',
      mode: 'revise',
      currentPlan: '# Existing',
      customInstructions: 'Use imperative tone'
    })
    expect(prompt).toBe('--- INSTRUCTIONS ---\nUse imperative tone\n--- END INSTRUCTIONS ---\n\nmake it shorter\n\n--- CURRENT PLAN (revise this; output the full updated plan) ---\n# Existing')
  })

  it('buildPrompt with blank/whitespace customInstructions produces output identical to omitting the field', () => {
    const withBlank = buildPrompt({ task: 'do it', customInstructions: '   ' })
    const withOmitted = buildPrompt({ task: 'do it' })
    expect(withBlank).toBe(withOmitted)
  })

  it('in edit mode writes EDIT_CONTRACT to the contract file', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    let written: string | undefined
    runAgent(
      { task: 'tweak', mode: 'edit', currentPlan: '# P' },
      () => {},
      {
        spawn: spawn as never,
        writeContractFile: (c) => {
          written = c
          return '<contract-file>'
        },
        removeContractFile: () => {}
      }
    )
    expect(written).toBe(EDIT_CONTRACT)
  })

  it('emits an error event when the process errors', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    const events: AgentEvent[] = []
    runAgent({ task: 'T' }, (e) => events.push(e), {
      spawn: spawn as never,
      contractContent: 'SYSTEM',
      ...noFs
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
      contractContent: 'SYSTEM',
      ...noFs
    })
    handle.cancel()
    child.emit('close', 0)
    expect(events).toEqual([])
  })

  it('removes the contract temp file on close', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    const removed: string[] = []
    runAgent(
      { task: 'T', contextDirs: ['/repo'] },
      () => {},
      {
        spawn: spawn as never,
        contractContent: 'C',
        writeContractFile: () => '<contract-file>',
        removeContractFile: (f) => removed.push(f)
      }
    )
    child.emit('close', 0)
    expect(removed).toEqual(['<contract-file>'])
  })

  it('appends validated extraArgs after the built-in args', () => {
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    runAgent(
      { task: 'T', extraArgs: ['--verbose', '--no-cache'] },
      () => {},
      { spawn: spawn as never, contractContent: 'C', ...noFs }
    )
    const args = spawn.mock.calls[0][1] as string[]
    const contractIndex = args.indexOf('<contract-file>')
    expect(args.slice(contractIndex + 1)).toEqual(['--verbose', '--no-cache'])
  })

  it('kills the child and emits an error when timeoutMs elapses', () => {
    vi.useFakeTimers()
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    const events: AgentEvent[] = []
    runAgent({ task: 'T', timeoutMs: 1000 }, (e) => events.push(e), {
      spawn: spawn as never,
      contractContent: 'C',
      ...noFs
    })
    expect(child.kill).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1000)
    expect(child.kill).toHaveBeenCalledTimes(1)
    expect(events).toEqual([{ type: 'error', message: 'Plan generation timed out after 1000ms' }])
    // A subsequent close is a no-op — already settled.
    child.emit('close', null)
    expect(events).toHaveLength(1)
    vi.useRealTimers()
  })

  it('clears the timeout on cancel so it never fires', () => {
    vi.useFakeTimers()
    const child = fakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    const events: AgentEvent[] = []
    const handle = runAgent({ task: 'T', timeoutMs: 1000 }, (e) => events.push(e), {
      spawn: spawn as never,
      contractContent: 'C',
      ...noFs
    })
    handle.cancel()
    vi.advanceTimersByTime(2000)
    expect(events).toEqual([])
    vi.useRealTimers()
  })
})

describe('validateExtraArgs', () => {
  it('returns [] for undefined/empty input', () => {
    expect(validateExtraArgs()).toEqual([])
    expect(validateExtraArgs([])).toEqual([])
  })

  it('keeps args matching the flag charset', () => {
    expect(validateExtraArgs(['--verbose', '--model=gpt-5', '-p', '/repo:sub', 'a.b'])).toEqual([
      '--verbose',
      '--model=gpt-5',
      '-p',
      '/repo:sub',
      'a.b'
    ])
  })

  it('drops args containing spaces, quotes, shell metacharacters, or backslashes', () => {
    const dropped: string[] = []
    const log = (_e: string, data?: unknown) => dropped.push(String(data))
    const kept = validateExtraArgs(
      ['ok', 'rm -rf /', 'a&b', 'c|d', 'e;f', '"q"', 'with space', 'back\\slash', 'tilde~', '$HOME'],
      log as never
    )
    expect(kept).toEqual(['ok'])
    expect(dropped).toEqual([
      'rm -rf /',
      'a&b',
      'c|d',
      'e;f',
      '"q"',
      'with space',
      'back\\slash',
      'tilde~',
      '$HOME'
    ])
  })

  it('does not log when no logger is supplied', () => {
    const kept = validateExtraArgs(['good', 'bad arg'])
    expect(kept).toEqual(['good'])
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
