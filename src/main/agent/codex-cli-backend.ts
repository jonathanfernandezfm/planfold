import { spawn as nodeSpawn } from 'child_process'
import type { AgentBackend, AgentHandle } from './backend'
import type { AgentEvent, GenerateRequest, BackendStatus } from '../../shared/agent'
import { createLineBuffer } from './line-buffer'
import { mapCodexEvent } from './map-codex'
import { CREATE_CONTRACT, REVISE_CONTRACT, EDIT_CONTRACT, buildPrompt, validateExtraArgs } from './runner'
import { noopLogger, type AgentLogger } from './log'
import { isCliInstalled } from './cli-detect'

export interface CodexDeps {
  spawn?: typeof nodeSpawn
  contractContent?: string
  log?: AgentLogger
  isInstalled?: (bin: string) => boolean
}

/** Pass --model only for Codex/OpenAI model ids; never a Claude id. */
export function codexModel(model?: string): string | undefined {
  if (!model) return undefined
  return /^(gpt|o\d|codex)/i.test(model) ? model : undefined
}

/** Codex accepts low|medium|high; clamp the app's 5-level Effort down. */
export function clampCodexEffort(effort?: string): 'low' | 'medium' | 'high' | undefined {
  if (effort === 'low' || effort === 'medium' || effort === 'high') return effort
  if (effort === 'xhigh' || effort === 'max') return 'high'
  return undefined
}

/**
 * CLI flags only — the prompt is NEVER passed as a positional arg. With
 * `shell: true` (required for the `.cmd` shim on Windows) Node does not quote
 * args, so a multi-word/multi-line positional would be space-split by cmd.exe
 * and rejected by codex's parser (e.g. "unexpected argument 'are'"). The prompt
 * is delivered via stdin instead; see {@link buildCodexInput}.
 */
export function buildCodexArgs(req: GenerateRequest, log?: AgentLogger): string[] {
  const args = ['exec', '--json', '--sandbox', 'read-only', '--skip-git-repo-check']
  const model = codexModel(req.model)
  if (model) args.push('--model', model)
  const effort = clampCodexEffort(req.effort)
  if (effort) args.push('-c', `reasoning_effort=${effort}`)
  args.push(...validateExtraArgs(req.extraArgs, log))
  return args
}

/** Full prompt text written to codex's stdin (contract + task). */
export function buildCodexInput(req: GenerateRequest, contract: string): string {
  return contract ? `${contract}\n\n--- TASK ---\n${buildPrompt(req)}` : buildPrompt(req)
}

export class CodexCliBackend implements AgentBackend {
  readonly id = 'codex-cli'
  readonly label = 'Codex CLI'

  constructor(private readonly deps: CodexDeps = {}) {}

  start(req: GenerateRequest, onEvent: (event: AgentEvent) => void): AgentHandle {
    const spawn = this.deps.spawn ?? nodeSpawn
    const log: AgentLogger = this.deps.log ?? noopLogger
    const contract =
      this.deps.contractContent ??
      (req.mode === 'edit' ? EDIT_CONTRACT : req.mode === 'revise' ? REVISE_CONTRACT : CREATE_CONTRACT)
    const dirs = req.contextDirs ?? []
    const child = spawn('codex', buildCodexArgs(req, log), {
      cwd: dirs[0] ?? process.cwd(),
      shell: true
    })
    // codex reads its instructions from stdin when no PROMPT positional is
    // supplied (see `codex exec --help`). Piping avoids cmd.exe arg-splitting.
    const input = buildCodexInput(req, contract)
    child.stdin?.setDefaultEncoding('utf8')
    child.stdin?.on('error', () => {})
    child.stdin?.end(input)
    log('spawn', {
      backend: 'codex-cli',
      mode: req.mode ?? 'create',
      model: codexModel(req.model),
      effort: clampCodexEffort(req.effort),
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
        for (const event of mapCodexEvent(json)) {
          log('event', event.type)
          onEvent(event)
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
    const installed = this.deps.isInstalled?.('codex') ?? isCliInstalled('codex')
    return {
      id: this.id,
      ready: installed,
      detail: installed ? 'Installed' : '`codex` not found on PATH'
    }
  }
}
