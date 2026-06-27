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

describe('executeTool — bounds guards', () => {
  let guardDir: string

  beforeAll(async () => {
    guardDir = await fs.mkdtemp(join(os.tmpdir(), 'planfold-tools-guard-'))
  })

  afterAll(async () => {
    await fs.rm(guardDir, { recursive: true, force: true })
  })

  it('toolRead rejects an oversized file with the too-large message', async () => {
    const MAX_FILE_BYTES = 5 * 1024 * 1024
    const p = join(guardDir, 'big.txt')
    await fs.writeFile(p, 'x'.repeat(MAX_FILE_BYTES + 1), 'utf8')
    const result = await executeTool([guardDir], 'Read', { file_path: p })
    expect(result.startsWith('(file too large:')).toBe(true)
    // Sanity: the limit value is echoed.
    expect(result).toContain(`limit ${MAX_FILE_BYTES} bytes`)
  })

  it('toolGrep rejects a pattern longer than MAX_PATTERN_LEN', async () => {
    const result = await executeTool([guardDir], 'Grep', { pattern: 'a'.repeat(600) })
    expect(result).toBe('(pattern too complex)')
  })

  it('toolGrep truncates long lines before matching and still finds the needle', async () => {
    const MAX_LINE_CHARS = 10_000
    const p = join(guardDir, 'longline.txt')
    // Total line exceeds MAX_LINE_CHARS so truncation kicks in, but the needle
    // sits within the first MAX_LINE_CHARS chars so the truncated line still matches.
    await fs.writeFile(p, 'x'.repeat(MAX_LINE_CHARS - 10) + 'needle' + 'y'.repeat(100), 'utf8')
    const result = await executeTool([guardDir], 'Grep', { pattern: 'needle', path: guardDir })
    expect(result).toContain('needle')
    // The matched text in the result must be bounded by the truncation cap.
    // Result row format is "<path>:<lineNo>:<truncated line>".
    const row = result.split('\n')[0]
    const lastColon = row.lastIndexOf(':')
    const matchedText = row.slice(lastColon + 1)
    expect(matchedText.length).toBeLessThanOrEqual(MAX_LINE_CHARS)
  })

  it('toolGrep skips oversized files without throwing and still returns small-file matches', async () => {
    const MAX_FILE_BYTES = 5 * 1024 * 1024
    const big = join(guardDir, 'huge.txt')
    await fs.writeFile(big, 'y'.repeat(MAX_FILE_BYTES + 1), 'utf8')
    const small = join(guardDir, 'small.txt')
    await fs.writeFile(small, 'uniquematchhere\n', 'utf8')
    const result = await executeTool([guardDir], 'Grep', { pattern: 'uniquematchhere', path: guardDir })
    expect(result).toContain('uniquematchhere')
    expect(result).not.toContain('Error:')
    await fs.rm(big, { force: true })
    await fs.rm(small, { force: true })
  })

  it('toolGrep returns within a few seconds against a catastrophic ReDoS pattern', async () => {
    const MAX_LINE_CHARS = 10_000
    const p = join(guardDir, 'redos.txt')
    // Line of `a`s exactly at the truncation cap; `^(a+)+$` is catastrophic on
    // a non-matching line of `a`s without truncation.
    await fs.writeFile(p, 'a'.repeat(MAX_LINE_CHARS), 'utf8')
    const timeout = new Promise<'timeout'>(resolve => setTimeout(() => resolve('timeout'), 5000))
    const run = executeTool([guardDir], 'Grep', { pattern: '^(a+)+$', path: guardDir })
    const result = await Promise.race([run, timeout])
    expect(result).not.toBe('timeout')
    await fs.rm(p, { force: true })
  })
})
