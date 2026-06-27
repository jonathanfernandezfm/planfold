import { spawn as nodeSpawn } from 'child_process'
import { writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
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

/**
 * Write the system-prompt contract to a temp file and return its path.
 *
 * The contract is delivered as a file path (via `--append-system-prompt-file`)
 * rather than an inline arg because Node's `spawn(..., { shell: true })` does
 * not quote args on Windows — an inline contract (always full of spaces and
 * `"`) would be space-split by cmd.exe. `os.tmpdir()` paths contain no spaces,
 * so the file path survives intact. Injectable for tests.
 */
export const defaultWriteContractFile = (content: string): string => {
  const file = join(tmpdir(), `planfold-system-prompt-${randomBytes(12).toString('hex')}.txt`)
  writeFileSync(file, content, 'utf8')
  return file
}

export const defaultRemoveContractFile = (file: string): void => {
  rmSync(file, { force: true })
}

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
  writeContractFile?: (content: string) => string
  removeContractFile?: (file: string) => void
}

/**
 * Strict allowlist for user-supplied CLI args. Each arg must match a flag-like
 * charset (alphanumerics, `_`, `.`, `/`, `:`, `=`, `-`). Args that fail are
 * DROPPED and reported via `log` — they are never passed to the shell. This is
 * the shell-injection guard: the CLIs spawn with `shell: true`, so spaces,
 * quotes, `&`, `|`, `;`, etc. would otherwise be interpreted by cmd.exe.
 */
const ARG_CHARSET = /^[\w./:=-]+$/

/**
 * Filter user-supplied CLI args down to those matching the safe flag charset.
 * Dropped args are reported through `log` (when provided). Pure/testable.
 */
export function validateExtraArgs(args?: string[], log?: AgentLogger): string[] {
  if (!args?.length) return []
  const kept: string[] = []
  for (const a of args) {
    if (ARG_CHARSET.test(a)) kept.push(a)
    else log?.('dropped-arg', a)
  }
  return kept
}

export function buildPrompt(req: GenerateRequest): string {
  const instr = (req.customInstructions ?? '').trim()
  const prefix = instr ? `--- INSTRUCTIONS ---\n${instr}\n--- END INSTRUCTIONS ---\n\n` : ''
  if (req.mode === 'edit' && req.currentPlan) {
    const scope = req.focus
      ? `The user is focused on this ${req.editScope === 'selection' ? 'selected text' : 'section'}:\n--- FOCUS ---\n${req.focus}\n--- END FOCUS ---\nMake changes ONLY to this focused region (and immediately adjacent text it forces to change). Do not touch anything else.`
      : `Apply the instruction to the plan as a whole. If the user asks to ADD content, append it (empty SEARCH); if they ask to CHANGE something, edit only the specific text that must change.`
    return `${prefix}${req.task}\n\n${scope}\n\n--- CURRENT PLAN (full document, for context — reply with edit blocks only) ---\n${req.currentPlan}`
  }
  if (req.mode === 'revise' && req.currentPlan) {
    return `${prefix}${req.task}\n\n--- CURRENT PLAN (revise this; output the full updated plan) ---\n${req.currentPlan}`
  }
  const commands = (req.commands ?? []).map((c) => c.trim()).filter(Boolean)
  if (commands.length) return `${prefix}${commands.join('\n')}\n\n${req.task}`
  return `${prefix}${req.task}`
}

function buildArgs(req: GenerateRequest, contractFile: string, log?: AgentLogger): string[] {
  // No positional PROMPT and no inline `--append-system-prompt` text: both are
  // delivered out-of-band (stdin and the contract file) to survive cmd.exe
  // arg-splitting under `shell: true`. See runAgent() for delivery.
  const args = [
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
    contractFile
  ]
  if (req.model) args.push('--model', req.model)
  if (req.effort) args.push('--effort', req.effort)
  const dirs = req.contextDirs ?? []
  for (let i = 1; i < dirs.length; i++) args.push('--add-dir', dirs[i])
  args.push(...validateExtraArgs(req.extraArgs, log))
  return args
}

export function runAgent(
  req: GenerateRequest,
  onEvent: (event: AgentEvent) => void,
  deps: RunnerDeps = {}
): AgentHandle {
  const spawn = deps.spawn ?? nodeSpawn
  const log: AgentLogger = deps.log ?? noopLogger
  const writeContractFile = deps.writeContractFile ?? defaultWriteContractFile
  const removeContractFile = deps.removeContractFile ?? defaultRemoveContractFile
  const contract =
    deps.contractContent ??
    (req.mode === 'edit' ? EDIT_CONTRACT : req.mode === 'revise' ? REVISE_CONTRACT : CREATE_CONTRACT)
  const dirs = req.contextDirs ?? []
  const contractFile = writeContractFile(contract)
  const child = spawn('claude', buildArgs(req, contractFile, log), {
    cwd: dirs[0] ?? process.cwd(),
    shell: true
  })
  // claude reads the user prompt from stdin in print mode when no `[prompt]`
  // positional is supplied. Piping avoids cmd.exe arg-splitting.
  const input = buildPrompt(req)
  child.stdin?.setDefaultEncoding('utf8')
  child.stdin?.on('error', () => {})
  child.stdin?.end(input)
  log('spawn', {
    mode: req.mode ?? 'create',
    model: req.model,
    effort: req.effort,
    dirs: req.contextDirs ?? [],
    promptChars: input.length
  })

  const buffer = createLineBuffer()
  let settled = false
  let cleaned = false
  let stderrBuf = ''
  let timeoutHandle: ReturnType<typeof setTimeout> | undefined
  const cleanup = (): void => {
    if (cleaned) return
    cleaned = true
    if (timeoutHandle) clearTimeout(timeoutHandle)
    removeContractFile(contractFile)
  }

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
    cleanup()
    if (code === 0) settle({ type: 'done', ok: true })
    else
      settle({
        type: 'error',
        message: stderrBuf.trim() ? `Exit ${code}: ${stderrBuf.trim()}` : `Exit ${code}`
      })
  })
  child.on('error', (err: Error) => {
    log('error', err.message)
    cleanup()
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
      settled = true
      cleanup()
      child.kill()
    }
  }
}
