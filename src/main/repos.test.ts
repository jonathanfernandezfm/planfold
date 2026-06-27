import { describe, it, expect } from 'vitest'
import { tmpdir } from 'os'
import { join } from 'path'
import { parseBranchList, listLocalBranches, type GitRunner } from './repos'

function runner(responses: Array<{ args: string[]; out: string; err?: Error }>): GitRunner {
  let i = 0
  return {
    run: async (_repoPath, args) => {
      const match = responses[i++]
      if (!match) throw new Error(`unexpected git call: ${args.join(' ')}`)
      if (match.err) throw match.err
      return match.out
    }
  }
}

describe('parseBranchList', () => {
  it('strips the current-branch marker and whitespace', () => {
    expect(parseBranchList('* main\n  develop\n  feature/x\n')).toEqual([
      'main',
      'develop',
      'feature/x'
    ])
  })

  it('drops empty lines and detached-HEAD markers', () => {
    expect(
      parseBranchList('* (HEAD detached at abc1234)\n  main\n\n  release/1\n')
    ).toEqual(['main', 'release/1'])
  })

  it('handles CRLF output', () => {
    expect(parseBranchList('* main\r\n  dev\r\n')).toEqual(['main', 'dev'])
  })

  it('returns [] for empty output', () => {
    expect(parseBranchList('')).toEqual([])
  })
})

describe('listLocalBranches', () => {
  it('parses branches from injected git output', async () => {
    const r = runner([
      { args: ['rev-parse', '--git-dir'], out: '.git\n' },
      { args: ['branch', '--list'], out: '* main\n  develop\n' }
    ])
    // Use tmpdir() — a path that is guaranteed to exist on the host — so the
    // existsSync check passes. The actual git calls are handled by the fake runner.
    expect(await listLocalBranches(tmpdir(), r)).toEqual(['main', 'develop'])
  })

  it('throws "Not a git repository" when rev-parse fails', async () => {
    const r = runner([
      { args: ['rev-parse', '--git-dir'], out: '', err: new Error('not a git repo') }
    ])
    await expect(listLocalBranches(tmpdir(), r)).rejects.toThrow(/Not a git repository/)
  })

  it('throws when the path does not exist', async () => {
    const missing = join(tmpdir(), 'planfold-definitely-missing-132', 'deep')
    await expect(listLocalBranches(missing)).rejects.toThrow(/does not exist/)
  })

  it('throws when the path is not absolute', async () => {
    await expect(listLocalBranches('relative/path')).rejects.toThrow(/absolute/)
  })
})
