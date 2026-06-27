import type {
  Block,
  CriteriaItem,
  DecisionItem,
  DecisionStatus,
  ForkOption,
  MatrixOption,
  PlanDoc,
  PlanMeta,
  QuestionItem,
  RefItem,
  RiskItem,
  RiskSeverity,
  TaskItem,
  TaskStatus,
  TimelinePhase
} from './types'

function parseFrontmatter(raw: string): { data: Record<string, unknown>; content: string } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)/.exec(raw)
  if (!match) return { data: {}, content: raw }
  const data: Record<string, unknown> = {}
  for (const line of match[1].split('\n')) {
    const colon = line.indexOf(':')
    if (colon < 1) continue
    const key = line.slice(0, colon).trim()
    const val = line.slice(colon + 1).trim()
    if (val === 'true') data[key] = true
    else if (val === 'false') data[key] = false
    else if (val !== '' && !isNaN(Number(val))) data[key] = Number(val)
    else data[key] = val
  }
  return { data, content: match[2] }
}

const FORK_OPEN = /^:::fork(?:\{([^}]*)\})?\s*$/
const DIAGRAM_OPEN = /^:::diagram(?:\{([^}]*)\})?\s*$/
const CALLOUT_OPEN = /^:::callout(?:\{([^}]*)\})?\s*$/
const REF_OPEN = /^:::ref(?:\{([^}]*)\})?\s*$/
const CODE_OPEN = /^:::code(?:\{([^}]*)\})?\s*$/
const CRITERIA_OPEN = /^:::criteria(?:\{([^}]*)\})?\s*$/
const QUESTIONS_OPEN = /^:::questions(?:\{([^}]*)\})?\s*$/
const DECISIONS_OPEN = /^:::decisions(?:\{([^}]*)\})?\s*$/
const RISKS_OPEN = /^:::risks(?:\{([^}]*)\})?\s*$/
const TIMELINE_OPEN = /^:::timeline(?:\{([^}]*)\})?\s*$/
const MATRIX_OPEN = /^:::matrix(?:\{([^}]*)\})?\s*$/
const FENCE_CLOSE = /^:::\s*$/
const TASK_LINE = /^- \[( |x|\/)\]\s+(.*)$/
const CRITERIA_LINE = /^- \[([ x])\]\s+(.*)$/
const OPTION_LINE = /^- option\(([^)]*)\)\s*(.*)$/
const QUESTION_LINE = /^- question\(([^)]*)\)\s*(.*)$/
const DECISION_LINE = /^- decision\(([^)]*)\)\s*(.*)$/
const RISK_LINE = /^- risk\(([^)]*)\)\s*(.*)$/
const TIMELINE_LINE = /^- phase\(([^)]*)\)\s+(done\s+)?(.*?)(?:\s+@\s+(\S+))?$/
const MATRIX_OPTION_LINE = /^- option\(([^)]*)\)\s+(.*?)\s*\|\s*(.+)$/
const MATRIX_CRITERIA_LINE = /^criteria:\s*(.+)$/
const WINNER_LINE = /^winner:\s*(\S+)$/
const REF_LINE = /^-\s+file\(([^)]*)\)\s*(.*)$/
const WHY_LINE = /^why:\s*(.*)$/

function parseAttrs(s: string | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  if (!s) return out
  const re = /(\w+)\s*=\s*(?:"((?:\\.|[^"\\])*)"|([^,\s]+))/g
  let m: RegExpExecArray | null
  while ((m = re.exec(s))) {
    const raw = m[2] ?? m[3]
    out[m[1]] = m[2] !== undefined ? raw.replace(/\\(.)/g, '$1') : raw
  }
  return out
}

function parseOption(inner: string, text: string): ForkOption {
  let id = ''
  let selected = false
  for (const part of inner.split(',').map((x) => x.trim())) {
    if (part === 'selected') selected = true
    else if (part.startsWith('id=')) id = part.slice(3).trim()
  }
  return { id, text: text.trim(), selected }
}

function parseQuestion(inner: string, text: string): QuestionItem {
  let id = ''
  let resolved = false
  for (const part of inner.split(',').map((x) => x.trim())) {
    if (part === 'resolved') resolved = true
    else if (part.startsWith('id=')) id = part.slice(3).trim()
  }
  return { id, text: text.trim(), resolved }
}

