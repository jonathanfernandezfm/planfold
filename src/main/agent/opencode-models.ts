import { promises as fs } from 'fs'
import { join } from 'path'

/**
 * Strip single-line (`// …`) and multi-line (`/* … *\/`) comments from a
 * JSON-with-comments (JSONC) string so it can be parsed with `JSON.parse`.
 * Simple regex approach — does not handle comments inside strings, which is
 * an acceptable limitation for config files.
 */
function stripJsoncComments(src: string): string {
  // Remove /* ... */ block comments (non-greedy, dotall)
  src = src.replace(/\/\*[\s\S]*?\*\//g, '')
  // Remove // line comments (not inside strings — simplified)
  src = src.replace(/\/\/[^\n]*/g, '')
  return src
}

/**
 * Parse an OpenCode config JSON/JSONC string and extract model IDs.
 *
 * Known OpenCode config shapes:
 *   - `{ "provider": { "<providerName>": { "models": ["<modelId>", ...] } } }`
 *   - `{ "model": "<providerName>/<modelId>" }` (top-level default model)
 *
 * Model IDs are formatted as `providerName/modelId` to match OpenCode's
 * `provider/model` convention. Returns [] on any parse error.
 */
export function parseOpenCodeConfig(content: string): string[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(stripJsoncComments(content))
  } catch {
    return []
  }

  if (typeof parsed !== 'object' || parsed === null) return []
  const obj = parsed as Record<string, unknown>

  const models: string[] = []

  // Shape 1: provider.<providerName>.models = [...]
  if (typeof obj['provider'] === 'object' && obj['provider'] !== null) {
    const providerMap = obj['provider'] as Record<string, unknown>
    for (const [providerName, providerVal] of Object.entries(providerMap)) {
      if (typeof providerVal !== 'object' || providerVal === null) continue
      const pv = providerVal as Record<string, unknown>
      if (!Array.isArray(pv['models'])) continue
      for (const m of pv['models']) {
        if (typeof m === 'string' && m.trim()) {
          // Already qualified? (e.g. "openai/gpt-4o") — use as-is
          if (m.includes('/')) {
            models.push(m.trim())
          } else {
            models.push(`${providerName}/${m.trim()}`)
          }
        } else if (typeof m === 'object' && m !== null) {
          // Some OpenCode configs use { id: "...", ... } objects
          const mo = m as Record<string, unknown>
          const id = typeof mo['id'] === 'string' ? mo['id'].trim() : ''
          if (id) {
            models.push(id.includes('/') ? id : `${providerName}/${id}`)
          }
        }
      }
    }
  }

  // Shape 2: top-level `model` string (default model)
  if (typeof obj['model'] === 'string' && obj['model'].trim()) {
    const m = obj['model'].trim()
    if (!models.includes(m)) models.push(m)
  }

  return models
}

/**
 * Read a file at `path` and return its text content, or null if unreadable.
 */
async function tryRead(path: string): Promise<string | null> {
  try {
    return await fs.readFile(path, 'utf8')
  } catch {
    return null
  }
}

/**
 * Discover OpenCode-configured model IDs by reading OpenCode config files.
 *
 * Tries (in order):
 *   - `<home>/.config/opencode/opencode.json`
 *   - `<home>/.config/opencode/opencode.jsonc`
 *   - `<home>/.config/opencode/config.json`
 *   - `<cwd>/opencode.json`     (if cwd given)
 *   - `<cwd>/opencode.jsonc`    (if cwd given)
 *
 * Merges results (deduped). Returns [] if nothing is found or all files fail
 * to parse. Never throws.
 */
export async function discoverOpenCodeModels(home: string, cwd?: string): Promise<string[]> {
  const candidates: string[] = [
    join(home, '.config', 'opencode', 'opencode.json'),
    join(home, '.config', 'opencode', 'opencode.jsonc'),
    join(home, '.config', 'opencode', 'config.json')
  ]

  if (cwd) {
    candidates.push(join(cwd, 'opencode.json'), join(cwd, 'opencode.jsonc'))
  }

  const contents = await Promise.all(candidates.map(tryRead))

  const seen = new Set<string>()
  const result: string[] = []

  for (const content of contents) {
    if (!content) continue
    for (const model of parseOpenCodeConfig(content)) {
      if (!seen.has(model)) {
        seen.add(model)
        result.push(model)
      }
    }
  }

  return result
}
