import { watch } from 'fs'

/**
 * Watch a vault directory for filesystem changes and invoke `onChange` when
 * something is added, removed, or modified.
 *
 * Events are debounced (~200 ms) so a burst of OS-level notifications triggers
 * only a single `onChange` call.
 *
 * The returned function is a disposer: call it to stop watching and cancel any
 * pending debounce timer.
 *
 * Platform notes:
 * - Windows and macOS: `{ recursive: true }` is supported natively.
 * - Linux: Node.js throws ERR_FEATURE_UNAVAILABLE_ON_PLATFORM for recursive
 *   watches. The try/catch returns a no-op disposer so the app starts normally
 *   on Linux (auto-refresh is simply disabled).
 */
export function watchVault(dir: string, onChange: () => void): () => void {
  let debounceTimer: ReturnType<typeof setTimeout> | null = null

  let watcher: ReturnType<typeof watch> | null = null

  try {
    watcher = watch(dir, { recursive: true }, () => {
      if (debounceTimer !== null) clearTimeout(debounceTimer)
      debounceTimer = setTimeout(() => {
        debounceTimer = null
        onChange()
      }, 200)
    })
  } catch (err) {
    // Recursive watching is not available on this platform (e.g. Linux), or
    // the directory does not exist. Degrade gracefully.
    console.error('[vault-watcher] fs.watch failed — auto-refresh disabled:', err)
    return () => {
      // no-op disposer
    }
  }

  return () => {
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer)
      debounceTimer = null
    }
    watcher?.close()
    watcher = null
  }
}
