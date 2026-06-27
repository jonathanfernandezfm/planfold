import { promises as fs } from 'fs'
import { join } from 'path'
import type { CommandInfo } from '../shared/ipc'

export type { CommandInfo }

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
 * Scan user command `.md` files from a directory.
 * Returns one CommandInfo per file with `source` and `agent` set as given.
 */
async function scanCommandDir(
  dir: string,
  source: 'user' | 'project',
  agent: CommandInfo['agent']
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
      results.push({ name, description, source, agent })
    })
  )

  return results
}

/**
 * Scan skill subdirectories from a skills dir.
 * Each immediate subdirectory that contains a `SKILL.md` file yields one entry.
 */
async function scanSkillsDir(
  dir: string,
  source: 'user' | 'project',
  agent: CommandInfo['agent']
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
      results.push({ name: `/${entry.name}`, description, source, agent })
    })
  )

  return results
}

/**
 * Try multiple directory paths and return all commands found. Silently skips
 * directories that don't exist.
 */
async function scanMultipleDirs(
  dirs: string[],
  source: 'user' | 'project',
  agent: CommandInfo['agent']
): Promise<CommandInfo[]> {
  const results = await Promise.all(dirs.map((d) => scanCommandDir(d, source, agent)))
  return results.flat()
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
 * - `<home>/.config/opencode/command/` and `<home>/.config/opencode/commands/` — OpenCode user commands
 * - `<cwd>/.opencode/command/` and `<cwd>/.opencode/commands/` — OpenCode project commands (if cwd given)
 * - `<home>/.codex/` and `<home>/.codex/commands/` — Codex user commands
 * - `<cwd>/.codex/` and `<cwd>/.codex/commands/` — Codex project commands (if cwd given)
 *
 * Agent entries follow the same `/<name>` convention as commands and skills —
 * they participate in the same autocomplete surface and settings chip list.
 *
 * De-duplicates by name (project shadows user). Sorts by name.
 * Never throws — returns [] for missing/unreadable directories.
 */
export async function listCommands(home: string, cwd?: string): Promise<CommandInfo[]> {
  const [
    userCommands,
    userSkills,
    userAgents,
    projectCommands,
    projectSkills,
    projectAgents,
    ocUserCommands,
    ocProjectCommands,
    codexUserCommands,
    codexProjectCommands
  ] = await Promise.all([
    // Claude user
    scanCommandDir(join(home, '.claude', 'commands'), 'user', 'claude'),
    scanSkillsDir(join(home, '.claude', 'skills'), 'user', 'claude'),
    scanCommandDir(join(home, '.claude', 'agents'), 'user', 'claude'),
    // Claude project
    cwd ? scanCommandDir(join(cwd, '.claude', 'commands'), 'project', 'claude') : Promise.resolve([]),
    cwd ? scanSkillsDir(join(cwd, '.claude', 'skills'), 'project', 'claude') : Promise.resolve([]),
    cwd ? scanCommandDir(join(cwd, '.claude', 'agents'), 'project', 'claude') : Promise.resolve([]),
    // OpenCode user: try both `command` and `commands` subdirs
    scanMultipleDirs(
      [
        join(home, '.config', 'opencode', 'command'),
        join(home, '.config', 'opencode', 'commands')
      ],
      'user',
      'opencode'
    ),
    // OpenCode project
    cwd
      ? scanMultipleDirs(
          [join(cwd, '.opencode', 'command'), join(cwd, '.opencode', 'commands')],
          'project',
          'opencode'
        )
      : Promise.resolve([]),
    // Codex user: try root and commands subdir
    scanMultipleDirs(
      [join(home, '.codex'), join(home, '.codex', 'commands')],
      'user',
      'codex'
    ),
    // Codex project
    cwd
      ? scanMultipleDirs(
          [join(cwd, '.codex'), join(cwd, '.codex', 'commands')],
          'project',
          'codex'
        )
      : Promise.resolve([])
  ])

  // Merge: project overrides user by name (last write wins per name)
  const map = new Map<string, CommandInfo>()

  // Insert user entries first (claude, then opencode, then codex)
  for (const cmd of [
    ...userCommands,
    ...userSkills,
    ...userAgents,
    ...ocUserCommands,
    ...codexUserCommands
  ]) {
    map.set(cmd.name, cmd)
  }

  // Project entries shadow user entries
  for (const cmd of [
    ...projectCommands,
    ...projectSkills,
    ...projectAgents,
    ...ocProjectCommands,
    ...codexProjectCommands
  ]) {
    map.set(cmd.name, cmd)
  }

  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name))
}
