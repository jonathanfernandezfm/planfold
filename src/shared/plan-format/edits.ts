export const EDIT_MARKERS = {
  head: '<<<<<<< SEARCH',
  divider: '=======',
  tail: '>>>>>>> REPLACE'
} as const

export interface EditOp {
  /** Verbatim text to find in the plan. Empty string ⇒ append `replace` to the end. */
  search: string
  /** Replacement (or, when `search` is empty, the text to append). */
  replace: string
}

/** Spec text injected into the agent system prompt so prompt + parser never drift. */
export function editProtocolSpec(): string {
  return [
    'EDIT PROTOCOL — reply with zero or more edit blocks. Each block uses these exact full-line markers:',
    EDIT_MARKERS.head,
    '<verbatim text copied from the current plan>',
    EDIT_MARKERS.divider,
    '<the replacement text>',
    EDIT_MARKERS.tail,
    '',
    'Rules:',
    `1. SEARCH must be copied VERBATIM from the current plan; include enough surrounding text that it is unique. It is matched as an exact substring and only the first occurrence is replaced.`,
    `2. To ADD new content, emit a block whose SEARCH section is EMPTY; its REPLACE text is appended to the end of the document.`,
    `3. Make minimal edits — change only the text that must change; never re-output the whole plan.`,
    `4. If a SEARCH cannot be found verbatim the whole edit fails, so copy carefully.`
  ].join('\n')
}

/** Parse model output into ops. Ignores any prose outside edit blocks. Tolerant of \r\n. */
export function parseEdits(text: string): EditOp[] {
  const lines = text.split(/\r?\n/)
  const ops: EditOp[] = []
  let state: 'outside' | 'search' | 'replace' = 'outside'
  let searchLines: string[] = []
  let replaceLines: string[] = []
  for (const line of lines) {
    const trimmed = line.trim()
    if (state === 'outside') {
      if (trimmed === EDIT_MARKERS.head) {
        state = 'search'
        searchLines = []
        replaceLines = []
      }
      continue
    }
    if (state === 'search') {
      if (trimmed === EDIT_MARKERS.divider) {
        state = 'replace'
      } else {
        searchLines.push(line)
      }
      continue
    }
    // state === 'replace'
    if (trimmed === EDIT_MARKERS.tail) {
      ops.push({ search: searchLines.join('\n'), replace: replaceLines.join('\n') })
      state = 'outside'
    } else {
      replaceLines.push(line)
    }
  }
  // An incomplete block at EOF is dropped (state !== 'outside').
  return ops
}

/** Apply ops to `base`. First exact occurrence per op; empty search ⇒ append. */
export function applyEdits(base: string, ops: EditOp[]): { result: string; failed: EditOp[] } {
  let result = base
  const failed: EditOp[] = []
  for (const op of ops) {
    if (op.search.trim() === '') {
      result = result.replace(/\s+$/, '') + '\n\n' + op.replace.trim() + '\n'
      continue
    }
    const i = result.indexOf(op.search)
    if (i >= 0) {
      result = result.slice(0, i) + op.replace + result.slice(i + op.search.length)
      continue
    }
    // CRLF-normalized retry: normalize both sides to \n and splice into the normalized result.
    const normResult = result.replace(/\r\n/g, '\n')
    const normSearch = op.search.replace(/\r\n/g, '\n')
    const j = normResult.indexOf(normSearch)
    if (j >= 0) {
      result = normResult.slice(0, j) + op.replace + normResult.slice(j + normSearch.length)
      continue
    }
    failed.push(op)
  }
  return { result, failed }
}

/** Convenience used by the renderer: parse + apply + all-or-nothing decision. */
export function resolveEdit(
  base: string,
  modelOutput: string
): { ok: true; result: string } | { ok: false } {
  const ops = parseEdits(modelOutput)
  if (ops.length === 0) return { ok: false }
  const { result, failed } = applyEdits(base, ops)
  if (failed.length > 0) return { ok: false }
  return { ok: true, result }
}
