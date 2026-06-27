import { describe, it, expect, afterEach } from 'vitest'
import { promises as fs } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { listCommands } from './commands'

let tmpHome: string

async function mkTmpHome(): Promise<string> {
  const dir = await fs.mkdtemp(join(tmpdir(), 'planfold-commands-test-'))
  return dir
}

afterEach(async () => {
  if (tmpHome) {
    await fs.rm(tmpHome, { recursive: true, force: true })
  }
})

describe('listCommands', () => {
  it('returns [] for a non-existent home directory (no throw)', async () => {
    const result = await listCommands('/tmp/__nonexistent_planfold_test__')
    expect(result).toEqual([])
  })

  it('returns [] for an existing home with no .claude dir (no throw)', async () => {
    tmpHome = await mkTmpHome()
    const result = await listCommands(tmpHome)
    expect(result).toEqual([])
  })

  it('discovers user commands from .claude/commands/*.md', async () => {
    tmpHome = await mkTmpHome()
    const commandsDir = join(tmpHome, '.claude', 'commands')
    await fs.mkdir(commandsDir, { recursive: true })

    // File with frontmatter description
    await fs.writeFile(
      join(commandsDir, 'foo.md'),
      '---\ndescription: Foo cmd\n---\n\nSome content here.'
    )

    // File without frontmatter — description from first paragraph line
    await fs.writeFile(
      join(commandsDir, 'bare.md'),
      '# Heading\n\nFirst paragraph line for bare.'
    )

    const result = await listCommands(tmpHome)

    const foo = result.find((c) => c.name === '/foo')
    const bare = result.find((c) => c.name === '/bare')

    expect(foo).toBeDefined()
    expect(foo?.description).toBe('Foo cmd')
    expect(foo?.source).toBe('user')

    expect(bare).toBeDefined()
    expect(bare?.description).toBe('First paragraph line for bare.')
    expect(bare?.source).toBe('user')
  })

  it('discovers user skills from .claude/skills/<name>/SKILL.md', async () => {
    tmpHome = await mkTmpHome()
    const skillDir = join(tmpHome, '.claude', 'skills', 'baz')
    await fs.mkdir(skillDir, { recursive: true })
    await fs.writeFile(
      join(skillDir, 'SKILL.md'),
      '---\ndescription: Baz skill\n---\n\nDetails about baz.'
    )

    const result = await listCommands(tmpHome)

    const baz = result.find((c) => c.name === '/baz')
    expect(baz).toBeDefined()
    expect(baz?.description).toBe('Baz skill')
    expect(baz?.source).toBe('user')
  })

  it('discovers all three types and sorts by name', async () => {
    tmpHome = await mkTmpHome()
    const commandsDir = join(tmpHome, '.claude', 'commands')
    const skillDir = join(tmpHome, '.claude', 'skills', 'baz')
    await fs.mkdir(commandsDir, { recursive: true })
    await fs.mkdir(skillDir, { recursive: true })

    await fs.writeFile(
      join(commandsDir, 'foo.md'),
      '---\ndescription: Foo cmd\n---\n'
    )
    await fs.writeFile(
      join(commandsDir, 'bare.md'),
      'No heading, just text here.'
    )
    await fs.writeFile(
      join(skillDir, 'SKILL.md'),
      '---\ndescription: Baz skill\n---\n'
    )

    const result = await listCommands(tmpHome)
    const names = result.map((c) => c.name)

    expect(names).toContain('/foo')
    expect(names).toContain('/bare')
    expect(names).toContain('/baz')

    // Should be sorted
    const sorted = [...names].sort()
    expect(names).toEqual(sorted)
  })

  it('discovers project commands from cwd/.claude/commands/', async () => {
    tmpHome = await mkTmpHome()
    const cwdHome = await mkTmpHome()
    // We need to track it for cleanup separately but we can embed in tmpHome's cleanup
    // by using a subdir
    const projectCommandsDir = join(cwdHome, '.claude', 'commands')
    await fs.mkdir(projectCommandsDir, { recursive: true })
    await fs.writeFile(
      join(projectCommandsDir, 'deploy.md'),
      '---\ndescription: Deploy to production\n---\n'
    )

    const result = await listCommands(tmpHome, cwdHome)
    const deploy = result.find((c) => c.name === '/deploy')
    expect(deploy).toBeDefined()
    expect(deploy?.source).toBe('project')

    // clean up cwdHome
    await fs.rm(cwdHome, { recursive: true, force: true })
  })

  it('project command shadows user command with same name', async () => {
    tmpHome = await mkTmpHome()
    const cwdDir = join(tmpHome, 'project')
    const userCommandsDir = join(tmpHome, '.claude', 'commands')
    const projectCommandsDir = join(cwdDir, '.claude', 'commands')
    await fs.mkdir(userCommandsDir, { recursive: true })
    await fs.mkdir(projectCommandsDir, { recursive: true })

    await fs.writeFile(
      join(userCommandsDir, 'deploy.md'),
      '---\ndescription: User deploy\n---\n'
    )
    await fs.writeFile(
      join(projectCommandsDir, 'deploy.md'),
      '---\ndescription: Project deploy\n---\n'
    )

    const result = await listCommands(tmpHome, cwdDir)
    const deploys = result.filter((c) => c.name === '/deploy')

    // Only one entry, and it's the project one
    expect(deploys).toHaveLength(1)
    expect(deploys[0].source).toBe('project')
    expect(deploys[0].description).toBe('Project deploy')
  })

  it('skips a skills subdirectory without SKILL.md', async () => {
    tmpHome = await mkTmpHome()
    const skillDir = join(tmpHome, '.claude', 'skills', 'notaskill')
    await fs.mkdir(skillDir, { recursive: true })
    await fs.writeFile(join(skillDir, 'README.md'), 'Not a skill')

    const result = await listCommands(tmpHome)
    expect(result.find((c) => c.name === '/notaskill')).toBeUndefined()
  })

  it('discovers user agents from .claude/agents/*.md', async () => {
    tmpHome = await mkTmpHome()
    const agentsDir = join(tmpHome, '.claude', 'agents')
    await fs.mkdir(agentsDir, { recursive: true })

    await fs.writeFile(
      join(agentsDir, 'researcher.md'),
      '---\ndescription: Research agent\n---\n\nDoes deep research.'
    )
    await fs.writeFile(
      join(agentsDir, 'coder.md'),
      'Writes and reviews code.'
    )

    const result = await listCommands(tmpHome)

    const researcher = result.find((c) => c.name === '/researcher')
    const coder = result.find((c) => c.name === '/coder')

    expect(researcher).toBeDefined()
    expect(researcher?.description).toBe('Research agent')
    expect(researcher?.source).toBe('user')

    expect(coder).toBeDefined()
    expect(coder?.description).toBe('Writes and reviews code.')
    expect(coder?.source).toBe('user')
  })

  it('discovers project agents from cwd/.claude/agents/', async () => {
    tmpHome = await mkTmpHome()
    const cwdHome = await mkTmpHome()
    const projectAgentsDir = join(cwdHome, '.claude', 'agents')
    await fs.mkdir(projectAgentsDir, { recursive: true })
    await fs.writeFile(
      join(projectAgentsDir, 'reviewer.md'),
      '---\ndescription: Code reviewer agent\n---\n'
    )

    const result = await listCommands(tmpHome, cwdHome)
    const reviewer = result.find((c) => c.name === '/reviewer')
    expect(reviewer).toBeDefined()
    expect(reviewer?.source).toBe('project')
    expect(reviewer?.description).toBe('Code reviewer agent')

    await fs.rm(cwdHome, { recursive: true, force: true })
  })

  it('discovers project skills from cwd/.claude/skills/', async () => {
    tmpHome = await mkTmpHome()
    const cwdHome = await mkTmpHome()
    const projectSkillDir = join(cwdHome, '.claude', 'skills', 'linter')
    await fs.mkdir(projectSkillDir, { recursive: true })
    await fs.writeFile(
      join(projectSkillDir, 'SKILL.md'),
      '---\ndescription: Project linter skill\n---\n'
    )

    const result = await listCommands(tmpHome, cwdHome)
    const linter = result.find((c) => c.name === '/linter')
    expect(linter).toBeDefined()
    expect(linter?.source).toBe('project')
    expect(linter?.description).toBe('Project linter skill')

    await fs.rm(cwdHome, { recursive: true, force: true })
  })

  it('project agent shadows user agent with same name', async () => {
    tmpHome = await mkTmpHome()
    const cwdDir = join(tmpHome, 'project')
    const userAgentsDir = join(tmpHome, '.claude', 'agents')
    const projectAgentsDir = join(cwdDir, '.claude', 'agents')
    await fs.mkdir(userAgentsDir, { recursive: true })
    await fs.mkdir(projectAgentsDir, { recursive: true })

    await fs.writeFile(
      join(userAgentsDir, 'helper.md'),
      '---\ndescription: User helper agent\n---\n'
    )
    await fs.writeFile(
      join(projectAgentsDir, 'helper.md'),
      '---\ndescription: Project helper agent\n---\n'
    )

    const result = await listCommands(tmpHome, cwdDir)
    const helpers = result.filter((c) => c.name === '/helper')

    // Only one entry, and it's the project one
    expect(helpers).toHaveLength(1)
    expect(helpers[0].source).toBe('project')
    expect(helpers[0].description).toBe('Project helper agent')
  })

  it('discovers all six source types together and sorts by name', async () => {
    tmpHome = await mkTmpHome()
    const cwdDir = join(tmpHome, 'project')

    // user commands
    const userCommandsDir = join(tmpHome, '.claude', 'commands')
    await fs.mkdir(userCommandsDir, { recursive: true })
    await fs.writeFile(join(userCommandsDir, 'zcmd.md'), 'User command Z')

    // user skills
    const userSkillDir = join(tmpHome, '.claude', 'skills', 'askill')
    await fs.mkdir(userSkillDir, { recursive: true })
    await fs.writeFile(join(userSkillDir, 'SKILL.md'), '---\ndescription: A skill\n---\n')

    // user agents
    const userAgentsDir = join(tmpHome, '.claude', 'agents')
    await fs.mkdir(userAgentsDir, { recursive: true })
    await fs.writeFile(join(userAgentsDir, 'magent.md'), 'User agent M')

    // project commands
    const projectCommandsDir = join(cwdDir, '.claude', 'commands')
    await fs.mkdir(projectCommandsDir, { recursive: true })
    await fs.writeFile(join(projectCommandsDir, 'pcmd.md'), 'Project command P')

    // project skills
    const projectSkillDir = join(cwdDir, '.claude', 'skills', 'pskill')
    await fs.mkdir(projectSkillDir, { recursive: true })
    await fs.writeFile(join(projectSkillDir, 'SKILL.md'), '---\ndescription: P skill\n---\n')

    // project agents
    const projectAgentsDir = join(cwdDir, '.claude', 'agents')
    await fs.mkdir(projectAgentsDir, { recursive: true })
    await fs.writeFile(join(projectAgentsDir, 'xagent.md'), 'Project agent X')

    const result = await listCommands(tmpHome, cwdDir)
    const names = result.map((c) => c.name)

    expect(names).toContain('/zcmd')
    expect(names).toContain('/askill')
    expect(names).toContain('/magent')
    expect(names).toContain('/pcmd')
    expect(names).toContain('/pskill')
    expect(names).toContain('/xagent')

    // Should be sorted
    const sorted = [...names].sort()
    expect(names).toEqual(sorted)

    // Check sources
    expect(result.find((c) => c.name === '/pcmd')?.source).toBe('project')
    expect(result.find((c) => c.name === '/pskill')?.source).toBe('project')
    expect(result.find((c) => c.name === '/xagent')?.source).toBe('project')
    expect(result.find((c) => c.name === '/zcmd')?.source).toBe('user')
    expect(result.find((c) => c.name === '/askill')?.source).toBe('user')
    expect(result.find((c) => c.name === '/magent')?.source).toBe('user')
  })

  it('does not scan project agents/skills when cwd is not given', async () => {
    tmpHome = await mkTmpHome()
    // Only user agents exist; no cwd
    const userAgentsDir = join(tmpHome, '.claude', 'agents')
    await fs.mkdir(userAgentsDir, { recursive: true })
    await fs.writeFile(join(userAgentsDir, 'solo.md'), 'Solo agent')

    const result = await listCommands(tmpHome)
    const solo = result.find((c) => c.name === '/solo')
    expect(solo).toBeDefined()
    expect(solo?.source).toBe('user')
  })

  // ── agent field (backward compat + multi-agent) ─────────────────────────────

  it('sets agent="claude" on all Claude commands/skills/agents', async () => {
    tmpHome = await mkTmpHome()
    const commandsDir = join(tmpHome, '.claude', 'commands')
    const skillDir = join(tmpHome, '.claude', 'skills', 'mskill')
    const agentsDir = join(tmpHome, '.claude', 'agents')
    await fs.mkdir(commandsDir, { recursive: true })
    await fs.mkdir(skillDir, { recursive: true })
    await fs.mkdir(agentsDir, { recursive: true })
    await fs.writeFile(join(commandsDir, 'mycmd.md'), 'My command')
    await fs.writeFile(join(skillDir, 'SKILL.md'), 'My skill')
    await fs.writeFile(join(agentsDir, 'myagent.md'), 'My agent')

    const result = await listCommands(tmpHome)
    expect(result.find((c) => c.name === '/mycmd')?.agent).toBe('claude')
    expect(result.find((c) => c.name === '/mskill')?.agent).toBe('claude')
    expect(result.find((c) => c.name === '/myagent')?.agent).toBe('claude')
  })

  it('discovers OpenCode user commands from ~/.config/opencode/commands/', async () => {
    tmpHome = await mkTmpHome()
    const ocDir = join(tmpHome, '.config', 'opencode', 'commands')
    await fs.mkdir(ocDir, { recursive: true })
    await fs.writeFile(
      join(ocDir, 'ocfoo.md'),
      '---\ndescription: OpenCode foo\n---\n'
    )

    const result = await listCommands(tmpHome)
    const ocfoo = result.find((c) => c.name === '/ocfoo')
    expect(ocfoo).toBeDefined()
    expect(ocfoo?.agent).toBe('opencode')
    expect(ocfoo?.source).toBe('user')
    expect(ocfoo?.description).toBe('OpenCode foo')
  })

  it('discovers OpenCode user commands from ~/.config/opencode/command/ (singular)', async () => {
    tmpHome = await mkTmpHome()
    const ocDir = join(tmpHome, '.config', 'opencode', 'command')
    await fs.mkdir(ocDir, { recursive: true })
    await fs.writeFile(join(ocDir, 'singular.md'), 'OpenCode singular command')

    const result = await listCommands(tmpHome)
    const singular = result.find((c) => c.name === '/singular')
    expect(singular).toBeDefined()
    expect(singular?.agent).toBe('opencode')
    expect(singular?.source).toBe('user')
  })

  it('discovers OpenCode project commands from cwd/.opencode/commands/', async () => {
    tmpHome = await mkTmpHome()
    const cwdHome = await mkTmpHome()
    const ocDir = join(cwdHome, '.opencode', 'commands')
    await fs.mkdir(ocDir, { recursive: true })
    await fs.writeFile(
      join(ocDir, 'deploy-oc.md'),
      '---\ndescription: OC deploy\n---\n'
    )

    const result = await listCommands(tmpHome, cwdHome)
    const deploy = result.find((c) => c.name === '/deploy-oc')
    expect(deploy).toBeDefined()
    expect(deploy?.agent).toBe('opencode')
    expect(deploy?.source).toBe('project')

    await fs.rm(cwdHome, { recursive: true, force: true })
  })

  it('discovers Codex user commands from ~/.codex/', async () => {
    tmpHome = await mkTmpHome()
    const codexDir = join(tmpHome, '.codex')
    await fs.mkdir(codexDir, { recursive: true })
    await fs.writeFile(join(codexDir, 'codex-cmd.md'), 'Codex command')

    const result = await listCommands(tmpHome)
    const cmd = result.find((c) => c.name === '/codex-cmd')
    expect(cmd).toBeDefined()
    expect(cmd?.agent).toBe('codex')
    expect(cmd?.source).toBe('user')
  })

  it('discovers Codex user commands from ~/.codex/commands/', async () => {
    tmpHome = await mkTmpHome()
    const codexDir = join(tmpHome, '.codex', 'commands')
    await fs.mkdir(codexDir, { recursive: true })
    await fs.writeFile(join(codexDir, 'codex-sub.md'), 'Codex subdir command')

    const result = await listCommands(tmpHome)
    const cmd = result.find((c) => c.name === '/codex-sub')
    expect(cmd).toBeDefined()
    expect(cmd?.agent).toBe('codex')
    expect(cmd?.source).toBe('user')
  })

  it('discovers Codex project commands from cwd/.codex/', async () => {
    tmpHome = await mkTmpHome()
    const cwdHome = await mkTmpHome()
    const codexDir = join(cwdHome, '.codex')
    await fs.mkdir(codexDir, { recursive: true })
    await fs.writeFile(join(codexDir, 'proj-codex.md'), 'Project Codex cmd')

    const result = await listCommands(tmpHome, cwdHome)
    const cmd = result.find((c) => c.name === '/proj-codex')
    expect(cmd).toBeDefined()
    expect(cmd?.agent).toBe('codex')
    expect(cmd?.source).toBe('project')

    await fs.rm(cwdHome, { recursive: true, force: true })
  })

  it('project opencode command shadows user opencode command with same name', async () => {
    tmpHome = await mkTmpHome()
    const cwdHome = await mkTmpHome()

    const userOcDir = join(tmpHome, '.config', 'opencode', 'commands')
    await fs.mkdir(userOcDir, { recursive: true })
    await fs.writeFile(
      join(userOcDir, 'shared.md'),
      '---\ndescription: User OC shared\n---\n'
    )

    const projOcDir = join(cwdHome, '.opencode', 'commands')
    await fs.mkdir(projOcDir, { recursive: true })
    await fs.writeFile(
      join(projOcDir, 'shared.md'),
      '---\ndescription: Project OC shared\n---\n'
    )

    const result = await listCommands(tmpHome, cwdHome)
    const shared = result.filter((c) => c.name === '/shared')

    expect(shared).toHaveLength(1)
    expect(shared[0].source).toBe('project')
    expect(shared[0].description).toBe('Project OC shared')

    await fs.rm(cwdHome, { recursive: true, force: true })
  })

  it('silently ignores missing OpenCode/Codex dirs (no throw)', async () => {
    tmpHome = await mkTmpHome()
    // No .config/opencode or .codex dirs exist — should just return []
    const result = await listCommands(tmpHome)
    expect(result).toEqual([])
  })

  it('mixes Claude, OpenCode, and Codex commands and sorts by name', async () => {
    tmpHome = await mkTmpHome()

    // Claude command
    const claudeDir = join(tmpHome, '.claude', 'commands')
    await fs.mkdir(claudeDir, { recursive: true })
    await fs.writeFile(join(claudeDir, 'zclaude.md'), 'Claude command')

    // OpenCode command
    const ocDir = join(tmpHome, '.config', 'opencode', 'commands')
    await fs.mkdir(ocDir, { recursive: true })
    await fs.writeFile(join(ocDir, 'aopencode.md'), 'OpenCode command')

    // Codex command
    const codexDir = join(tmpHome, '.codex')
    await fs.mkdir(codexDir, { recursive: true })
    await fs.writeFile(join(codexDir, 'mcodex.md'), 'Codex command')

    const result = await listCommands(tmpHome)
    const names = result.map((c) => c.name)

    expect(names).toContain('/zclaude')
    expect(names).toContain('/aopencode')
    expect(names).toContain('/mcodex')

    // Verify agent tags
    expect(result.find((c) => c.name === '/zclaude')?.agent).toBe('claude')
    expect(result.find((c) => c.name === '/aopencode')?.agent).toBe('opencode')
    expect(result.find((c) => c.name === '/mcodex')?.agent).toBe('codex')

    // Sorted
    const sorted = [...names].sort()
    expect(names).toEqual(sorted)
  })
})
