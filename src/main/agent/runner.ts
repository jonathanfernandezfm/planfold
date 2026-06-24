import { spawn as nodeSpawn } from 'child_process'
import { join } from 'path'
import type { AgentEvent, GenerateRequest } from '../../shared/agent'
import { createLineBuffer } from './line-buffer'
import { mapClaudeEvent } from './map'

export interface AgentHandle {
  cancel(): void
}

export interface RunnerDeps {
  spawn?: typeof nodeSpawn
  contractPath?: string
}

export function runAgent(
  req: GenerateRequest,
  onEvent: (event: AgentEvent) => void,
  deps: RunnerDeps = {}
): AgentHandle {
  const spawn = deps.spawn ?? nodeSpawn
  const contractPath = deps.contractPath ?? join(__dirname, 'plan-contract.md')

  const args = [
    '-p', req.task,
    '--output-format', 'stream-json',
    '--verbose',
    '--include-partial-messages',
    '--permission-mode', 'dontAsk',
    '--allowedTools', 'Read,Grep,Glob',
    '--append-system-prompt-file', contractPath
  ]

  const child = spawn('claude', args, { cwd: req.contextDir ?? process.cwd() })
  const buffer = createLineBuffer()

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
  child.on('close', (code: number | null) => {
    handleLines(buffer.flush())
    onEvent({ type: 'done', ok: code === 0 })
  })
  child.on('error', (err: Error) => onEvent({ type: 'error', message: err.message }))

  return { cancel: () => child.kill() }
}
