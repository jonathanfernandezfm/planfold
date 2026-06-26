import { spawnSync } from 'child_process'

/**
 * True if `bin` responds to `--version` on PATH. `shell: true` so Windows
 * `.cmd` shims (claude.cmd / codex.cmd) resolve. The bin name is a hardcoded
 * constant, never user input, so shell invocation is safe here.
 */
export function isCliInstalled(bin: string, impl: typeof spawnSync = spawnSync): boolean {
  try {
    const res = impl(bin, ['--version'], { shell: true })
    return res.status === 0
  } catch {
    return false
  }
}
