import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { promises as fs } from 'fs'
import { join, resolve } from 'path'
import os from 'os'
import { assertInsideDirs, executeTool } from './anthropic-tools'

let tmpDir: string

beforeAll(async () => {
  tmpDir = await fs.mkdtemp(join(os.tmpdir(), 'planfold-tools-test-'))
  await fs.writeFile(join(tmpDir, 'hello.txt'), 'hello world\nsecond line\n', 'utf8')
  await fs.writeFile(join(tmpDir, 'other.ts'), 'export const x = 1\n', 'utf8')
})

afterAll(async () => {
  await fs.rm(tmpDir, { recursive: true, force: true })
})

describe('assertInsideDirs', () => {
  it('accepts a path inside the allowed dir', () => {
    const resolved = assertInsideDirs([tmpDir], join(tmpDir, 'hello.txt'))
    expect(resolved).toContain('hello.txt')
  })

  it('rejects a path outside allowed dirs', () => {
    expect(() => assertInsideDirs([tmpDir], os.tmpdir())).toThrow('outside the allowed context')
  })
})

describe('executeTool — Read', () => {
  it('returns file contents for an in-bounds path', async () => {
    const result = await executeTool([tmpDir], 'Read', { file_path: join(tmpDir, 'hello.txt') })
    expect(result).toContain('hello world')
  })

  it('returns an Error: string for an out-of-bounds path and does not read the file', async () => {
    const outOfBounds = join(os.tmpdir(), 'secret.txt')
    // Create the file outside the allowed dir to confirm it's not read
    await fs.writeFile(outOfBounds, 'sensitive', 'utf8')
    const result = await executeTool([tmpDir], 'Read', { file_path: outOfBounds })
    expect(result.startsWith('Error:')).toBe(true)
    expect(result).not.toContain('sensitive')
    await fs.rm(outOfBounds, { force: true })
  })
})

describe('executeTool — Glob', () => {
  it('returns only in-bounds matches', async () => {
    const result = await executeTool([tmpDir], 'Glob', { pattern: '*.txt' })
    expect(result).toContain('hello.txt')
    // Should not include files outside tmpDir — use resolve() to normalize slashes (Windows compat)
    const resolvedTmpDir = resolve(tmpDir)
    expect(result.split('\n').every((line) => !line || resolve(line).startsWith(resolvedTmpDir))).toBe(true)
  })

  it('returns (no matches) when nothing matches', async () => {
    const result = await executeTool([tmpDir], 'Glob', { pattern: '*.xyz' })
    expect(result).toBe('(no matches)')
  })
})

describe('executeTool — Grep', () => {
  it('returns path:line:text rows for matches', async () => {
    const result = await executeTool([tmpDir], 'Grep', { pattern: 'hello' })
    expect(result).toMatch(/hello\.txt:\d+:hello world/)
  })

  it('returns (no matches) when pattern does not match', async () => {
    const result = await executeTool([tmpDir], 'Grep', { pattern: 'ZZZNOMATCH' })
    expect(result).toBe('(no matches)')
  })
})

describe('executeTool — unknown tool', () => {
  it('returns Unknown tool: for an unknown tool name', async () => {
    const result = await executeTool([tmpDir], 'Bash', { command: 'echo hi' })
    expect(result).toBe('Unknown tool: Bash')
  })
})
