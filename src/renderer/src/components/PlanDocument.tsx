import { useCallback, useMemo, useRef } from 'react'
import {
  parsePlan,
  serializePlan,
  serializeBlock,
  withForkSelection,
  withTaskStatus,
  withProseEdit,
  withCriteriaToggle,
  withQuestionToggle,
  withMatrixWinner
} from '@shared/plan-format'
import type { TaskStatus } from '@shared/plan-format'
import { Prose } from './blocks/Prose'
import { ProseEditable } from './blocks/ProseEditable'
import { ForkBlock } from './blocks/ForkBlock'
import { TaskList } from './blocks/TaskList'
import { DiagramBlock } from './blocks/DiagramBlock'
import { CalloutBlock } from './blocks/CalloutBlock'
import { RefBlock } from './blocks/RefBlock'
import { CodeBlock } from './blocks/CodeBlock'
import { CriteriaBlock } from './blocks/CriteriaBlock'
import { QuestionsBlock } from './blocks/QuestionsBlock'
import { DecisionLogBlock } from './blocks/DecisionLogBlock'
import { RiskRegisterBlock } from './blocks/RiskRegisterBlock'
import { TimelineBlock } from './blocks/TimelineBlock'
import { MatrixBlock } from './blocks/MatrixBlock'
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
  onAskAi?: (instruction: string, focus: string, scope: 'section' | 'selection') => void
}): JSX.Element {
  const doc = useMemo(() => parsePlan(raw), [raw])
  const docRef = useRef<HTMLElement>(null)

  const selectFork = useCallback(
    (index: number, optionId: string): void | Promise<void> =>
      onChange(serializePlan(withForkSelection(doc, index, optionId))),
    [doc, onChange]
  )
  const toggleTask = useCallback(
    (index: number, itemIndex: number, next: TaskStatus): void | Promise<void> =>
      onChange(serializePlan(withTaskStatus(doc, index, itemIndex, next))),
    [doc, onChange]
  )
  const editProse = useCallback(
    (index: number, markdown: string): void | Promise<void> =>
      onChange(serializePlan(withProseEdit(doc, index, markdown))),
    [doc, onChange]
  )
  const toggleCriteria = useCallback(
    (index: number, itemIndex: number, next: boolean): void | Promise<void> =>
      onChange(serializePlan(withCriteriaToggle(doc, index, itemIndex, next))),
    [doc, onChange]
  )
  const toggleQuestion = useCallback(
    (index: number, itemIndex: number, next: boolean): void | Promise<void> =>
      onChange(serializePlan(withQuestionToggle(doc, index, itemIndex, next))),
    [doc, onChange]
  )
  const pickMatrix = useCallback(
    (index: number, optionId: string): void | Promise<void> =>
      onChange(serializePlan(withMatrixWinner(doc, index, optionId))),
    [doc, onChange]
  )

  const forkCallbacks = useMemo(
    () => doc.blocks.map((_, i) => (id: string) => selectFork(i, id)),
    [doc.blocks, selectFork]
  )
  const taskCallbacks = useMemo(
    () => doc.blocks.map((_, i) => (j: number, next: TaskStatus) => toggleTask(i, j, next)),
    [doc.blocks, toggleTask]
  )
  const criteriaCallbacks = useMemo(
    () => doc.blocks.map((_, i) => (j: number, next: boolean) => toggleCriteria(i, j, next)),
    [doc.blocks, toggleCriteria]
  )
  const questionCallbacks = useMemo(
    () => doc.blocks.map((_, i) => (j: number, next: boolean) => toggleQuestion(i, j, next)),
    [doc.blocks, toggleQuestion]
  )
  const matrixCallbacks = useMemo(
    () => doc.blocks.map((_, i) => (id: string) => pickMatrix(i, id)),
    [doc.blocks, pickMatrix]
  )
  const proseCallbacks = useMemo(
    () => doc.blocks.map((_, i) => (md: string) => editProse(i, md)),
    [doc.blocks, editProse]
  )
  const askCallbacks = useMemo(
    () =>
      doc.blocks.map((block) =>
        onAskAi
          ? (instruction: string) => onAskAi(instruction, serializeBlock(block), 'section')
          : undefined
      ),
    [doc.blocks, onAskAi]
  )

  return (
    <>
      <article className="doc w-full max-w-[860px] px-7 pb-[120px] pt-[46px]" ref={docRef}>
        {doc.blocks.map((block, i) => {
          const inner = ((): JSX.Element => {
            switch (block.kind) {
              case 'prose':
                return editable ? (
                  <ProseEditable markdown={block.markdown} onEdit={proseCallbacks[i]} />
                ) : (
                  <Prose markdown={block.markdown} />
                )
              case 'fork':
                return (
                  <ForkBlock
                    question={block.question}
                    options={block.options}
                    why={block.why}
                    onSelect={forkCallbacks[i]}
                  />
                )
              case 'tasks':
                return <TaskList items={block.items} onToggle={taskCallbacks[i]} />
              case 'criteria':
                return <CriteriaBlock items={block.items} onToggle={criteriaCallbacks[i]} />
              case 'questions':
                return <QuestionsBlock items={block.items} onToggle={questionCallbacks[i]} />
              case 'decisions':
                return <DecisionLogBlock items={block.items} />
              case 'risks':
                return <RiskRegisterBlock items={block.items} />
              case 'timeline':
                return <TimelineBlock items={block.items} />
              case 'matrix':
                return (
                  <MatrixBlock
                    question={block.question}
                    criteria={block.criteria}
                    options={block.options}
                    winner={block.winner}
                    onPick={matrixCallbacks[i]}
                  />
                )
              case 'diagram':
                return <DiagramBlock diagramKind={block.diagramKind} source={block.source} />
              case 'callout':
                return <CalloutBlock calloutKind={block.calloutKind} markdown={block.markdown} />
              case 'ref':
                return <RefBlock files={block.files} />
              case 'code':
                return <CodeBlock lang={block.lang} title={block.title} diff={block.diff} />
            }
          })()
          return (
            <BlockShell key={i} onAsk={askCallbacks[i]}>
              {inner}
            </BlockShell>
          )
        })}
      </article>
      {onAskAi && (
        <SelectionAsk containerRef={docRef} onAsk={(i, f) => onAskAi(i, f, 'selection')} />
      )}
    </>
  )
}
