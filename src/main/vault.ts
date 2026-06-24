import { promises as fs } from 'fs'
import { basename, join, relative, resolve, sep } from 'path'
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
  const entries: VaultEntry[] = []
  for (const file of files) {
    const raw = await fs.readFile(file, 'utf8')
    const { meta, blocks } = parsePlan(raw)
    const relPath = relative(vaultDir, file).split(sep).join('/')
    const folder = relPath.includes('/') ? relPath.split('/')[0] : ''
    entries.push({ path: file, relPath, folder, title: titleOf(blocks, file), status: meta.status })
  }
  return entries.sort((a, b) => a.relPath.localeCompare(b.relPath))
}

export function assertInsideVault(vaultDir: string, filePath: string): void {
  const resolved = resolve(filePath)
  const base = resolve(vaultDir)
  if (!resolved.startsWith(base + sep) && resolved !== base) {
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

export async function uniquePlanPath(vaultDir: string, title: string): Promise<string> {
  const base = slugify(title)
  let candidate = join(vaultDir, `${base}.md`)
  let n = 2
  // eslint-disable-next-line no-await-in-loop
  while (await fileExists(candidate)) {
    candidate = join(vaultDir, `${base}-${n}.md`)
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
