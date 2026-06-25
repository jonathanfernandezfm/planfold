import { appendFile } from 'fs/promises'
import { join } from 'path'

export type AgentLogger = (event: string, data?: unknown) => void

function format(event: string, data?: unknown): string {
  let payload = ''
  if (data !== undefined) {
    try {
      payload = ' ' + (typeof data === 'string' ? data : JSON.stringify(data))
    } catch {
      payload = ' ' + String(data)
    }
  }
  return `[agent] ${event}${payload}`
}

export function createLogger(sink: (line: string) => void): AgentLogger {
  return (event, data) => sink(format(event, data))
}

export function createFileLogger(logDir: string): AgentLogger {
  const file = join(logDir, 'planfold-agent.log')
  return createLogger((line) => {
    // eslint-disable-next-line no-console
    console.log(line)
    void appendFile(file, line + '\n').catch(() => {})
  })
}

export const noopLogger: AgentLogger = () => {}
