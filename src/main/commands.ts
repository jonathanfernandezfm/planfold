import { promises as fs } from 'fs'
import { join } from 'path'

export interface CommandInfo {
  name: string
  description: string
  source: 'user' | 'project'
}

/**
 * Extract a short description from markdown file content.
 * Prefers a YAML frontmatter `description:` field. Falls back to the first
 * non-empty, non-heading paragraph line (trimmed to 100 chars). Returns '' if none.
 */
function extractDescription(content: string): string {
  const frontmatterMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  if (frontmatterMatch) {
    const body = frontmatterMatch[1]
    const descMatch = body.match(/^description:\s*(.+)$/m)
    if (descMatch) return descMatch[1].trim().slice(0, 100)
  }

  // Fall back to first non-empty, non-heading line
  const lines = content.split(/\r?\n/)
  for (const line of lines) {
    const trimmed = line.trim()
    if (trimmed && !trimmed.startsWith('#') && !trimmed.startsWith('---')) {
      return trimmed.slice(0, 100)
    }
  }

  return ''
}

/**
 * Scan user command `.md` files from `baseDir/.claude/commands/`.
 * Returns one CommandInfo per file with `source` set as given.
 */
async function scanCommandDir(
  dir: string,
  source: 'user' | 'project'
): Promise<CommandInfo[]> {
  const results: CommandInfo[] = []
  let entries: import('fs').Dirent[]

  try {
    entries = await fs.readdir(dir, { withFileTypes: true })
  } catch {
    return []
  }

  await Promise.all(
    entries.map(async (entry) => {
      if (!entry.isFile() || !entry.name.endsWith('.md')) return
      const name = `/${entry.name.slice(0, -3)}`
      let description = ''
      try {
        const content = await fs.readFile(join(dir, entry.name), 'utf8')
        description = extractDescription(content)
      } catch {
        // skip unreadable files
      }
      results.push({ name, description, source })
    })
  )

  return results
}

/**
 * Scan skill subdirectories from a skills dir.
 * Each immediate subdirectory that contains a `SKILL.md` file yields one entry.
 */
async function scanSkillsDir(dir: string, source: 'user' | 'project'): Promise<CommandInfo[]> {
  const results: CommandInfo[] = []
  let entries: import('fs').Dirent[]

  try {
    entries = await fs.readdir(dir, { withFileTypes: true })
  } catch {
    return []
  }

  await Promise.all(
    entries.map(async (entry) => {
      if (!entry.isDirectory()) return
      const skillFile = join(dir, entry.name, 'SKILL.md')
      let description = ''
      try {
        const content = await fs.readFile(skillFile, 'utf8')
        description = extractDescription(content)
      } catch {
        // Not a skill directory (no SKILL.md) or unreadable — skip
        return
      }
      results.push({ name: `/${entry.name}`, description, source })
    })
  )

  return results
}

/**
 * List all available slash commands/skills/agents discoverable from disk.
 *
 * Scans:
 * - `<home>/.claude/commands/` — user commands (*.md files)
 * - `<home>/.claude/skills/`  — user skills (subdirs with SKILL.md)
 * - `<home>/.claude/agents/`  — user agents (*.md files)
 * - `<cwd>/.claude/commands/` — project commands (*.md files, if cwd given)
 * - `<cwd>/.claude/skills/`   — project skills (subdirs with SKILL.md, if cwd given)
 * - `<cwd>/.claude/agents/`   — project agents (*.md files, if cwd given)
 *
 * Agent entries follow the same `/<name>` convention as commands and skills —
 * they participate in the same autocomplete surface and settings chip list.
 *
 * De-duplicates by name (project shadows user). Sorts by name.
 * Never throws — returns [] for missing/unreadable directories.
 */
export async function listCommands(home: string, cwd?: string): Promise<CommandInfo[]> {
  const [userCommands, userSkills, userAgents, projectCommands, projectSkills, projectAgents] =
    await Promise.all([
      scanCommandDir(join(home, '.claude', 'commands'), 'user'),
      scanSkillsDir(join(home, '.claude', 'skills'), 'user'),
      scanCommandDir(join(home, '.claude', 'agents'), 'user'),
      cwd ? scanCommandDir(join(cwd, '.claude', 'commands'), 'project') : Promise.resolve([]),
      cwd ? scanSkillsDir(join(cwd, '.claude', 'skills'), 'project') : Promise.resolve([]),
      cwd ? scanCommandDir(join(cwd, '.claude', 'agents'), 'project') : Promise.resolve([])
    ])

  // Merge: project overrides user by name
  const map = new Map<string, CommandInfo>()

  // Insert user entries first
  for (const cmd of [...userCommands, ...userSkills, ...userAgents]) {
    map.set(cmd.name, cmd)
  }

  // Project entries shadow user entries
  for (const cmd of [...projectCommands, ...projectSkills, ...projectAgents]) {
    map.set(cmd.name, cmd)
  }

  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name))
}
