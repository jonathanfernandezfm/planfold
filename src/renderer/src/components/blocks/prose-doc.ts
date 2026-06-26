import { Extension, type Editor, type Extensions } from '@tiptap/core'
import { StarterKit } from '@tiptap/starter-kit'
import { Markdown } from 'tiptap-markdown'
import { Table } from '@tiptap/extension-table'
import { TableRow } from '@tiptap/extension-table-row'
import { TableCell } from '@tiptap/extension-table-cell'
import { TableHeader } from '@tiptap/extension-table-header'

interface MarkdownStorage {
  getMarkdown(): string
}

// Escape blurs the editor; the blur event lets the host commit (mirrors the old
// contentEditable Escape → blur → turndown behavior).
const EscapeToBlur = Extension.create({
  name: 'escapeToBlur',
  addKeyboardShortcuts() {
    return {
      Escape: () => this.editor.commands.blur()
    }
  }
})

// The Tiptap extension set for a prose block. StarterKit (Tiptap v3) ships the
// document model, input rules, lists, blockquote, code block, etc., so no
// separate list package is needed. Tables render and round-trip only (no
// editing UI); `resizable` stays false so no controls are drawn.
export function buildProseExtensions(): Extensions {
  return [
    StarterKit,
    Markdown.configure({
      html: false,
      breaks: false,
      linkify: false,
      transformPastedText: false,
      transformCopiedText: false
    }),
    Table,
    TableRow,
    TableCell,
    TableHeader,
    EscapeToBlur
  ]
}

// The Markdown extension parses a markdown string provided as `content`, so the
// parse step is the raw string itself. Wrapped so the parse/serialize contract
// has a single implementation shared by the component and the tests.
export function markdownToProse(markdown: string): string {
  return markdown
}

export function proseToMarkdown(editor: Editor): string {
  const storage = editor.storage as unknown as Record<string, MarkdownStorage>
  return storage.markdown.getMarkdown()
}

// Lands `editable-inline` on the `.ProseMirror` contentEditable so the existing
// `.editable-inline:hover/:focus` rules resolve without any CSS changes. The
// `prose` class goes on the wrapper div in the component.
export const proseEditorProps = {
  attributes: { class: 'editable-inline' }
}
