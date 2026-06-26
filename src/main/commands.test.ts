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
})