const DECISION_STATUSES: ReadonlySet<string> = new Set(['proposed', 'accepted', 'rejected'])

function parseDecision(inner: string, text: string): DecisionItem {
  let id = ''
  let status: DecisionStatus = 'proposed'
  for (const part of inner.split(',').map((x) => x.trim())) {
    if (part.startsWith('id=')) id = part.slice(3).trim()
    else if (DECISION_STATUSES.has(part)) status = part as DecisionStatus
  }
  return { id, title: text.trim(), status }
}

const RISK_SEVERITIES: ReadonlySet<string> = new Set(['low', 'med', 'high'])

function parseRisk(inner: string, text: string): RiskItem {
  let id = ''
  let severity: RiskSeverity = 'low'
  for (const part of inner.split(',').map((x) => x.trim())) {
    if (part.startsWith('id=')) id = part.slice(3).trim()
    else if (part.startsWith('severity=')) {
      const val = part.slice(9).trim()
      if (RISK_SEVERITIES.has(val)) severity = val as RiskSeverity
    } else if (RISK_SEVERITIES.has(part)) {
      severity = part as RiskSeverity
    }
  }
  return { id, severity, title: text.trim() }
}

function taskStatus(marker: string): TaskStatus {
  if (marker === 'x') return 'done'
  if (marker === '/') return 'doing'
  return 'todo'
}

