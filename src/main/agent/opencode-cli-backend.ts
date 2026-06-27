import { spawn as nodeSpawn } from 'child_process'
import type { AgentBackend, AgentHandle } from './backend'
import type { AgentEvent, GenerateRequest, BackendStatus } from '../../shared/agent'
import { createLineBuffer } from './line-buffer'
import { mapOpenCodeEvent } from './map-opencode'
import { CREATE_CONTRACT, REVISE_CONTRACT, EDIT_CONTRACT, buildPrompt } from './runner'
import { noopLogger, type AgentLogger } from './log'
import { isCliInstalled } from './cli-detect'

export interface OpenCodeDeps {
  spawn?: typeof nodeSpawn
  contractContent?: string
  log?: AgentLogger
  isInstalled?: (bin: string) => boolean
}

/** OpenCode wants `provider/model`; bare ids are invalid, so only forward slashed ids. */
export function opencodeModel(model?: string): string | undefined {
  if (!model) return undefined
  return model.includes('/') ? model : undefined
}

/** OpenCode `--variant` is provider-specific reasoning effort; only forward the unambiguous ones. */
export function opencodeVariant(effort?: string): string | undefined {
  if (effort === 'high') return 'high'
  if (effort === 'xhigh' || effort === 'max') return 'max'
  return undefined
}

/**
 * CLI flags only — the prompt is NEVER passed as a positional arg. With
 * `shell: true` (required for the `.cmd`/`.ps1` shim on Windows) Node does not
 * quote args, so a multi-word/multi-line positional would be space-split by the
 * shell. The prompt is delivered via stdin instead; see {@link buildOpenCodeInput}.
 */
export function buildOpenCodeArgs(req: GenerateRequest): string[] {
  const args = ['run', '--format', 'json']
  const model = opencodeModel(req.model)
  if (model) args.push('--model', model)
  const variant = opencodeVariant(req.effort)
  if (variant) args.push('--variant', variant)
  return args
}

/** Full prompt text written to opencode's stdin (contract + task). */
export function buildOpenCodeInput(req: GenerateRequest, contract: string): string {
  return contract ? `${contract}\n\n--- TASK ---\n${buildPrompt(req)}` : buildPrompt(req)
}

export class OpenCodeCliBackend implements AgentBackend {
  readonly id = 'opencode-cli'
  readonly label = 'OpenCode CLI'

  constructor(private readonly deps: OpenCodeDeps = {}) {}

  start(req: GenerateRequest, onEvent: (event: AgentEvent) => void): AgentHandle {
    const spawn = this.deps.spawn ?? nodeSpawn
    const log: AgentLogger = this.deps.log ?? noopLogger
    const contract =
      this.deps.contractContent ??
      (req.mode === 'edit' ? EDIT_CONTRACT : req.mode === 'revise' ? REVISE_CONTRACT : CREATE_CONTRACT)
    const dirs = req.contextDirs ?? []
    const child = spawn('opencode', buildOpenCodeArgs(req), {
      cwd: dirs[0] ?? process.cwd(),
      shell: true
    })
    // opencode reads its prompt from stdin when no message positional is supplied
    // (it consumes piped stdin via Bun.stdin.text()). Piping avoids shell arg-splitting.
    const input = buildOpenCodeInput(req, contract)
    child.stdin?.setDefaultEncoding('utf8')
    child.stdin?.on('error', () => {})
    child.stdin?.end(input)
    log('spawn', {
      backend: 'opencode-cli',
      mode: req.mode ?? 'create',
      model: opencodeModel(req.model),
      variant: opencodeVariant(req.effort),
      dirs,
      promptChars: input.length
    })

    const buffer = createLineBuffer()
    let settled = false
    let stderrBuf = ''
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined
    const settle = (event: AgentEvent): void => {
      if (settled) return
      if (timeoutHandle) clearTimeout(timeoutHandle)
      settled = true
      onEvent(event)
    }
    const handleLines = (lines: string[]): void => {
      for (const line of lines) {
        let json: unknown
        try {
          json = JSON.parse(line)
        } catch {
          continue
        }
        for (const event of mapOpenCodeEvent(json)) {
          log('event', event.type)
          // Route terminal events through settle() so the "exactly one terminal
          // event" invariant holds when opencode emits an `error` JSON line and
          // then exits non-zero.
          if (event.type === 'error' || event.type === 'done') settle(event)
          else onEvent(event)
        }
      }
    }

    child.stdout?.setEncoding('utf8')
    child.stdout?.on('data', (chunk: string) => handleLines(buffer.push(chunk)))
    child.stderr?.setEncoding('utf8')
    child.stderr?.on('data', (chunk: string) => {
      stderrBuf += chunk
      log('stderr', chunk.trim())
    })
    child.on('close', (code: number | null) => {
      handleLines(buffer.flush())
      log('close', { code })
      if (code === 0) settle({ type: 'done', ok: true })
      else
        settle({
          type: 'error',
          message: stderrBuf.trim() ? `Exit ${code}: ${stderrBuf.trim()}` : `Exit ${code}`
        })
    })
    child.on('error', (err: Error) => {
      log('error', err.message)
      settle({ type: 'error', message: err.message })
    })

    if (req.timeoutMs != null && Number.isFinite(req.timeoutMs) && req.timeoutMs > 0) {
      timeoutHandle = setTimeout(() => {
        child.kill()
        settle({ type: 'error', message: `Plan generation timed out after ${req.timeoutMs}ms` })
      }, req.timeoutMs)
    }

    return {
      cancel: () => {
        if (timeoutHandle) clearTimeout(timeoutHandle)
        settled = true
        child.kill()
      }
    }
  }

  status(): BackendStatus {
    const installed = this.deps.isInstalled?.('opencode') ?? isCliInstalled('opencode')
    return {
      id: this.id,
      ready: installed,
      detail: installed ? 'Installed' : '`opencode` not found on PATH'
    }
  }
}
