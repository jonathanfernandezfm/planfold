import { describe, it, expect, vi } from 'vitest'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

// The backend transitively imports ../secrets, which imports `electron` at module
// load time. In CI the real electron package throws ("failed to install correctly"),
// so stub it here. These tests never reach secrets (fake transport + getKey override).
vi.mock('electron', () => ({
  app: { getPath: () => '' },
  safeStorage: {
    isEncryptionAvailable: () => false,
    encryptString: (s: string) => Buffer.from(s, 'utf8'),
    decryptString: (b: Buffer) => b.toString('utf8')
  }
}))

import { AnthropicApiBackend, type AnthropicTransport } from './anthropic-api-backend'
import type { AgentEvent } from '../../shared/agent'

// Raw API stream events for one turn that ends in a tool_use (spike §4a).
const TURN_1 = [
  { type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'considering options…' } },
  { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: '# Plan\n' } },
  { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: '## Approach\n' } }
]

function fakeTransport(): AnthropicTransport {
  let turn = 0
  return {
    stream() {
      const current = turn++
      const events = current === 0 ? TURN_1 : []
      return {
        async *[Symbol.asyncIterator]() { for (const e of events) yield e },
        async finalMessage() {
          if (current === 0) {
            return {
              content: [
                { type: 'thinking', thinking: 'considering options…' },
                { type: 'text', text: '# Plan\n## Approach\n' },
                { type: 'tool_use', id: 'toolu_01', name: 'Read', input: { file_path: 'src/auth.ts' } }
              ],
              stop_reason: 'tool_use'
            }
          }
          // Second turn: model is satisfied → end_turn, no tools.
          return { content: [{ type: 'text', text: 'done' }], stop_reason: 'end_turn' }
        }
      }
    }
  }
}

describe('AnthropicApiBackend', () => {
  it('produces the AgentEvent sequence from a streamed tool-using run', async () => {
    const events: AgentEvent[] = []
    const backend = new AnthropicApiBackend({
      transport: fakeTransport(),
      getKey: async () => 'unused-with-fake-transport'
    })
    await new Promise<void>((done) => {
      backend.start({ task: 'plan it', contextDirs: [process.cwd()] }, (e) => {
        events.push(e)
        if (e.type === 'done' || e.type === 'error') done()
      })
    })
    expect(events).toEqual([
      { type: 'thinking', text: 'considering options…' },
      { type: 'text', text: '# Plan\n' },
      { type: 'text', text: '## Approach\n' },
      { type: 'activity', activity: { tool: 'Read', kind: 'read', detail: 'src/auth.ts' } },
      { type: 'done', ok: true }
    ])
  })

  it('emits an error when no key is configured and no transport is injected', async () => {
    const events: AgentEvent[] = []
    const backend = new AnthropicApiBackend({ getKey: async () => null })
    await new Promise<void>((done) => {
      backend.start({ task: 'x' }, (e) => { events.push(e); if (e.type === 'error') done() })
    })
    expect(events[0]).toEqual({ type: 'error', message: expect.stringContaining('No Anthropic API key') })
  })

  it('does not emit a terminal event after cancel()', async () => {
    const events: AgentEvent[] = []
    const backend = new AnthropicApiBackend({ transport: fakeTransport(), getKey: async () => 'x' })
    const handle = backend.start({ task: 'x', contextDirs: [process.cwd()] }, (e) => events.push(e))
    handle.cancel()
    await new Promise((r) => setTimeout(r, 20))
    expect(events.some((e) => e.type === 'done' || e.type === 'error')).toBe(false)
  })

  it('emits exactly one timeout error and no second terminal event when timeoutMs elapses', async () => {
    // A transport that hangs forever (never yields from the async iterator).
    const hangingTransport: AnthropicTransport = {
      stream(_params, signal) {
        return {
          // eslint-disable-next-line require-yield
          async *[Symbol.asyncIterator]() {
            await new Promise<void>((_resolve, reject) => {
              signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
            })
          },
          async finalMessage() {
            return { content: [], stop_reason: null }
          }
        }
      }
    }
    vi.useFakeTimers()
    const events: AgentEvent[] = []
    const backend = new AnthropicApiBackend({ transport: hangingTransport, getKey: async () => 'x' })
    backend.start({ task: 'x', contextDirs: [process.cwd()], timeoutMs: 500 }, (e) => events.push(e))
    vi.advanceTimersByTime(500)
    // Allow microtasks to settle (the abort propagates through async machinery).
    await Promise.resolve()
    await Promise.resolve()
    expect(events).toEqual([{ type: 'error', message: 'Plan generation timed out after 500ms' }])
    vi.useRealTimers()
  })

  it('emits an error terminal event when the tool loop hits the iteration cap', async () => {
    const events: AgentEvent[] = []
    // A transport that ALWAYS returns a tool-call turn, so the loop runs to
    // MAX_ITERATIONS (20) and falls through to the error settle.
    const loopingTransport: AnthropicTransport = {
      stream() {
        return {
          async *[Symbol.asyncIterator]() {
            /* no stream deltas — only the finalMessage matters */
          },
          async finalMessage() {
            return {
              content: [{ type: 'tool_use', id: 'toolu_loop', name: 'Glob', input: { pattern: '*' } }],
              stop_reason: 'tool_use'
            }
          }
        }
      }
    }
    // Empty temp cwd so Glob returns '(no matches)' without touching the repo.
    const cwd = mkdtempSync(join(tmpdir(), 'planfold-cap-'))
    const backend = new AnthropicApiBackend({ transport: loopingTransport, getKey: async () => 'x' })
    await new Promise<void>((done, reject) => {
      const timer = setTimeout(
        () => reject(new Error('iteration-cap test timed out')),
        10_000
      )
      backend.start({ task: 'loop forever', contextDirs: [cwd] }, (e) => {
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
    const backend = new AnthropicApiBackend({ statusKind: async () => 'ready' })
    expect(await backend.status()).toEqual({
      id: 'anthropic-api',
      ready: true,
      detail: 'API key set'
    })
  })

  it('status() reports not-ready with a re-enter hint when the stored key is corrupt', async () => {
    const backend = new AnthropicApiBackend({ statusKind: async () => 'corrupt' })
    const s = await backend.status()
    expect(s.ready).toBe(false)
    expect(s.detail).toMatch(/re-enter/)
  })

  it('status() reports not-ready with an add-key hint when no key is stored', async () => {
    const backend = new AnthropicApiBackend({ statusKind: async () => 'absent' })
    const s = await backend.status()
    expect(s.ready).toBe(false)
    expect(s.detail).toMatch(/No API key/)
  })
})
