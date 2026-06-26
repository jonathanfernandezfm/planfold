import { promises as fs } from 'fs'
import { resolve, sep } from 'path'
import fg from 'fast-glob'

/** The fixed tool set advertised to the model (matches the CLI tool names — spike §4d). */
export const ANTHROPIC_TOOLS = [
  {
    name: 'Read',
    description: 'Read a file from disk',
    input_schema: {
      type: 'object' as const,
      properties: { file_path: { type: 'string' } },
      required: ['file_path']
    }
  },
  {
    name: 'Grep',
    description: 'Search file contents by regular-expression pattern',
    input_schema: {
      type: 'object' as const,
      properties: { pattern: { type: 'string' }, path: { type: 'string' } },
      required: ['pattern']
    }
  },
  {
    name: 'Glob',
    description: 'Find files matching a glob pattern',
    input_schema: {
      type: 'object' as const,
      properties: { pattern: { type: 'string' } },
      required: ['pattern']
    }
  }
]

const MAX_FILE_CHARS = 100_000
const MAX_RESULTS = 200
const IGNORE = ['**/node_modules/**', '**/.git/**']

/** Resolve `filePath` and confirm it is inside one of `dirs`; throw otherwise. */
export function assertInsideDirs(dirs: string[], filePath: string): string {
  const resolved = resolve(filePath)
  for (const d of dirs) {
    const base = resolve(d)
    if (resolved === base || resolved.startsWith(base + sep)) return resolved
  }
  throw new Error(`Path "${filePath}" is outside the allowed context directories`)
}

async function toolRead(dirs: string[], input: Record<string, unknown>): Promise<string> {
  const p = assertInsideDirs(dirs, String(input.file_path ?? ''))
  const text = await fs.readFile(p, 'utf8')
  return text.length > MAX_FILE_CHARS ? text.slice(0, MAX_FILE_CHARS) + '\n…[truncated]' : text
}

async function toolGlob(dirs: string[], input: Record<string, unknown>): Promise<string> {
  const pattern = String(input.pattern ?? '')
  const matches = await fg(pattern, { cwd: dirs[0], absolute: true, onlyFiles: true, ignore: IGNORE })
  const bounded = matches.filter((m) => {
    try { assertInsideDirs(dirs, m); return true } catch { return false }
  })
  return bounded.slice(0, MAX_RESULTS).join('\n') || '(no matches)'
}

async function toolGrep(dirs: string[], input: Record<string, unknown>): Promise<string> {
  let re: RegExp
  try { re = new RegExp(String(input.pattern ?? '')) } catch { return '(invalid regex)' }
  const root = input.path ? assertInsideDirs(dirs, String(input.path)) : dirs[0]
  const files = await fg('**/*', { cwd: root, absolute: true, onlyFiles: true, ignore: IGNORE })
  const out: string[] = []
  for (const f of files) {
    try { assertInsideDirs(dirs, f) } catch { continue }
    let text: string
    try { text = await fs.readFile(f, 'utf8') } catch { continue }
    const lines = text.split('\n')
    for (let i = 0; i < lines.length; i++) {
      if (re.test(lines[i])) {
        out.push(`${f}:${i + 1}:${lines[i]}`)
        if (out.length >= MAX_RESULTS) return out.join('\n')
      }
    }
  }
  return out.join('\n') || '(no matches)'
}

/** Execute a tool call by name. Unknown tools return an error string (not a throw). */
export async function executeTool(
  dirs: string[],
  name: string,
  input: Record<string, unknown>
): Promise<string> {
  try {
    if (name === 'Read') return await toolRead(dirs, input)
    if (name === 'Grep') return await toolGrep(dirs, input)
    if (name === 'Glob') return await toolGlob(dirs, input)
    return `Unknown tool: ${name}`
  } catch (err) {
    return `Error: ${err instanceof Error ? err.message : String(err)}`
  }
}
