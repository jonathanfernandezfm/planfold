import { spawn as nodeSpawn } from 'child_process'
import type { AgentEvent, GenerateRequest } from '../../shared/agent'
import { createLineBuffer } from './line-buffer'
import { mapClaudeEvent } from './map'
import { noopLogger, type AgentLogger } from './log'
import type { AgentHandle } from './backend'
// Re-export AgentHandle from the canonical location for backward compatibility.
// New code should import from './backend'.
export type { AgentHandle } from './backend'

const FORMAT_SPEC = `Planfold plan format:
- YAML frontmatter beginning with --- and a status: field.
- A single "# Title" heading.
- Markdown prose for explanation.
- Fork blocks for decisions:
:::fork{q="Question?"}
- option(id=a) First — tradeoff
- option(id=b, selected) Recommended — tradeoff
why: one sentence
:::
- Diagram blocks:
:::diagram{kind=flow}
A -> B* -> C
:::
- Task lists using [ ] todo, [/] doing, [x] done.`

export const CREATE_CONTRACT = `You are Planfold's planning agent. Produce an implementation/feature plan for a developer.
Output ONLY the plan document — no preamble, no sign-off, no surrounding code fence.
${FORMAT_SPEC}
You may use Read, Grep, and Glob to inspect the working directory for context. Do not edit files.`

export const REVISE_CONTRACT = `You are Planfold's plan editor. You receive an instruction followed by the current plan.
Apply the instruction and output the FULL updated plan, preserving parts not affected by the instruction.
Output ONLY the plan document — no preamble, no surrounding code fence.
${FORMAT_SPEC}
You may use Read, Grep, and Glob for context. Do not edit files.`

export interface RunnerDeps {
  spawn?: typeof nodeSpawn
  contractContent?: string
  log?: AgentLogger
}

export function buildPrompt(req: GenerateRequest): string {
  if (req.mode === 'revise' && req.currentPlan) {
    return `${req.task}\n\n--- CURRENT PLAN (revise this; output the full updated plan) ---\n${req.currentPlan}`
  }
  return req.task
}

function buildArgs(req: GenerateRequest, contract: string): string[] {
  const args = [
    '-p',
    buildPrompt(req),
    '--output-format',
    'stream-json',
    '--verbose',
    '--include-partial-messages',
    '--permission-mode',
    'dontAsk',
    '--allowedTools',
    'Read,Grep,Glob',
    '--append-system-prompt',
    contract
  ]
  if (req.model) args.push('--model', req.model)
  if (req.effort) args.push('--effort', req.effort)
  const dirs = req.contextDirs ?? []
  for (let i = 1; i < dirs.length; i++) args.push('--add-dir', dirs[i])
  return args
}

export function runAgent(
  req: GenerateRequest,
  onEvent: (event: AgentEvent) => void,
  deps: RunnerDeps = {}
): AgentHandle {
  const spawn = deps.spawn ?? nodeSpawn
  const log: AgentLogger = deps.log ?? noopLogger
  const contract =
    deps.contractContent ?? (req.mode === 'revise' ? REVISE_CONTRACT : CREATE_CONTRACT)
  const dirs = req.contextDirs ?? []
  const child = spawn('claude', buildArgs(req, contract), { cwd: dirs[0] ?? process.cwd() })
  log('spawn', {
    mode: req.mode ?? 'create',
    model: req.model,
    effort: req.effort,
    dirs: req.contextDirs ?? [],
    promptChars: buildPrompt(req).length
  })

  const buffer = createLineBuffer()
  let settled = false
  let stderrBuf = ''

  const settle = (event: AgentEvent): void => {
    if (settled) return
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
      for (const event of mapClaudeEvent(json)) {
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

  return {
    cancel: () => {
      settled = true
      child.kill()
    }
  }
}
