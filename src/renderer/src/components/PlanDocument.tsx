import { useMemo, useRef } from 'react'
import {
  parsePlan,
  serializePlan,
  serializeBlock,
  withForkSelection,
  withTaskStatus,
  withProseEdit
} from '@shared/plan-format'
import type { TaskStatus } from '@shared/plan-format'
import { Prose } from './blocks/Prose'
import { ProseEditable } from './blocks/ProseEditable'
import { ForkBlock } from './blocks/ForkBlock'
import { TaskList } from './blocks/TaskList'
import { DiagramBlock } from './blocks/DiagramBlock'
import { SelectionAsk } from './SelectionAsk'
import { BlockShell } from './BlockShell'

export function PlanDocument({
  raw,
  onChange,
  editable = true,
  onAskAi
}: {
  raw: string
  onChange: (nextRaw: string) => void | Promise<void>
  editable?: boolean
  onAskAi?: (instruction: string, focus: string) => void
}): JSX.Element {
  const doc = useMemo(() => parsePlan(raw), [raw])
  const docRef = useRef<HTMLElement>(null)

  const selectFork = (index: number, optionId: string): void | Promise<void> =>
    onChange(serializePlan(withForkSelection(doc, index, optionId)))
  const toggleTask = (index: number, itemIndex: number, next: TaskStatus): void | Promise<void> =>
    onChange(serializePlan(withTaskStatus(doc, index, itemIndex, next)))
  const editProse = (index: number, markdown: string): void | Promise<void> =>
    onChange(serializePlan(withProseEdit(doc, index, markdown)))

  return (
    <>
      <article className="doc" ref={docRef}>
        {doc.blocks.map((block, i) => {
          const inner = ((): JSX.Element => {
            switch (block.kind) {
              case 'prose':
                return editable ? (
                  <ProseEditable markdown={block.markdown} onEdit={(md) => editProse(i, md)} />
                ) : (
                  <Prose markdown={block.markdown} />
                )
              case 'fork':
                return (
                  <ForkBlock
                    question={block.question}
                    options={block.options}
                    why={block.why}
                    onSelect={(id) => selectFork(i, id)}
                  />
                )
              case 'tasks':
                return (
                  <TaskList items={block.items} onToggle={(j, next) => toggleTask(i, j, next)} />
                )
              case 'diagram':
                return <DiagramBlock diagramKind={block.diagramKind} source={block.source} />
            }
          })()
          return (
            <BlockShell
              key={i}
              onAsk={
                onAskAi ? (instruction) => onAskAi(instruction, serializeBlock(block)) : undefined
              }
            >
              {inner}
            </BlockShell>
          )
        })}
      </article>
      {onAskAi && <SelectionAsk containerRef={docRef} onAsk={onAskAi} />}
    </>
  )
}
