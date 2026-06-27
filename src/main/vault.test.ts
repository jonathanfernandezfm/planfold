import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync, symlinkSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { listPlans, readPlan, writePlan, assertInsideVault, uniquePlanPath } from './vault'
import {
  createPlan,
  movePlan,
  renamePlan,
  deletePlan,
  createFolder,
  listFolders,
  renameFolder,
  deleteFolder
} from './vault'

let dir: string

function canCreateSymlinks(): boolean {
  const a = mkdtempSync(join(tmpdir(), 'planfold-symtest-'))
  const b = mkdtempSync(join(tmpdir(), 'planfold-symtest-'))
  try {
    symlinkSync(a, join(b, 'link'))
    return true
  } catch (err) {
    console.warn(
      `Skipping symlink-dependent vault tests: symlink creation failed with ${
        (err as NodeJS.ErrnoException).code
      }`
    )
    return false
  } finally {
    rmSync(a, { recursive: true, force: true })
    rmSync(b, { recursive: true, force: true })
  }
}

// Symlink creation can fail with EPERM on Windows when Developer Mode is off.
const symlinkTest = canCreateSymlinks() ? it : it.skip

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

  it('returns entries sorted by relPath regardless of read order', async () => {
    for (const name of ['zeta', 'alpha', 'mid', 'beta']) {
      writeFileSync(join(dir, `${name}.md`), `---\nstatus: todo\n---\n\n# ${name}`)
    }
    const entries = await listPlans(dir)
    expect(entries.map((e) => e.relPath)).toEqual([
      'alpha.md',
      'beta.md',
      'mid.md',
      'zeta.md'
    ])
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
  it('allows paths inside the vault', async () => {
    await expect(assertInsideVault(dir, join(dir, 'plan.md'))).resolves.toBeUndefined()
  })
  it('throws for paths outside the vault', async () => {
    await expect(assertInsideVault(dir, join(dir, '..', 'outside.md'))).rejects.toThrow()
  })
  it('throws for path traversal via resolve', async () => {
    await expect(
      assertInsideVault(dir, join(dir, 'sub', '..', '..', 'outside.md'))
    ).rejects.toThrow()
  })

  symlinkTest('rejects a not-yet-existing target under a symlinked folder that escapes the vault', async () => {
    const outside = mkdtempSync(join(tmpdir(), 'planfold-outside-'))
    try {
      symlinkSync(outside, join(dir, 'link'))
      await expect(assertInsideVault(dir, join(dir, 'link', 'newfile.md'))).rejects.toThrow(
        /outside vault/
      )
    } finally {
      rmSync(outside, { recursive: true, force: true })
    }
  })

  symlinkTest('allows a not-yet-existing target under a symlink that points back inside the vault', async () => {
    mkdirSync(join(dir, 'sub'))
    symlinkSync(join(dir, 'sub'), join(dir, 'link'))
    await expect(
      assertInsideVault(dir, join(dir, 'link', 'newfile.md'))
    ).resolves.toBeUndefined()
  })

  it('allows a deeply nested non-existent tail under a real vault dir', async () => {
    await expect(
      assertInsideVault(dir, join(dir, 'a', 'b', 'c', 'new.md'))
    ).resolves.toBeUndefined()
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

  it('resolves the path inside a folder when folder is provided', async () => {
    mkdirSync(join(dir, 'Sub'))
    const p = await uniquePlanPath(dir, 'My Task', 'Sub')
    expect(p).toBe(join(dir, 'Sub', 'my-task.md'))
  })
})

describe('createPlan', () => {
  it('creates a stub with frontmatter + H1 and returns its path', async () => {
    const p = await createPlan(dir, 'My Draft')
    expect(p).toBe(join(dir, 'my-draft.md'))
    expect(readFileSync(p, 'utf8')).toBe('---\nstatus: doing\n---\n\n# My Draft\n')
  })

  it('creates a plan inside a subfolder, creating the dir if needed', async () => {
    const p = await createPlan(dir, 'Feature Plan', 'Ideas')
    expect(p).toBe(join(dir, 'Ideas', 'feature-plan.md'))
    expect(existsSync(join(dir, 'Ideas'))).toBe(true)
    expect(readFileSync(p, 'utf8')).toBe('---\nstatus: doing\n---\n\n# Feature Plan\n')
  })

  it('avoids collisions inside a subfolder', async () => {
    mkdirSync(join(dir, 'Work'))
    writeFileSync(join(dir, 'Work', 'plan.md'), 'x')
    const p = await createPlan(dir, 'Plan', 'Work')
    expect(p).toBe(join(dir, 'Work', 'plan-2.md'))
  })

  it('throws when the folder escapes the vault', async () => {
    await expect(createPlan(dir, 'Evil', '../outside')).rejects.toThrow()
  })
})

describe('movePlan', () => {
  it('moves a plan into a folder, creating it', async () => {
    const src = await createPlan(dir, 'Plan A')
    const moved = await movePlan(dir, src, 'Portal')
    expect(moved).toBe(join(dir, 'Portal', 'plan-a.md'))
    expect(existsSync(src)).toBe(false)
    expect(existsSync(moved)).toBe(true)
  })

  it('moves a plan back to root', async () => {
    mkdirSync(join(dir, 'X'))
    const src = await createPlan(join(dir, 'X'), 'Inside')
    const moved = await movePlan(dir, src, '')
    expect(moved).toBe(join(dir, 'inside.md'))
  })
})

describe('renamePlan', () => {
  it('rewrites the H1 and renames the file', async () => {
    const src = await createPlan(dir, 'Old Title')
    const renamed = await renamePlan(dir, src, 'New Title')
    expect(renamed).toBe(join(dir, 'new-title.md'))
    expect(existsSync(src)).toBe(false)
    expect(readFileSync(renamed, 'utf8')).toContain('# New Title')
  })

  it('updates H1 in place when new title slugifies to the same filename', async () => {
    // e.g. "My Plan" → slug "my-plan" and "My  Plan!" → slug "my-plan" (same slug)
    const src = await createPlan(dir, 'My Plan')
    // Rename to a title whose slug is identical ("My Plan!" → "my-plan")
    const result = await renamePlan(dir, src, 'My Plan!')
    // File should still exist at the original path — no rename/delete occurred
    expect(result).toBe(src)
    expect(existsSync(src)).toBe(true)
    // H1 should be updated to the new display title
    expect(readFileSync(src, 'utf8')).toContain('# My Plan!')
  })

  it('inserts the H1 after CRLF frontmatter when the file has no heading', async () => {
    const file = join(dir, 'crlf.md')
    writeFileSync(file, '---\r\nstatus: todo\r\n---\r\n\r\njust prose')
    const dest = await renamePlan(dir, file, 'New Title')
    const out = readFileSync(dest, 'utf8')
    // Frontmatter must still be at the very top …
    expect(out.startsWith('---')).toBe(true)
    // … and the new H1 must appear after the closing fence, not above it.
    const fenceEnd = out.indexOf('---', 3)
    expect(out.indexOf('# New Title')).toBeGreaterThan(fenceEnd)
  })
})

describe('deletePlan', () => {
  it('removes the file', async () => {
    const src = await createPlan(dir, 'Gone')
    await deletePlan(dir, src)
    expect(existsSync(src)).toBe(false)
  })
})

describe('createFolder', () => {
  it('creates a folder under the vault', async () => {
    await createFolder(dir, 'Ideas')
    expect(existsSync(join(dir, 'Ideas'))).toBe(true)
  })
})

describe('listFolders', () => {
  it('returns top-level folders including empty ones, sorted', async () => {
    await createFolder(dir, 'Beta')
    await createFolder(dir, 'Alpha')
    await createPlan(join(dir, 'Alpha'), 'p') // Alpha has a plan; Beta is empty
    expect(await listFolders(dir)).toEqual(['Alpha', 'Beta'])
  })

  it('ignores dot-directories', async () => {
    mkdirSync(join(dir, '.hidden'))
    await createFolder(dir, 'Visible')
    expect(await listFolders(dir)).toEqual(['Visible'])
  })
})

describe('renameFolder', () => {
  it('renames a folder', async () => {
    await createFolder(dir, 'Old')
    await renameFolder(dir, 'Old', 'New')
    expect(existsSync(join(dir, 'Old'))).toBe(false)
    expect(existsSync(join(dir, 'New'))).toBe(true)
  })
})

describe('deleteFolder', () => {
  it('deletes a folder and its contents', async () => {
    await createFolder(dir, 'Trash')
    await createPlan(join(dir, 'Trash'), 'x')
    await deleteFolder(dir, 'Trash')
    expect(existsSync(join(dir, 'Trash'))).toBe(false)
  })

  it('refuses to delete the vault root', async () => {
    await expect(deleteFolder(dir, '')).rejects.toThrow('Refusing to delete the vault root')
  })
})
