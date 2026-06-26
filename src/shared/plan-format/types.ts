export interface PlanMeta {
  status: string
  version?: number
  repo?: string
  branch?: string
  sources?: string[]
  [key: string]: unknown
}

export interface ForkOption {
  id: string
  text: string
  selected: boolean
}

export type TaskStatus = 'todo' | 'doing' | 'done'

export interface TaskItem {
  label: string
  status: TaskStatus
}

export interface RefItem {
  path: string
  label: string
}

export interface CriteriaItem {
  label: string
  met: boolean
}

export interface QuestionItem {
  id: string
  text: string
  resolved: boolean
}

export interface MatrixOption {
  id: string
  text: string
  cells: string[]
}

export type Block =
  | { kind: 'prose'; markdown: string }
  | { kind: 'fork'; question: string; options: ForkOption[]; why?: string }
  | { kind: 'diagram'; diagramKind: string; source: string }
  | { kind: 'tasks'; items: TaskItem[] }
  | { kind: 'callout'; calloutKind: string; markdown: string }
  | { kind: 'ref'; files: RefItem[] }
  | { kind: 'code'; lang?: string; title?: string; diff: string }
  | { kind: 'criteria'; items: CriteriaItem[] }
  | { kind: 'questions'; items: QuestionItem[] }
  | {
      kind: 'matrix'
      question: string
      criteria: string[]
      options: MatrixOption[]
      winner?: string
    }

export interface PlanDoc {
  meta: PlanMeta
  blocks: Block[]
}
