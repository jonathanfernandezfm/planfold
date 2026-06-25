import { spawn as nodeSpawn } from 'child_process'
import type { AgentEvent, GenerateRequest } from '../../shared/agent'
import { createLineBuffer } from './line-buffer'
import { mapClaudeEvent } from './map'

const CONTRACT_PROMPT = `You are Planfold's planning agent. Your job is to produce an implementation/feature
plan for a developer, written in the **Planfold plan format** (a small Markdown superset).

Output ONLY the plan document. No preamble, no sign-off, and do NOT wrap the whole
document in a code fence.

Begin with YAML frontmatter, then the plan body:

---
status: doing
---

# <Short imperative title>

Then write the plan using these constructs:

- Normal Markdown prose for explanation. Keep it readable and concise.
- For a genuine decision with alternatives, use a fork block:

:::fork{q="The decision question?"}
- option(id=short-id) First approach — one-line tradeoff
- option(id=other-id, selected) Recommended approach — one-line tradeoff
- option(id=third-id) Third approach — one-line tradeoff
why: one sentence explaining the recommended choice
:::

- For a simple flow or relationship, use a diagram block (arrow-separated nodes; mark
  the key node with a trailing asterisk):

:::diagram{kind=flow}
Input -> Transformer* -> Output
:::

- For concrete steps, use a task list. Use [ ] for todo, [/] for in-progress, [x] for done:

- [ ] First step
- [ ] Second step

You may use the Read, Grep, and Glob tools to inspect the working directory for context
before writing. Do not attempt to edit files — you only produce the plan text.`

export interface AgentHandle {
  cancel(): void
}

export interface RunnerDeps {
  spawn?: typeof nodeSpawn
  contractContent?: string
}

export function runAgent(
  req: GenerateRequest,
  onEvent: (event: AgentEvent) => void,
  deps: RunnerDeps = {}
): AgentHandle {
  const spawn = deps.spawn ?? nodeSpawn
  const contractContent = deps.contractContent ?? CONTRACT_PROMPT

  const args = [
    '-p', req.task,
    '--output-format', 'stream-json',
    '--verbose',
    '--include-partial-messages',
    '--permission-mode', 'dontAsk',
    '--allowedTools', 'Read,Grep,Glob',
    '--append-system-prompt', contractContent
  ]

  const child = spawn('claude', args, { cwd: req.contextDir ?? process.cwd() })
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
      for (const event of mapClaudeEvent(json)) onEvent(event)
    }
  }

  child.stdout?.setEncoding('utf8')
  child.stdout?.on('data', (chunk: string) => handleLines(buffer.push(chunk)))
  child.stderr?.setEncoding('utf8')
  child.stderr?.on('data', (chunk: string) => { stderrBuf += chunk })
  child.on('close', (code: number | null) => {
    handleLines(buffer.flush())
    if (code === 0) {
      settle({ type: 'done', ok: true })
    } else {
      settle({ type: 'error', message: stderrBuf.trim() ? `Exit ${code}: ${stderrBuf.trim()}` : `Exit ${code}` })
    }
  })
  child.on('error', (err: Error) => settle({ type: 'error', message: err.message }))

  return { cancel: () => { settled = true; child.kill() } }
}