export function parseBlocks(body: string): Block[] {
  const lines = body.split(/\r?\n/)
  const blocks: Block[] = []
  let prose: string[] = []

  const flushProse = (): void => {
    const text = prose.join('\n').trim()
    if (text) blocks.push({ kind: 'prose', markdown: text })
    prose = []
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const fork = FORK_OPEN.exec(line)
    const diagram = DIAGRAM_OPEN.exec(line)
    const callout = CALLOUT_OPEN.exec(line)
    const ref = REF_OPEN.exec(line)
    const code = CODE_OPEN.exec(line)
    const criteria = CRITERIA_OPEN.exec(line)
    const questions = QUESTIONS_OPEN.exec(line)
    const decisions = DECISIONS_OPEN.exec(line)
    const risks = RISKS_OPEN.exec(line)
    const timeline = TIMELINE_OPEN.exec(line)
    const matrix = MATRIX_OPEN.exec(line)

    if (fork) {
      flushProse()
      const attrs = parseAttrs(fork[1])
      const options: ForkOption[] = []
      let why: string | undefined
      i++
      for (; i < lines.length && !FENCE_CLOSE.test(lines[i]); i++) {
        const opt = OPTION_LINE.exec(lines[i])
        const w = WHY_LINE.exec(lines[i])
        if (opt) options.push(parseOption(opt[1], opt[2]))
        else if (w) why = w[1].trim()
      }
      const block: Extract<Block, { kind: 'fork' }> = {
        kind: 'fork',
        question: attrs.q ?? '',
        options
      }
      if (why !== undefined) block.why = why
      blocks.push(block)
    } else if (diagram) {
      flushProse()
      const attrs = parseAttrs(diagram[1])
      const src: string[] = []
      i++
      for (; i < lines.length && !FENCE_CLOSE.test(lines[i]); i++) src.push(lines[i])
      blocks.push({
        kind: 'diagram',
        diagramKind: attrs.kind ?? 'flow',
        source: src.join('\n').trim()
      })
    } else if (callout) {
      flushProse()
      const attrs = parseAttrs(callout[1])
      const body: string[] = []
      i++
      for (; i < lines.length && !FENCE_CLOSE.test(lines[i]); i++) body.push(lines[i])
      blocks.push({
        kind: 'callout',
        calloutKind: attrs.kind ?? 'note',
        markdown: body.join('\n').trim()
      })
    } else if (ref) {
      flushProse()
      const files: RefItem[] = []
      i++
      for (; i < lines.length && !FENCE_CLOSE.test(lines[i]); i++) {
        const r = REF_LINE.exec(lines[i])
        if (r) files.push({ path: r[1].trim(), label: r[2].trim() })
      }
      blocks.push({ kind: 'ref', files })
    } else if (code) {
      flushProse()
      const attrs = parseAttrs(code[1])
      const body: string[] = []
      i++
      for (; i < lines.length && !FENCE_CLOSE.test(lines[i]); i++) body.push(lines[i])
      const block: Extract<Block, { kind: 'code' }> = {
        kind: 'code',
        diff: body.join('\n').trim()
      }
      if (attrs.lang) block.lang = attrs.lang
      if (attrs.title) block.title = attrs.title
      blocks.push(block)
    } else if (criteria) {
      flushProse()
      const items: CriteriaItem[] = []
      i++
      for (; i < lines.length && !FENCE_CLOSE.test(lines[i]); i++) {
        const c = CRITERIA_LINE.exec(lines[i])
        if (c) items.push({ label: c[2].trim(), met: c[1] === 'x' })
      }
      blocks.push({ kind: 'criteria', items })
    } else if (questions) {
      flushProse()
      const items: QuestionItem[] = []
      i++
      for (; i < lines.length && !FENCE_CLOSE.test(lines[i]); i++) {
        const q = QUESTION_LINE.exec(lines[i])
        if (q) items.push(parseQuestion(q[1], q[2]))
      }
      blocks.push({ kind: 'questions', items })
    } else if (decisions) {
      flushProse()
      const items: DecisionItem[] = []
      i++
      for (; i < lines.length && !FENCE_CLOSE.test(lines[i]); i++) {
        const d = DECISION_LINE.exec(lines[i])
        if (d) items.push(parseDecision(d[1], d[2]))
      }
      blocks.push({ kind: 'decisions', items })
    } else if (risks) {
      flushProse()
      const items: RiskItem[] = []
      i++
      for (; i < lines.length && !FENCE_CLOSE.test(lines[i]); i++) {
        const r = RISK_LINE.exec(lines[i])
        if (r) items.push(parseRisk(r[1], r[2]))
      }
      blocks.push({ kind: 'risks', items })
    } else if (timeline) {
      flushProse()
      const items: TimelinePhase[] = []
      i++
      for (; i < lines.length && !FENCE_CLOSE.test(lines[i]); i++) {
        const p = TIMELINE_LINE.exec(lines[i])
        if (p) {
          const phase: TimelinePhase = { label: p[3].trim(), done: Boolean(p[2]) }
          if (p[4]) phase.date = p[4].trim()
          items.push(phase)
        }
      }
      blocks.push({ kind: 'timeline', items })
    } else if (matrix) {
      flushProse()
      const attrs = parseAttrs(matrix[1])
      let criteria: string[] = []
      const options: MatrixOption[] = []
      let winner: string | undefined
      i++
      for (; i < lines.length && !FENCE_CLOSE.test(lines[i]); i++) {
        const cl = MATRIX_CRITERIA_LINE.exec(lines[i])
        const mo = MATRIX_OPTION_LINE.exec(lines[i])
        const wl = WINNER_LINE.exec(lines[i])
        if (cl) {
          criteria = cl[1]
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean)
        } else if (mo) {
          const parsed = parseOption(mo[1], mo[2])
          const cells = mo[3].split('|').map((x) => x.trim())
          while (cells.length < criteria.length) cells.push('')
          options.push({ id: parsed.id, text: parsed.text, cells })
        } else if (wl) {
          winner = wl[1].trim()
        }
      }
      const block: Extract<Block, { kind: 'matrix' }> = {
        kind: 'matrix',
        question: attrs.q ?? '',
        criteria,
        options
      }
      if (winner !== undefined) block.winner = winner
      blocks.push(block)
    } else if (TASK_LINE.test(line)) {
      flushProse()
      const items: TaskItem[] = []
      for (; i < lines.length; i++) {
        const t = TASK_LINE.exec(lines[i])
        if (!t) {
          i--
          break
        }
        items.push({ label: t[2].trim(), status: taskStatus(t[1]) })
      }
      blocks.push({ kind: 'tasks', items })
    } else {
      prose.push(line)
    }
  }
  flushProse()
  return blocks
}

function normalizeMeta(data: Record<string, unknown>): PlanMeta {
  if (typeof data.status === 'string') return data as PlanMeta
  const { status: _ignored, ...rest } = data
  return { ...rest, status: 'todo' }
}

export function parsePlan(raw: string): PlanDoc {
  const { data, content } = parseFrontmatter(raw)
  const body = content.trim()
  return { meta: normalizeMeta(data as Record<string, unknown>), blocks: parseBlocks(body) }
}
