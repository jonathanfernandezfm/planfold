import { memo, useCallback, useEffect, useMemo, useRef } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import { BubbleMenu } from '@tiptap/react/menus'
import { Primitive } from '@ui'
import {
  buildProseExtensions,
  markdownToProse,
  proseToMarkdown,
  proseEditorProps
} from './prose-doc'
import { ProseToolbar } from './ProseToolbar'

export const ProseEditable = memo(function ProseEditable({
  markdown,
  onEdit
}: {
  markdown: string
  onEdit: (markdown: string) => void
}): JSX.Element {
  const onEditRef = useRef(onEdit)
  onEditRef.current = onEdit

  const extensions = useMemo(() => buildProseExtensions(), [])

  const editor = useEditor({
    extensions,
    content: markdownToProse(markdown),
    editorProps: proseEditorProps,
    immediatelyRender: false
  })

  // Commit on blur: serialize to markdown and propagate only on real change.
  const commit = useCallback((): void => {
    if (!editor) return
    const next = proseToMarkdown(editor).trim()
    if (next !== markdown.trim()) onEditRef.current(next)
  }, [editor, markdown])

  useEffect(() => {
    if (!editor) return
    const onBlur = (): void => commit()
    editor.on('blur', onBlur)
    return () => {
      editor.off('blur', onBlur)
    }
  }, [editor, commit])

  // Re-sync when markdown changes externally (AI revision / different block), but
  // never clobber an editor that is focused or being edited.
  useEffect(() => {
    if (!editor || editor.isFocused) return
    if (proseToMarkdown(editor).trim() === markdown.trim()) return
    editor.commands.setContent(markdownToProse(markdown), { emitUpdate: false })
  }, [editor, markdown])

  return (
    <Primitive.div className="prose">
      {editor && (
        <BubbleMenu
          editor={editor}
          // Pass an empty className so the Floating UI wrapper div carries no
          // background of its own — the ProseToolbar's own bg-card/border-line/
          // shadow-composer styling fully controls the visible surface in all themes.
          className=""
        >
          <ProseToolbar editor={editor} />
        </BubbleMenu>
      )}
      <EditorContent editor={editor} />
    </Primitive.div>
  )
})
