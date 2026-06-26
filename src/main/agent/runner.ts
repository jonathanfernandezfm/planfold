import { spawn as nodeSpawn } from 'child_process'
import type { AgentEvent, GenerateRequest } from '../../shared/agent'
import { createLineBuffer } from './line-buffer'
import { mapClaudeEvent } from './map'
import { noopLogger, type AgentLogger } from './log'
import type { AgentHandle } from './backend'
import { editProtocolSpec } from '../../shared/plan-format/edits'
import { outputProtocolSpec } from './plan-extractor'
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
You may explore and think out loud first; your scratch text is shown to the user but is NOT saved. Your final plan is captured via the delivery protocol below.
${outputProtocolSpec()}
${FORMAT_SPEC}
You may use Read, Grep, and Glob to inspect the working directory for context. Do not edit files.`

export const REVISE_CONTRACT = `You are Planfold's plan editor. You receive an instruction followed by the current plan.
You may explore and think out loud first; your scratch text is shown to the user but is NOT saved. Apply the instruction and deliver the FULL updated plan via the delivery protocol below, preserving parts not affected by the instruction.
${outputProtocolSpec()}
${FORMAT_SPEC}
You may use Read, Grep, and Glob for context. Do not edit files.`

export const EDIT_CONTRACT = `You are Planfold's plan editor. You receive an instruction, optional focus, and the full current plan for context.
You may explore and think out loud first; your scratch text is shown to the user but is NOT saved. Deliver your edit blocks via the delivery protocol below.
${outputProtocolSpec()}
${editProtocolSpec()}
${FORMAT_SPEC}
You may use Read, Grep, and Glob for context. Do not edit files.`

export interface RunnerDeps {
  spawn?: typeof nodeSpawn
  contractContent?: string
  log?: AgentLogger
}

export function buildPrompt(req: GenerateRequest): string {
  if (req.mode === 'edit' && req.currentPlan) {
    const scope = req.focus
      ? `The user is focused on this ${req.editScope === 'selection' ? 'selected text' : 'section'}:\n--- FOCUS ---\n${req.focus}\n--- END FOCUS ---\nMake changes ONLY to this focused region (and immediately adjacent text it forces to change). Do not touch anything else.`
      : `Apply the instruction to the plan as a whole. If the user asks to ADD content, append it (empty SEARCH); if they ask to CHANGE something, edit only the specific text that must change.`
    return `${req.task}\n\n${scope}\n\n--- CURRENT PLAN (full document, for context — reply with edit blocks only) ---\n${req.currentPlan}`
  }
  if (req.mode === 'revise' && req.currentPlan) {
    return `${req.task}\n\n--- CURRENT PLAN (revise this; output the full updated plan) ---\n${req.currentPlan}`
  }
  const commands = (req.commands ?? []).map((c) => c.trim()).filter(Boolean)
  if (commands.length) return `${commands.join('\n')}\n\n${req.task}`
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
    deps.contractContent ??
    (req.mode === 'edit' ? EDIT_CONTRACT : req.mode === 'revise' ? REVISE_CONTRACT : CREATE_CONTRACT)
  const dirs = req.contextDirs ?? []
  const child = spawn('claude', buildArgs(req, contract), {
    cwd: dirs[0] ?? process.cwd(),
    shell: true
  })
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
