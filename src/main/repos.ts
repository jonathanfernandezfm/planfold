import { execFile } from 'child_process'
import { existsSync } from 'fs'
import { isAbsolute } from 'path'

/**
 * Injectable seam over `git` (default impl uses `execFile` WITHOUT a shell, so a
 * user-controlled path can't reach cmd.exe). Mirrors how `runner.ts`/`cli-detect.ts`
 * inject their spawn seam for tests.
 */
export interface GitRunner {
  run(repoPath: string, args: string[]): Promise<string>
}

const defaultRunner: GitRunner = {
  run(repoPath, args) {
    return new Promise((resolve, reject) => {
      execFile('git', ['-C', repoPath, ...args], { maxBuffer: 1024 * 1024 }, (err, stdout) => {
        if (err) reject(err)
        else resolve(stdout)
      })
    })
  }
}

function assertRepoPath(repoPath: string): void {
  if (typeof repoPath !== 'string' || repoPath.length === 0) {
    throw new Error('repoPath must be a non-empty string')
  }
  if (!isAbsolute(repoPath)) throw new Error(`repoPath must be absolute: ${repoPath}`)
  if (!existsSync(repoPath)) throw new Error(`Repository path does not exist: ${repoPath}`)
}

async function isGitRepo(repoPath: string, runner: GitRunner): Promise<boolean> {
  try {
    const out = await runner.run(repoPath, ['rev-parse', '--git-dir'])
    return out.trim().length > 0
  } catch {
    return false
  }
}

/**
 * Parse the output of `git branch --list` into branch names: strip the leading
 * `*` current-branch marker and surrounding whitespace, drop empty lines and
 * detached-HEAD markers (`(HEAD detached …)`).
 */
export function parseBranchList(output: string): string[] {
  return output
    .split(/\r?\n/)
    .map((line) => line.replace(/^\*/, '').trim())
    .filter((b) => b.length > 0 && !(b.startsWith('(') && b.endsWith(')')))
}

/**
 * List local branches of the repository at `repoPath`. Throws a clear Error if
 * the path is missing, not absolute, or not a git repository.
 */
export async function listLocalBranches(
  repoPath: string,
  runner: GitRunner = defaultRunner
): Promise<string[]> {
  assertRepoPath(repoPath)
  if (!(await isGitRepo(repoPath, runner))) {
    throw new Error(`Not a git repository: ${repoPath}`)
  }
  const out = await runner.run(repoPath, ['branch', '--list'])
  return parseBranchList(out)
}

/**
 * Current branch name (`git branch --show-current`), or `null` in detached HEAD.
 */
export async function currentBranch(
  repoPath: string,
  runner: GitRunner = defaultRunner
): Promise<string | null> {
  assertRepoPath(repoPath)
  if (!(await isGitRepo(repoPath, runner))) {
    throw new Error(`Not a git repository: ${repoPath}`)
  }
  const out = (await runner.run(repoPath, ['branch', '--show-current'])).trim()
  return out.length > 0 ? out : null
}
