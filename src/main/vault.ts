import { promises as fs } from 'fs'
import { basename, dirname, extname, join, relative, resolve, sep } from 'path'
import { parsePlan } from '../shared/plan-format/parse'
import type { Block } from '../shared/plan-format/types'
import type { VaultEntry } from '../shared/ipc'

export type { VaultEntry }

async function walk(dir: string, out: string[]): Promise<void> {
  const entries = await fs.readdir(dir, { withFileTypes: true })
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) await walk(full, out)
    else if (entry.name.endsWith('.md')) out.push(full)
  }
}

function titleOf(blocks: Block[], filePath: string): string {
  for (const block of blocks) {
    if (block.kind === 'prose') {
      const m = /^#\s+(.+)$/m.exec(block.markdown)
      if (m) return m[1].trim()
    }
  }
  return basename(filePath).replace(/\.md$/, '')
}

export async function listPlans(vaultDir: string): Promise<VaultEntry[]> {
  const files: string[] = []
  await walk(vaultDir, files)
  const entries = await Promise.all(
    files.map(async (file): Promise<VaultEntry> => {
      const raw = await fs.readFile(file, 'utf8')
      const { meta, blocks } = parsePlan(raw)
      const relPath = relative(vaultDir, file).split(sep).join('/')
      const parts = relPath.split('/')
      const folder = parts.length > 1 ? parts.slice(0, -1).join('/') : ''
      return { path: file, relPath, folder, title: titleOf(blocks, file), status: meta.status }
    })
  )
  return entries.sort((a, b) => a.relPath.localeCompare(b.relPath))
}

export async function assertInsideVault(vaultDir: string, filePath: string): Promise<void> {
  const baseReal = await fs.realpath(resolve(vaultDir))
  let fileReal: string
  try {
    fileReal = await fs.realpath(resolve(filePath))
  } catch {
    // File (or some trailing segment) does not exist yet. Resolve symlinks on
    // the longest existing ancestor so a symlinked folder can't escape the
    // vault for new-file writes. Walk up until a parent exists.
    let existing = resolve(filePath)
    let tail: string[] = []
    // eslint-disable-next-line no-constant-condition
    while (true) {
      try {
        existing = await fs.realpath(existing)
        break
      } catch {
        tail.unshift(basename(existing))
        const parent = dirname(existing)
        if (parent === existing) {
          // Reached the fs root without an existing dir; use the literal root.
          existing = parent
          break
        }
        existing = parent
      }
    }
    fileReal = tail.length ? join(existing, ...tail) : existing
  }
  if (!fileReal.startsWith(baseReal + sep) && fileReal !== baseReal) {
    throw new Error(`Path "${filePath}" is outside vault "${vaultDir}"`)
  }
}

export async function readPlan(path: string): Promise<string> {
  return fs.readFile(path, 'utf8')
}

export async function writePlan(path: string, raw: string): Promise<void> {
  await fs.writeFile(path, raw, 'utf8')
}

function slugify(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug || 'plan'
}

export async function uniquePlanPath(
  vaultDir: string,
  title: string,
  folder?: string
): Promise<string> {
  const base = slugify(title)
  const targetDir = folder ? join(vaultDir, folder) : vaultDir
  let candidate = join(targetDir, `${base}.md`)
  let n = 2
  // eslint-disable-next-line no-await-in-loop
  while (await fileExists(candidate)) {
    candidate = join(targetDir, `${base}-${n}.md`)
    n++
  }
  return candidate
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await fs.access(path)
    return true
  } catch {
    return false
  }
}

async function ensureUnique(path: string): Promise<string> {
  if (!(await fileExists(path))) return path
  const ext = extname(path)
  const stem = path.slice(0, path.length - ext.length)
  let n = 2
  let candidate = `${stem}-${n}${ext}`
  // eslint-disable-next-line no-await-in-loop
  while (await fileExists(candidate)) {
    n++
    candidate = `${stem}-${n}${ext}`
  }
  return candidate
}

function setH1(raw: string, title: string): string {
  if (/^#\s+.+$/m.test(raw)) return raw.replace(/^#\s+.+$/m, `# ${title}`)
  const fm = /^---\r?\n[\s\S]*?\r?\n---\r?\n/.exec(raw)
  if (fm) return `${raw.slice(0, fm[0].length)}\n# ${title}\n\n${raw.slice(fm[0].length)}`
  return `# ${title}\n\n${raw}`
}

export async function createPlan(
  vaultDir: string,
  title: string,
  folder?: string
): Promise<string> {
  if (folder) {
    const dir = join(vaultDir, folder)
    await assertInsideVault(vaultDir, dir)
    await fs.mkdir(dir, { recursive: true })
  }
  const path = await uniquePlanPath(vaultDir, title, folder)
  await writePlan(path, `---\nstatus: doing\n---\n\n# ${title}\n`)
  return path
}

export async function movePlan(
  vaultDir: string,
  filePath: string,
  folder: string
): Promise<string> {
  await assertInsideVault(vaultDir, filePath)
  const destDir = folder ? join(vaultDir, folder) : vaultDir
  await assertInsideVault(vaultDir, destDir)
  await fs.mkdir(destDir, { recursive: true })
  let dest = join(destDir, basename(filePath))
  if (resolve(dest) === resolve(filePath)) return filePath
  dest = await ensureUnique(dest)
  await fs.rename(filePath, dest)
  return dest
}

export async function renamePlan(
  vaultDir: string,
  filePath: string,
  title: string
): Promise<string> {
  await assertInsideVault(vaultDir, filePath)
  const raw = await fs.readFile(filePath, 'utf8')
  const updated = setH1(raw, title)
  let dest = join(dirname(filePath), `${slugify(title)}.md`)
  if (resolve(dest) !== resolve(filePath)) dest = await ensureUnique(dest)
  await fs.writeFile(dest, updated, 'utf8')
  if (resolve(dest) !== resolve(filePath)) await fs.rm(filePath)
  return dest
}

export async function deletePlan(vaultDir: string, filePath: string): Promise<void> {
  await assertInsideVault(vaultDir, filePath)
  await fs.rm(filePath)
}

export async function createFolder(vaultDir: string, folder: string): Promise<void> {
  const dir = join(vaultDir, folder)
  await assertInsideVault(vaultDir, dir)
  await fs.mkdir(dir, { recursive: true })
}

async function walkFolders(dir: string, vaultDir: string, out: string[]): Promise<void> {
  const entries = await fs.readdir(dir, { withFileTypes: true })
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue
    const full = join(dir, entry.name)
    const rel = relative(vaultDir, full).split(sep).join('/')
    out.push(rel)
    await walkFolders(full, vaultDir, out)
  }
}

export async function listFolders(vaultDir: string): Promise<string[]> {
  const result: string[] = []
  await walkFolders(vaultDir, vaultDir, result)
  return result.sort((a, b) => a.localeCompare(b))
}

export async function renameFolder(
  vaultDir: string,
  folder: string,
  newLeafName: string
): Promise<void> {
  const src = join(vaultDir, folder)
  const dest = join(dirname(src), newLeafName)
  await assertInsideVault(vaultDir, src)
  await assertInsideVault(vaultDir, dest)
  await fs.rename(src, dest)
}

export async function deleteFolder(vaultDir: string, folder: string): Promise<void> {
  const target = join(vaultDir, folder)
  await assertInsideVault(vaultDir, target)
  if (resolve(target) === resolve(vaultDir)) throw new Error('Refusing to delete the vault root')
  await fs.rm(target, { recursive: true, force: true })
}
