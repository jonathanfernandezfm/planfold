import { describe, it, expect, vi } from 'vitest'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

vi.mock('electron', () => ({
  app: { getPath: () => '' },
  safeStorage: {
    isEncryptionAvailable: () => false,
    encryptString: (s: string) => Buffer.from(s, 'utf8'),
    decryptString: (b: Buffer) => b.toString('utf8')
  }
}))

import { CodexApiBackend, type CodexTransport, mapResponsesEvent } from './codex-api-backend'
import type { AgentEvent } from '../../shared/agent'

const TURN_1_EVENTS = [
  { type: 'response.reasoning_summary_text.delta', delta: 'considering…' },
  { type: 'response.output_text.delta', delta: '# Plan\n' },
  { type: 'response.output_text.delta', delta: '## Approach\n' }
]

function fakeTransport(): CodexTransport {
  let turn = 0
  return {
    stream() {
      const current = turn++
      const events = current === 0 ? TURN_1_EVENTS : []
      return {
        async *[Symbol.asyncIterator]() {
          for (const e of events) yield e
        },
        async finalResponse() {
          if (current === 0) {
            return {
              output: [
                { type: 'message', content: '# Plan\n## Approach\n' },
                {
                  type: 'function_call',
                  name: 'Read',
                  arguments: JSON.stringify({ file_path: 'src/auth.ts' }),
                  call_id: 'call_01'
                }
              ]
            }
          }
          return { output: [{ type: 'message', content: 'done' }] }
        }
      }
    }
  }
}

describe('mapResponsesEvent', () => {
  it('maps output_text delta to text and reasoning delta to thinking', () => {
    expect(mapResponsesEvent({ type: 'response.output_text.delta', delta: 'hi' })).toEqual([
      { type: 'text', text: 'hi' }
    ])
    expect(
      mapResponsesEvent({ type: 'response.reasoning_summary_text.delta', delta: 'mm' })
    ).toEqual([{ type: 'thinking', text: 'mm' }])
    expect(mapResponsesEvent(null)).toEqual([])
  })
})

describe('CodexApiBackend', () => {
  it('produces the AgentEvent sequence from a streamed tool-using run', async () => {
    const events: AgentEvent[] = []
    const backend = new CodexApiBackend({
      transport: fakeTransport(),
      getKey: async () => 'unused-with-fake-transport'
    })
    await new Promise<void>((done) => {
      backend.start({ task: 'plan it', contextDirs: [process.cwd()], backendId: 'codex-api' }, (e) => {
        events.push(e)
        if (e.type === 'done' || e.type === 'error') done()
      })
    })
    expect(events).toEqual([
      { type: 'thinking', text: 'considering…' },
      { type: 'text', text: '# Plan\n' },
      { type: 'text', text: '## Approach\n' },
      { type: 'activity', activity: { tool: 'Read', kind: 'read', detail: 'src/auth.ts' } },
      { type: 'done', ok: true }
    ])
  })

  it('emits an error when no key is configured and no transport is injected', async () => {
    const events: AgentEvent[] = []
    const backend = new CodexApiBackend({ getKey: async () => null })
    await new Promise<void>((done) => {
      backend.start({ task: 'x', backendId: 'codex-api' }, (e) => {
        events.push(e)
        if (e.type === 'error') done()
      })
    })
    expect(events[0]).toEqual({ type: 'error', message: expect.stringContaining('No OpenAI API key') })
  })

  it('does not emit a terminal event after cancel()', async () => {
    const events: AgentEvent[] = []
    const backend = new CodexApiBackend({ transport: fakeTransport(), getKey: async () => 'x' })
    const handle = backend.start({ task: 'x', contextDirs: [process.cwd()], backendId: 'codex-api' }, (e) =>
      events.push(e)
    )
    handle.cancel()
    await new Promise((r) => setTimeout(r, 20))
    expect(events.some((e) => e.type === 'done' || e.type === 'error')).toBe(false)
  })

  it('emits exactly one timeout error and no second terminal event when timeoutMs elapses', async () => {
    // A transport that hangs forever (never yields from the async iterator).
    const hangingTransport: CodexTransport = {
      stream(_params, signal) {
        return {
          // eslint-disable-next-line require-yield
          async *[Symbol.asyncIterator]() {
            await new Promise<void>((_resolve, reject) => {
              signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
            })
          },
          async finalResponse() {
            return { output: [] }
          }
        }
      }
    }
    vi.useFakeTimers()
    const events: AgentEvent[] = []
    const backend = new CodexApiBackend({ transport: hangingTransport, getKey: async () => 'x' })
    backend.start({ task: 'x', contextDirs: [process.cwd()], timeoutMs: 500, backendId: 'codex-api' }, (e) =>
      events.push(e)
    )
    vi.advanceTimersByTime(500)
    // Allow microtasks to settle (the abort propagates through async machinery).
    await Promise.resolve()
    await Promise.resolve()
    expect(events).toEqual([{ type: 'error', message: 'Plan generation timed out after 500ms' }])
    vi.useRealTimers()
  })

  it('emits an error terminal event when the tool loop hits the iteration cap', async () => {
    const events: AgentEvent[] = []
    // A transport that ALWAYS returns a function_call turn, so the loop runs to
    // MAX_ITERATIONS (20) and falls through to the error settle.
    const loopingTransport: CodexTransport = {
      stream() {
        return {
          async *[Symbol.asyncIterator]() {
            /* no stream deltas — only the finalResponse matters */
          },
          async finalResponse() {
            return {
              output: [
                {
                  type: 'function_call',
                  name: 'Glob',
                  arguments: JSON.stringify({ pattern: '*' }),
                  call_id: 'call_loop'
                }
              ]
            }
          }
        }
      }
    }
    // Empty temp cwd so Glob returns '(no matches)' without touching the repo.
    const cwd = mkdtempSync(join(tmpdir(), 'planfold-cap-'))
    const backend = new CodexApiBackend({ transport: loopingTransport, getKey: async () => 'x' })
    await new Promise<void>((done, reject) => {
      const timer = setTimeout(
        () => reject(new Error('iteration-cap test timed out')),
        10_000
      )
      backend.start({ task: 'loop forever', contextDirs: [cwd], backendId: 'codex-api' }, (e) => {
        events.push(e)
        if (e.type === 'done' || e.type === 'error') {
          clearTimeout(timer)
          done()
        }
      })
    })
    const terminal = events[events.length - 1]
    expect(terminal.type).toBe('error')
    const activities = events.filter((e) => e.type === 'activity')
    expect(activities.length).toBeGreaterThanOrEqual(20)
  })

  it('status() reports ready when the stored key decrypts cleanly', async () => {
    const backend = new CodexApiBackend({ statusKind: async () => 'ready' })
    expect(await backend.status()).toEqual({
      id: 'codex-api',
      ready: true,
      detail: 'API key set'
    })
  })

  it('status() reports not-ready with a re-enter hint when the stored key is corrupt', async () => {
    const backend = new CodexApiBackend({ statusKind: async () => 'corrupt' })
    const s = await backend.status()
    expect(s.ready).toBe(false)
    expect(s.detail).toMatch(/re-enter/)
  })

  it('status() reports not-ready with an add-key hint when no key is stored', async () => {
    const backend = new CodexApiBackend({ statusKind: async () => 'absent' })
    const s = await backend.status()
    expect(s.ready).toBe(false)
    expect(s.detail).toMatch(/No API key/)
  })
})
