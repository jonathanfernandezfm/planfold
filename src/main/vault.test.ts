import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { listPlans, readPlan, writePlan, assertInsideVault, uniquePlanPath } from './vault'

let dir: string

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'planfold-vault-'))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

describe('listPlans', () => {
  it('lists .md files with title, status, and top-level folder', async () => {
    mkdirSync(join(dir, 'Portal'))
    writeFileSync(
      join(dir, 'Portal', 'auth.md'),
      '---\nstatus: doing\n---\n\n# Auth to Context\n\nbody'
    )
    writeFileSync(join(dir, 'loose.md'), '# Loose Plan\n\nno frontmatter')

    const entries = await listPlans(dir)
    const byTitle = Object.fromEntries(entries.map((e) => [e.title, e]))

    expect(entries).toHaveLength(2)
    expect(byTitle['Auth to Context'].status).toBe('doing')
    expect(byTitle['Auth to Context'].folder).toBe('Portal')
    expect(byTitle['Auth to Context'].relPath).toBe('Portal/auth.md')
    expect(byTitle['Loose Plan'].status).toBe('todo')
    expect(byTitle['Loose Plan'].folder).toBe('')
  })

  it('falls back to the filename when there is no H1', async () => {
    writeFileSync(join(dir, 'no-title.md'), '---\nstatus: todo\n---\n\njust prose')
    const entries = await listPlans(dir)
    expect(entries[0].title).toBe('no-title')
  })

  it('ignores dotfiles and dot-directories', async () => {
    mkdirSync(join(dir, '.git'))
    writeFileSync(join(dir, '.git', 'config.md'), '# Should be ignored')
    writeFileSync(join(dir, 'real.md'), '# Real')
    const entries = await listPlans(dir)
    expect(entries.map((e) => e.title)).toEqual(['Real'])
  })
})

describe('readPlan / writePlan', () => {
  it('round-trips file content', async () => {
    const p = join(dir, 'x.md')
    await writePlan(p, '# Hello\n')
    expect(await readPlan(p)).toBe('# Hello\n')
    expect(readFileSync(p, 'utf8')).toBe('# Hello\n')
  })
})

describe('assertInsideVault', () => {
  it('allows paths inside the vault', () => {
    expect(() => assertInsideVault(dir, join(dir, 'plan.md'))).not.toThrow()
  })
  it('throws for paths outside the vault', () => {
    expect(() => assertInsideVault(dir, join(dir, '..', 'outside.md'))).toThrow()
  })
  it('throws for path traversal via resolve', () => {
    expect(() => assertInsideVault(dir, join(dir, 'sub', '..', '..', 'outside.md'))).toThrow()
  })
})

describe('uniquePlanPath', () => {
  it('slugifies the title into a .md path in the vault root', async () => {
    const p = await uniquePlanPath(dir, 'Migrate Auth to Context!')
    expect(p).toBe(join(dir, 'migrate-auth-to-context.md'))
  })

  it('avoids collisions by appending a numeric suffix', async () => {
    writeFileSync(join(dir, 'plan.md'), 'x')
    const p = await uniquePlanPath(dir, 'Plan')
    expect(p).toBe(join(dir, 'plan-2.md'))
    expect(existsSync(p)).toBe(false)
  })

  it('falls back to "plan" for an empty title', async () => {
    const p = await uniquePlanPath(dir, '   ')
    expect(p).toBe(join(dir, 'plan.md'))
  })
})
