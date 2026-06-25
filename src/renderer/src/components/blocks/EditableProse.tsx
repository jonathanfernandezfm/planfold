import { useState } from 'react'
import { Prose } from './Prose'

export function EditableProse({
  markdown,
  onEdit
}: {
  markdown: string
  onEdit: (markdown: string) => void
}): JSX.Element {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(markdown)

  if (!editing) {
    return (
      <div
        className="editable-prose"
        onDoubleClick={() => {
          setDraft(markdown)
          setEditing(true)
        }}
      >
        <Prose markdown={markdown} />
      </div>
    )
  }

  const save = (): void => {
    setEditing(false)
    if (draft !== markdown) onEdit(draft)
  }

  return (
    <textarea
      className="prose-editor"
      autoFocus
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setEditing(false)
          setDraft(markdown)
        } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          save()
        }
      }}
    />
  )
}
