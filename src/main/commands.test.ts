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
})
