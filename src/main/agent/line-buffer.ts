export interface LineBuffer {
  push(chunk: string): string[]
  flush(): string[]
}

export function createLineBuffer(): LineBuffer {
  let pending = ''
  return {
    push(chunk: string): string[] {
      pending += chunk
      const parts = pending.split('\n')
      pending = parts.pop() ?? ''
      return parts.filter((line) => line.trim() !== '')
    },
    flush(): string[] {
      const rest = pending
      pending = ''
      return rest.trim() ? [rest] : []
    }
  }
}
