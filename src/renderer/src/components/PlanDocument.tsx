import { useMemo } from 'react'
import {
  parsePlan,
  serializePlan,
  withForkSelection,
  withTaskStatus,
  withProseEdit
} from '@shared/plan-format'
import type { TaskStatus } from '@shared/plan-format'
import { Prose } from './blocks/Prose'
import { EditableProse } from './blocks/EditableProse'
import { ForkBlock } from './blocks/ForkBlock'
import { TaskList } from './blocks/TaskList'
import { DiagramBlock } from './blocks/DiagramBlock'

export function PlanDocument({
  raw,
  onChange,
  editable = true
}: {
  raw: string
  onChange: (nextRaw: string) => void | Promise<void>
  editable?: boolean
}): JSX.Element {
  const doc = useMemo(() => parsePlan(raw), [raw])

  const selectFork = (index: number, optionId: string): void | Promise<void> =>
    onChange(serializePlan(withForkSelection(doc, index, optionId)))
  const toggleTask = (index: number, itemIndex: number, next: TaskStatus): void | Promise<void> =>
    onChange(serializePlan(withTaskStatus(doc, index, itemIndex, next)))
  const editProse = (index: number, markdown: string): void | Promise<void> =>
    onChange(serializePlan(withProseEdit(doc, index, markdown)))

  return (
    <article className="doc">
      {doc.blocks.map((block, i) => {
        switch (block.kind) {
          case 'prose':
            return editable ? (
              <EditableProse key={i} markdown={block.markdown} onEdit={(md) => editProse(i, md)} />
            ) : (
              <Prose key={i} markdown={block.markdown} />
            )
          case 'fork':
            return (
              <ForkBlock
                key={i}
                question={block.question}
                options={block.options}
                why={block.why}
                onSelect={(id) => selectFork(i, id)}
              />
            )
          case 'tasks':
            return <TaskList key={i} items={block.items} onToggle={(j, next) => toggleTask(i, j, next)} />
          case 'diagram':
            return <DiagramBlock key={i} diagramKind={block.diagramKind} source={block.source} />
        }
      })}
    </article>
  )
}
