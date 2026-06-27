export interface SplitResult {
  stable: string
  pending: string
}

const FENCED_DIRECTIVES = [
  'fork',
  'diagram',
  'callout',
  'ref',
  'code',
  'criteria',
  'questions',
  'decisions',
  'timeline',
  'matrix'
] as const

const FENCE_OPEN = new RegExp(`^:::(?:${FENCED_DIRECTIVES.join('|')})\\b`)
const FENCE_CLOSE = /^:::\s*$/

export function stableAndPending(raw: string): SplitResult {
  const lines = raw.split('\n')
  let inFence = false
  let openIndex = -1

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!inFence && FENCE_OPEN.test(line)) {
      inFence = true
      openIndex = i
    } else if (inFence && FENCE_CLOSE.test(line)) {
      inFence = false
      openIndex = -1
    }
  }

  if (inFence && openIndex >= 0) {
    return {
      stable: lines.slice(0, openIndex).join('\n'),
      pending: lines.slice(openIndex).join('\n')
    }
  }
  return { stable: raw, pending: '' }
}
